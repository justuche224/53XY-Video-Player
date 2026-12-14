import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Directory, File } from 'expo-file-system';
import { useSQLiteContext } from 'expo-sqlite';
import type { VideoPlayer } from 'expo-video';

import { getSubtitlePrefs, setSubtitleDelay, setSubtitlePrefs } from '@/db/progress-repo';
import { ignoreIfReleased } from '@/player/released-object';
import { shouldAutoLoadSibling } from './auto-load-policy';
import { subtitleDisplayName } from './display-name';

import type { Cue, SubtitleCandidate } from './types';
import { activeCues, cueTextOf } from './active-cue';
import { findSubtitleCandidates, pickAutoLoad, SUBS_FOLDER_NAMES } from './find-sibling';
import type { DirectoryEntry, SubsFolder } from './find-sibling';
import { loadSubtitle, SubtitleTooLargeError } from './load-subtitle';
import { openAllFilesAccessSettings } from './storage-access';

/** How often the cue clock ticks. 1s (the player's timeUpdate interval) would
 *  land lines up to a second late; 150ms is imperceptible and cheap. */
const TICK_MS = 150;

/** Trailing debounce for persisting a delay-slider drag. A slider fires many
 *  times a second; only the settled value is worth a write. */
const DELAY_PERSIST_DEBOUNCE_MS = 400;

const EMPTY_CUES: readonly Cue[] = [];

export interface ActiveSubtitle {
  uri: string;
  name: string;
  relativePath: string | null;
}

export interface UseSubtitles {
  /** Text to display right now; '' when nothing is active. */
  activeText: string;
  /** Loaded primary subtitle cues (empty array when nothing is loaded). */
  cues: readonly Cue[];
  candidates: SubtitleCandidate[];
  /** relativePath is null for a manually-picked file, which has no path
   *  relative to the video's folder — used to disambiguate two candidates
   *  that share a basename (e.g. `Movie.en.srt` and `Subs/Movie.en.srt`). */
  active: ActiveSubtitle | null;
  /** Optional secondary external subtitle for dual-subtitle display. */
  secondaryActive: ActiveSubtitle | null;
  /** Secondary subtitle text to display right now; '' when nothing is active. */
  secondaryText: string;
  delayMs: number;
  /** True when auto-detect could not read the folder. */
  needsPermission: boolean;
  /** Transient message for the player's toast. */
  error: string | null;
  setDelayMs: (ms: number) => void;
  selectCandidate: (candidate: SubtitleCandidate, onLoaded?: () => void) => Promise<void>;
  clearSubtitle: () => void;
  pickFromFile: (onLoaded?: () => void) => Promise<void>;
  selectSecondaryCandidate: (candidate: SubtitleCandidate) => Promise<void>;
  pickSecondaryFromFile: () => Promise<void>;
  clearSecondarySubtitle: () => void;
  requestAccess: () => Promise<void>;
  /** The sidecar file auto-detect would pick for this video (device language
   *  first), whether or not auto-load is suppressed; null when there is none. */
  autoPickUri: string | null;
  /** Load and display this sidecar file for the moment only: nothing is
   *  written to the database or to show memory. */
  showTemporary: (uri: string) => Promise<void>;
  /** Hide the file `showTemporary` loaded, again without writing anything.
   *  A no-op once any other load, clear or video change has happened since. */
  clearTemporary: () => void;
}

function joinUri(folderUri: string, relativePath: string): string {
  const base = folderUri.endsWith('/') ? folderUri.slice(0, -1) : folderUri;
  return `${base}/${relativePath.split('/').map(encodeURIComponent).join('/')}`;
}

/**
 * Best-effort two-letter device language for auto-pick's tie-break.
 *
 * `NativeModules.I18nManager?.localeIdentifier` (the brief's original guess)
 * is legacy-bridge internals, and this app runs with the new architecture on
 * (android/gradle.properties: newArchEnabled=true), so reaching into
 * `NativeModules.I18nManager` directly means going through the turbo-module
 * interop layer rather than the documented `I18nManager` JS API.
 * `Intl.DateTimeFormat().resolvedOptions().locale` is a standard ECMA-402 API
 * that Hermes ships with (ICU data bundled by default, no extra gradle flag
 * present in this repo), works identically on old and new architecture, and
 * needs no new dependency. 'en' remains the final fallback if it ever throws.
 */
