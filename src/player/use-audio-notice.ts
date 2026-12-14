import { useCallback, useEffect, useRef, useState } from 'react';

import { audioNotice, type AudioTrackInfo } from './audio-support';

/** How long a fallback waits to learn which track is playing before it decides. */
export const AUDIO_NOTICE_WAIT_MS = 1500;

type Tagged = { videoId: string; message: string };

export interface UseAudioNoticeArgs {
  audioTracks: AudioTrackInfo[];
  /** The track the `audioTrackChange` event last reported, if any. */
  activeAudioId: string | null | undefined;
  videoId: string;
  /** Reads the player's current audio track id (may be null on a normal open). */
  getPlayingId: () => string | null | undefined;
}

export interface AudioNoticeState {
  /** The "no playable audio" banner text, while the live list still says so. */
  banner: string | null;
  dismissBanner: () => void;
  /** A fallback message waiting for a free toast slot. */
  pendingToast: string | null;
  clearPendingToast: () => void;
}

/**
 * Decides the unsupported-audio notice once per opened video, however often
 * the track-list event repeats. A fallback is handed back as a pending toast
 * (the caller shows it when the toast slot is free); a video with no
 * playable track gets the banner.
 */
export function useAudioNotice({
  audioTracks,
  activeAudioId,
  videoId,
  getPlayingId,
}: UseAudioNoticeArgs): AudioNoticeState {
  const [banner, setBanner] = useState<Tagged | null>(null);
  const [pendingToast, setPendingToast] = useState<Tagged | null>(null);
  const decidedForRef = useRef<string | null>(null);
  const timerRef = useRef<{ videoId: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  // Latest values for the timer, so a restore that lands during the wait is
  // what gets named.
  const tracksRef = useRef(audioTracks);
  tracksRef.current = audioTracks;
  const activeIdRef = useRef(activeAudioId);
  activeIdRef.current = activeAudioId;
  const getPlayingIdRef = useRef(getPlayingId);
  getPlayingIdRef.current = getPlayingId;

  // A new video: drop whatever belonged to the old one and cancel its wait.
  useEffect(() => {
    setBanner(null);
    setPendingToast(null);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current.timer);
      timerRef.current = null;
    };
  }, [videoId]);

  useEffect(() => {
    if (decidedForRef.current === videoId || audioTracks.length === 0) return;

    function decide(playingId: string | null | undefined) {
      if (timerRef.current) clearTimeout(timerRef.current.timer);
      timerRef.current = null;
      decidedForRef.current = videoId;
      const notice = audioNotice(tracksRef.current, playingId);
      if (!notice) return;
      if (notice.kind === 'fallback') setPendingToast({ videoId, message: notice.message });
      else setBanner({ videoId, message: notice.message });
    }

    // Supported lead track (the normal case, and every build without the
    // support flag) or no supported track at all: the list alone decides.
    const fromList = audioNotice(audioTracks, null);
    if (fromList === null || fromList.kind === 'none') {
      decide(null);
      return;
    }

    // A fallback names the playing track: the event, else the getter.
    const playingId = activeAudioId ?? getPlayingIdRef.current();
    if (playingId != null) {
      decide(playingId);
      return;
    }
    // Nothing reported yet (the normal case: expo-video reports only an
    // explicit choice). Wait briefly so a show-memory restore can land, then
    // decide; audioNotice falls back to the track the player selected.
    if (timerRef.current?.videoId === videoId) return;
    timerRef.current = {
      videoId,
      timer: setTimeout(() => {
        timerRef.current = null;
        decide(activeIdRef.current ?? getPlayingIdRef.current());
      }, AUDIO_NOTICE_WAIT_MS),
    };
  }, [audioTracks, activeAudioId, videoId]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current.timer);
  }, []);

  const dismissBanner = useCallback(() => setBanner(null), []);
  const clearPendingToast = useCallback(() => setPendingToast(null), []);

  const liveNone = audioNotice(audioTracks, null)?.kind === 'none';
  return {
    banner: banner && banner.videoId === videoId && liveNone ? banner.message : null,
    dismissBanner,
    pendingToast: pendingToast && pendingToast.videoId === videoId ? pendingToast.message : null,
    clearPendingToast,
  };
}