export function deviceLanguage(): string {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    return locale.replace('_', '-').split('-')[0].toLowerCase();
  } catch {
    return 'en';
  }
}

export function useSubtitles({
  player,
  videoId,
  videoUri,
  embeddedActive,
  suppressAutoLoad = false,
  deferAutoLoad = false,
}: {
  player: VideoPlayer;
  videoId: string | undefined;
  videoUri: string | undefined;
  /** True when an embedded track is currently displayed — external subtitles
   *  stand down so two sets never stack on screen. */
  embeddedActive: boolean;
  suppressAutoLoad?: boolean;
  deferAutoLoad?: boolean;
}): UseSubtitles {
  const db = useSQLiteContext();

  const [cues, setCues] = useState<Cue[] | null>(null);
  const [active, setActive] = useState<ActiveSubtitle | null>(null);
  const [secondaryCues, setSecondaryCues] = useState<Cue[] | null>(null);
  const [secondaryActive, setSecondaryActive] = useState<ActiveSubtitle | null>(null);
  const [candidates, setCandidates] = useState<SubtitleCandidate[]>([]);
  const [delayMs, setDelayMsState] = useState(0);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeText, setActiveText] = useState('');
  const [secondaryText, setSecondaryText] = useState('');

  // delayRef lets the ticker, and setDelayMs's immediate recompute, read the
  // live delay without a delay change recreating the interval below. Every
  // path that changes `delayMs` (the reset effect and setDelayMs) also
  // writes this ref imperatively at the same time, so it needs no render-
  // phase sync of its own.
  const delayRef = useRef(0);
  // cuesRef exists so setDelayMs — a plain callback, not an effect — can
  // read the current cues without capturing a stale closure. Unlike
  // delayRef this is NOT about avoiding interval recreation: the ticker
  // effect below already depends on `cues` directly and recreates its
  // interval on every subtitle switch regardless.
  const cuesRef = useRef<Cue[] | null>(null);
  useEffect(() => {
    cuesRef.current = cues;
  }, [cues]);
  const secondaryCuesRef = useRef<Cue[] | null>(null);
  useEffect(() => {
    secondaryCuesRef.current = secondaryCues;
  }, [secondaryCues]);
  const shownRef = useRef('');
  const secondaryShownRef = useRef('');

  // embeddedActive read through a ref, kept fresh via effect (never written
  // during render — a render that is interrupted or thrown away before
  // committing must not be able to leave a ref holding a value that was
  // never actually part of a committed render). Backs the per-video reset
  // effect and the AppState handler, both of which deliberately exclude
  // `embeddedActive` from their dependency arrays (see the comments at
  // each).
  const embeddedActiveRef = useRef(embeddedActive);
  useEffect(() => {
    embeddedActiveRef.current = embeddedActive;
  }, [embeddedActive]);

  // A single staleness definition shared by every applyLoad call site (the
  // reset effect's two loads, the AppState re-probe, selectCandidate and
  // pickFromFile): each bumps this immediately before calling applyLoad and
  // captures the post-bump value, then passes `() => loadSeqRef.current !==
  // seq` as applyLoad's isCancelled predicate. Whichever load bumped the
  // sequence last is the only one allowed to commit — this covers both a
  // video change arriving mid-load (an older sequence number can never
  // become current again) and two loads in flight for the *same* video (the
  // most recently requested one wins, not whichever happens to resolve
  // first). A plain per-video `videoId` comparison only caught the first
  // case.
  const loadSeqRef = useRef(0);
  const secondaryLoadSeqRef = useRef(0);

  const folderUri = useMemo(() => {
    if (!videoUri) return null;
    const slash = videoUri.lastIndexOf('/');
    return slash > 0 ? videoUri.slice(0, slash) : null;
  }, [videoUri]);

  const videoName = useMemo(() => {
    if (!videoUri) return '';
    const raw = videoUri.slice(videoUri.lastIndexOf('/') + 1);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }, [videoUri]);

  // ── Scan the folder for candidates ────────────────────────────────────
  const scan = useCallback((): SubtitleCandidate[] => {
    if (!folderUri) return [];
    let listing: (Directory | File)[];
    try {
      listing = new Directory(folderUri).list();
    } catch {
      setNeedsPermission(true);
      return [];
    }
    setNeedsPermission(false);
    try {
      const entries: DirectoryEntry[] = listing.map((item) => ({
        name: item.name,
        isDirectory: item instanceof Directory,
      }));

      let subsFolder: SubsFolder | null = null;
      const subsDir = listing.find(
        (item) => item instanceof Directory && SUBS_FOLDER_NAMES.includes(item.name.toLowerCase()),
      );
      if (subsDir instanceof Directory) {
        subsFolder = {
          name: subsDir.name,
          entries: subsDir.list().map((item) => ({
            name: item.name,
            isDirectory: item instanceof Directory,
          })),
        };
      }
      return findSubtitleCandidates(videoName, entries, subsFolder);
    } catch {
      return [];
    }
  }, [folderUri, videoName]);

  const clearSecondarySubtitle = useCallback(() => {
    secondaryLoadSeqRef.current += 1;
    setSecondaryCues(null);
    setSecondaryActive(null);
    setSecondaryText('');
    secondaryShownRef.current = '';
  }, []);

  // Read inside applyLoad after its await, so the check sees the secondary
  // track as it is when the primary commits, not when the load started.
  const secondaryActiveRef = useRef<ActiveSubtitle | null>(null);
  useEffect(() => {
    secondaryActiveRef.current = secondaryActive;
  }, [secondaryActive]);

  // `isCancelled` is checked right after the read resolves, before any state
  // write: `loadSubtitle`'s await can outlive the video that requested it
  // (the screen stays mounted across next/prev/autoplay — see
  // handleNavigateTo in app/player.tsx, which updates videoId/uri via
  // router.setParams rather than unmounting), so without this a stale
  // video's subtitles — or a stale error — could land on the next one. Every
  // call site passes `() => loadSeqRef.current !== seq` (see loadSeqRef
  // above), which also closes the same-video case: two loads in flight for
  // one video resolve in whichever order they resolve, but only the one
  // that bumped the sequence last is allowed to commit.
  const applyLoad = useCallback(
    async (
      uri: string,
      name: string,
      persist: boolean,
      relativePath: string | null,
      isCancelled: () => boolean,
      onLoaded?: () => void,
    ) => {
      let loaded;
      try {
        loaded = await loadSubtitle(uri, name);
      } catch (e) {
        if (isCancelled()) return;
        setError(
          e instanceof SubtitleTooLargeError ? 'Subtitle file is too large' : `Could not read ${name}`,
        );
        return;
      }
      if (isCancelled()) return;
      if (loaded.cues.length === 0) {
        setError(`No subtitles found in ${name}`);
        return;
      }
      setCues(loaded.cues);
      setActive({ uri: loaded.uri, name: loaded.name, relativePath });
      // Loading the secondary track as the primary would show every line twice.
      const secondary = secondaryActiveRef.current;
      if (
        secondary &&
        (secondary.uri === loaded.uri ||
          secondary.uri === uri ||
          (relativePath !== null && secondary.relativePath === relativePath))
      ) {
        clearSecondarySubtitle();
      }
      // Mutually exclusive with embedded tracks. `useVideoPlayer` releases
      // the previous player during the commit in which `uri` changes, which
      // can land while this function was parked on the `loadSubtitle` await
      // above — the isCancelled() check just above can lag that release by
      // a tick (the release can happen synchronously during commit, ahead
      // of the passive-effect cleanup that flips the cancellation flag), so
      // this assignment can still throw against an already-released player.
      // That is not a read failure and must not surface as "Could not read
      // ...", so it gets its own guard rather than falling into the outer
      // catch.
      ignoreIfReleased(() => {
        player.subtitleTrack = null;
        onLoaded?.();
      }, 'loadExternalSubtitle');
      if (persist && videoId) {
        await setSubtitlePrefs(db, videoId, uri, delayRef.current, Date.now());
      }
    },
    [db, player, videoId, clearSecondarySubtitle],
  );

  const applySecondaryLoad = useCallback(
    async (
      uri: string,
      name: string,
      relativePath: string | null,
      isCancelled: () => boolean,
    ) => {
      let loaded;
      try {
        loaded = await loadSubtitle(uri, name);
      } catch (e) {
        if (isCancelled()) return;
        setError(
          e instanceof SubtitleTooLargeError ? 'Subtitle file is too large' : `Could not read ${name}`,
        );
        return;
      }
      if (isCancelled()) return;
      if (loaded.cues.length === 0) {
        setError(`No subtitles found in ${name}`);
        return;
      }
      setSecondaryCues(loaded.cues);
      setSecondaryActive({ uri: loaded.uri, name: loaded.name, relativePath });
    },
    [],
  );

  const autoLoadPolicyRef = useRef({ suppressAutoLoad, deferAutoLoad });
  const pendingAutoLoadRef = useRef<(() => void) | null>(null);

  // ── On video change: reset, restore prefs, then auto-detect ───────────
  useEffect(() => {
    let cancelled = false;
    // Unconditional: loadSeqRef only advances where a call site actually
    // starts a new load, and this effect frequently doesn't — no
    // videoId/videoUri, no remembered prefs.uri, an embedded track already
    // active, or pickAutoLoad finding nothing to auto-load all return
    // without ever bumping. If a load for the OUTGOING video is still in
    // flight when that happens, its sequence number would still match and
    // it would go on to commit its (now stale) subtitles onto this new,
    // subtitle-less video — silently, since nothing later would clear them.
    // Bumping here, unconditionally, at the very top, invalidates every
    // load in flight for the previous video regardless of what this one
    // does, including loads started imperatively by selectCandidate/
    // pickFromFile (their own per-call bump is not enough on its own to
    // protect against this — only a bump on every video change is).
    const restoreSeq = ++loadSeqRef.current;
    secondaryLoadSeqRef.current += 1;
    setCues(null);
    setActive(null);
    setActiveText('');
    shownRef.current = '';
    setSecondaryCues(null);
    setSecondaryActive(null);
    setSecondaryText('');
    secondaryShownRef.current = '';
    setCandidates([]);
    setDelayMsState(0);
    delayRef.current = 0;
    if (!videoUri) return;

    async function restore() {
      // An external video can discover sidecars without a library ID to persist.
      const prefs = videoId
        ? await getSubtitlePrefs(db, videoId)
        : { uri: null, delayMs: 0 };
      if (cancelled) return;
      setDelayMsState(prefs.delayMs);
      delayRef.current = prefs.delayMs;

      const found = scan();
      if (cancelled) return;
      setCandidates(found);

      // A remembered file wins, as long as it still exists.
      if (prefs.uri) {
        const name = subtitleDisplayName(prefs.uri);
        try {
          if (new File(prefs.uri).exists) {
            const seq = ++loadSeqRef.current;
            // Resolve the stored URI back to a scanned candidate so the
            // right row shows checked on restore. The remembered file can
            // live outside the scanned folders (e.g. a manual pick from
            // elsewhere), in which case no candidate matches and
            // relativePath stays null — same as a fresh manual pick.
            const matched = folderUri
              ? found.find((c) => joinUri(folderUri, c.relativePath) === prefs.uri)
              : undefined;
            await applyLoad(
              prefs.uri,
              name,
              false,
              matched?.relativePath ?? null,
              () => loadSeqRef.current !== seq,
            );
            return;
          }
        } catch {
          // fall through to auto-detect
        }
      }

      // Wait for show prefs without rerunning the per-video reset or restore.
      const autoLoad = async () => {
        pendingAutoLoadRef.current = null;
        if (cancelled || loadSeqRef.current !== restoreSeq) return;
        if (!shouldAutoLoadSibling(
          embeddedActiveRef.current, Boolean(folderUri), autoLoadPolicyRef.current.suppressAutoLoad,
        ) || !folderUri) return;
        const pick = pickAutoLoad(found, deviceLanguage());
        if (!pick) return;
        const seq = ++loadSeqRef.current;
        await applyLoad(
          joinUri(folderUri, pick.relativePath),
          pick.name,
          false,
          pick.relativePath,
          () => loadSeqRef.current !== seq,
        );
      };
      if (autoLoadPolicyRef.current.deferAutoLoad) {
        pendingAutoLoadRef.current = () => void autoLoad().catch(handleRestoreError);
      } else {
        await autoLoad();
      }
    }
    void restore().catch(handleRestoreError);

    function handleRestoreError() {
      // applyLoad only throws for something genuinely unexpected (a
      // non-release error touching the player, or setSubtitlePrefs
      // failing — the ordinary "couldn't read/parse this file" cases are
      // already caught inside applyLoad and turned into setError there).
      // getSubtitlePrefs/scan could in principle throw too. Without this
      // catch any of those would surface as an unhandled promise rejection
      // instead of a toast. Guarded by `cancelled` — this effect's own
      // teardown flag, still needed here (independently of loadSeqRef) to
      // guard the setDelayMsState/setCandidates writes above — so a failure
      // that resolves after the video has already changed again cannot
      // flash an error over the new video.
      if (cancelled) return;
      setError('Could not load subtitles');
    }

    return () => {
      cancelled = true;
      pendingAutoLoadRef.current = null;
    };
    // embeddedActive is deliberately excluded: this effect is the per-video
    // reset, and re-running it when the user toggles an embedded track would
    // wipe their external selection. Its value is instead read through
    // embeddedActiveRef (kept fresh by its own effect above), which this
    // effect can read without depending on it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, videoId, videoUri, folderUri, scan, applyLoad]);

  useEffect(() => {
    autoLoadPolicyRef.current = { suppressAutoLoad, deferAutoLoad };
    if (!deferAutoLoad) pendingAutoLoadRef.current?.();
  }, [suppressAutoLoad, deferAutoLoad]);

  // ── The cue clock ─────────────────────────────────────────────────────
  useEffect(() => {
    const hasPrimary = Boolean(cues && cues.length > 0);
    const hasSecondary = Boolean(secondaryCues && secondaryCues.length > 0);
    if (!hasPrimary) {
      setActiveText('');
      shownRef.current = '';
    }
    if (!hasSecondary) {
      setSecondaryText('');
      secondaryShownRef.current = '';
    }
    if (!hasPrimary && !hasSecondary) {
      return;
    }
    const id = setInterval(() => {
      // Skip polling while backgrounded (e.g. background-audio playback) where
      // SubtitleOverlay is not visible.
      if (AppState.currentState !== 'active') return;
      // Runs while paused too, so seeking or scrubbing with the video
      // stopped still updates the visible line.
      ignoreIfReleased(() => {
        const timeMs = player.currentTime * 1000;
        const primary = cuesRef.current;
        if (primary && primary.length > 0) {
          const text = cueTextOf(activeCues(primary, timeMs, delayRef.current));
          // Only touch state when the visible text actually changes, so the
          // steady-state cost of the ticker is a comparison.
          if (text !== shownRef.current) {
            shownRef.current = text;
            setActiveText(text);
          }
        }
        const secondary = secondaryCuesRef.current;
        if (secondary && secondary.length > 0) {
          const text = cueTextOf(activeCues(secondary, timeMs, delayRef.current));
          if (text !== secondaryShownRef.current) {
            secondaryShownRef.current = text;
            setSecondaryText(text);
          }
        }
      }, 'subtitleCueTick');
    }, TICK_MS);
    return () => clearInterval(id);
  }, [cues, secondaryCues, player]);

  // ── Re-probe when returning from the system settings screen ───────────
  useEffect(() => {
    if (!needsPermission) return;
    // No effect-scoped cancellation flag here (round 1 added one; dropped
    // now that it would do nothing loadSeqRef doesn't already cover — this
    // effect has no other async state write that needs guarding, unlike the
    // reset effect above).
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !folderUri) return;
      const found = scan();
      setCandidates(found);
      const { suppressAutoLoad, deferAutoLoad } = autoLoadPolicyRef.current;
      if (!active && !deferAutoLoad &&
          shouldAutoLoadSibling(embeddedActiveRef.current, true, suppressAutoLoad)) {
        const pick = pickAutoLoad(found, deviceLanguage());
        if (pick) {
          const seq = ++loadSeqRef.current;
          const isCancelled = () => loadSeqRef.current !== seq;
          void applyLoad(
            joinUri(folderUri, pick.relativePath),
            pick.name,
            false,
            pick.relativePath,
            isCancelled,
          ).catch(() => {
            if (isCancelled()) return;
            setError('Could not load subtitles');
          });
        }
      }
    });
    return () => sub.remove();
    // embeddedActive: see the note on the reset effect above — read through
    // embeddedActiveRef so toggling an embedded track cannot tear down and
    // restart this listener.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsPermission, folderUri, scan, active, applyLoad]);

  // ── Actions ───────────────────────────────────────────────────────────
  const delayPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setDelayMs = useCallback(
    (ms: number) => {
      setDelayMsState(ms);
      delayRef.current = ms;
      // Force an immediate re-evaluation so dragging feels live rather than
      // waiting up to a tick.
      ignoreIfReleased(() => {
        const timeMs = player.currentTime * 1000;
        const text = cueTextOf(activeCues(cuesRef.current ?? [], timeMs, ms));
        if (text !== shownRef.current) {
          shownRef.current = text;
          setActiveText(text);
        }
        const secText = cueTextOf(activeCues(secondaryCuesRef.current ?? [], timeMs, ms));
        if (secText !== secondaryShownRef.current) {
          secondaryShownRef.current = secText;
          setSecondaryText(secText);
        }
      }, 'subtitleSetDelay');
      // The DB write is debounced (a slider drags dozens of times a
      // second) and goes through setSubtitleDelay, which touches only the
      // subtitle_delay_ms column — never subtitle_uri. Using setSubtitlePrefs
      // here would require passing `active?.uri`, and the per-video reset
      // effect briefly sets `active` to null while it restores prefs for a
      // freshly-selected video; a drag landing in that window would NULL
      // out a still-loading or already-remembered subtitle.
      if (!videoId) return;
      if (delayPersistTimerRef.current) clearTimeout(delayPersistTimerRef.current);
      delayPersistTimerRef.current = setTimeout(() => {
        delayPersistTimerRef.current = null;
        void setSubtitleDelay(db, videoId, delayRef.current, Date.now());
      }, DELAY_PERSIST_DEBOUNCE_MS);
    },
    [db, player, videoId],
  );

  // Flush a pending debounced delay write rather than lose the last drag
  // position — both when the video changes mid-debounce (this effect
  // re-runs, and its cleanup uses that render's own videoId/db, i.e. the
  // outgoing video's) and on true unmount.
  useEffect(() => {
    return () => {
      if (delayPersistTimerRef.current) {
        clearTimeout(delayPersistTimerRef.current);
        delayPersistTimerRef.current = null;
        if (videoId) void setSubtitleDelay(db, videoId, delayRef.current, Date.now());
      }
    };
  }, [db, videoId]);

  const selectCandidate = useCallback(
    async (candidate: SubtitleCandidate, onLoaded?: () => void) => {
      if (!folderUri) return;
      const seq = ++loadSeqRef.current;
      await applyLoad(
        joinUri(folderUri, candidate.relativePath),
        candidate.name,
        true,
        candidate.relativePath,
        () => loadSeqRef.current !== seq,
        onLoaded,
      );
    },
    [folderUri, applyLoad],
  );

  const clearSubtitle = useCallback(() => {
    loadSeqRef.current += 1;
    setCues(null);
    setActive(null);
    setActiveText('');
    shownRef.current = '';
    clearSecondarySubtitle();
    if (videoId) void setSubtitlePrefs(db, videoId, null, delayRef.current, Date.now());
  }, [db, videoId, clearSecondarySubtitle]);

  const selectSecondaryCandidate = useCallback(
    async (candidate: SubtitleCandidate) => {
      if (!folderUri) return;
      const seq = ++secondaryLoadSeqRef.current;
      await applySecondaryLoad(
        joinUri(folderUri, candidate.relativePath),
        candidate.name,
        candidate.relativePath,
        () => secondaryLoadSeqRef.current !== seq,
      );
    },
    [folderUri, applySecondaryLoad],
  );

  const pickSecondaryFromFile = useCallback(async () => {
    try {
      const { result, canceled } = await File.pickFileAsync({ mimeTypes: ['*/*'] });
      if (canceled || !result) return;
      const seq = ++secondaryLoadSeqRef.current;
      await applySecondaryLoad(
        result.uri,
        subtitleDisplayName(result.uri, result.name),
        null,
        () => secondaryLoadSeqRef.current !== seq,
      );
    } catch {
      // File.pickFileAsync resolves with { canceled: true, result: null } on error.
    }
  }, [applySecondaryLoad]);

  const pickFromFile = useCallback(async (onLoaded?: () => void) => {
    try {
      // SAF picker — needs no permission at all, so this keeps working even
      // when all-files access was declined.
      //
      // Without `multipleFiles: true` this resolves the single-file overload:
      // `{ result: File; canceled: false } | { result: null; canceled: true }`
      // (confirmed against node_modules/expo-file-system/build/File.types.d.ts
      // and the v56 docs — never an array here).
      const { result, canceled } = await File.pickFileAsync({ mimeTypes: ['*/*'] });
      if (canceled || !result) return;
      // No hard extension check here: some SAF providers (e.g. Android's
      // Downloads provider) hand back an opaque document id with no
      // extension as `name`, which would reject a perfectly good file. Let
      // loadSubtitle run — parseSubtitle falls back to content-sniffing, and
      // a genuinely unparseable file still surfaces the truthful "No
      // subtitles found in <name>" message.
      const seq = ++loadSeqRef.current;
      await applyLoad(
        result.uri,
        // Not result.name: for the MediaStore provider that is the document
        // id ('msf:345000'), which then showed up as the track's title.
        subtitleDisplayName(result.uri, result.name),
        true,
        null,
        () => loadSeqRef.current !== seq,
        onLoaded,
      );
    } catch {
      // File.pickFileAsync itself will not land here: it catches every
      // error internally and resolves with { canceled: true, result: null }
      // (see node_modules/expo-file-system/src/File.ts) rather than
      // throwing, so cancellation and a genuine picker failure are
      // indistinguishable at that call — both come back as a normal,
      // non-throwing result. This block IS reachable, though: applyLoad's
      // failure (a non-release error touching the player, or
      // setSubtitlePrefs failing) can still escape the `await applyLoad`
      // above, and this silently swallows that too rather than toasting it.
    }
  }, [applyLoad]);

  const autoPickUri = useMemo(() => {
    if (!folderUri) return null;
    const pick = pickAutoLoad(candidates, deviceLanguage());
    return pick ? joinUri(folderUri, pick.relativePath) : null;
  }, [candidates, folderUri]);

  // The load sequence number `showTemporary` started, or null. `clearTemporary`
  // only acts while that number is still current: any later load, clear or
  // video change bumps loadSeqRef, and then the screen holds the user's (or
  // the restore's) subtitles, not the temporary ones.
  const temporarySeqRef = useRef<number | null>(null);

  const showTemporary = useCallback(
    async (uri: string) => {
      const seq = ++loadSeqRef.current;
      temporarySeqRef.current = seq;
      const matched = folderUri
        ? candidates.find((c) => joinUri(folderUri, c.relativePath) === uri)
        : undefined;
      await applyLoad(
        uri,
        matched?.name ?? subtitleDisplayName(uri),
        false,
        matched?.relativePath ?? null,
        () => loadSeqRef.current !== seq,
      );
    },
    [folderUri, candidates, applyLoad],
  );

  const clearTemporary = useCallback(() => {
    const seq = temporarySeqRef.current;
    temporarySeqRef.current = null;
    if (seq === null || loadSeqRef.current !== seq) return;
    loadSeqRef.current += 1;
    setCues(null);
    setActive(null);
    setActiveText('');
    shownRef.current = '';
  }, []);

  const requestAccess = useCallback(async () => {
    await openAllFilesAccessSettings();
  }, []);

  // Clear a toast message once it has been shown.
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), 3000);
    return () => clearTimeout(id);
  }, [error]);

  return {
    activeText,
    cues: cues ?? EMPTY_CUES,
    candidates,
    active,
    secondaryActive,
    secondaryText,
    delayMs,
    needsPermission,
    error,
    setDelayMs,
    selectCandidate,
    clearSubtitle,
    pickFromFile,
    selectSecondaryCandidate,
    pickSecondaryFromFile,
    clearSecondarySubtitle,
    requestAccess,
    autoPickUri,
    showTemporary,
    clearTemporary,
  };
}
