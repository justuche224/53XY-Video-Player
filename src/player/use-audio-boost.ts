import { useSQLiteContext } from 'expo-sqlite';
import type { VideoPlayer } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { getSetting, setSetting } from '@/db/settings-repo';
import { AudioBoost } from '@/native/audio-boost';

import {
  AUDIO_BOOST_SETTING_KEY,
  DEFAULT_AUDIO_BOOST_MB,
  parseAudioBoost,
  type AudioBoostGainMb,
} from './audio-boost';

function readAudioSessionId(player: VideoPlayer | null): number {
  if (!player || Platform.OS !== 'android') return 0;
  try {
    const id = player.audioSessionId;
    return typeof id === 'number' && Number.isFinite(id) && id > 0 ? id : 0;
  } catch {
    // Released players, not-yet-prepared ExoPlayer, or a native getter error:
    // treat all as "no session yet" rather than crashing a listener callback.
    return 0;
  }
}

export interface UseAudioBoostResult {
  /** True only on Android when the native LoudnessEnhancer module is linked. */
  available: boolean;
  gainMb: AudioBoostGainMb;
  setGainMb: (next: AudioBoostGainMb) => Promise<void>;
}

const AUDIO_BOOST_AVAILABLE = Platform.OS === 'android' && AudioBoost.isAvailable();

/**
 * Persisted Android audio boost (>100% loudness) bound to ExoPlayer's audioSessionId.
 * Re-syncs when status, sourceLoad, playing or audio track changes (since
 * audioSessionId can be 0 until playback initializes, and can change when
 * ExoPlayer rebuilds its audio sink) and releases the LoudnessEnhancer on
 * player switch/unmount.
 */
export function useAudioBoost(player: VideoPlayer | null): UseAudioBoostResult {
  const db = useSQLiteContext();
  const [gainMb, setGainMbState] = useState<AudioBoostGainMb>(DEFAULT_AUDIO_BOOST_MB);
  const gainMbRef = useRef<AudioBoostGainMb>(gainMb);
  gainMbRef.current = gainMb;

  const editVersionRef = useRef(0);
  const activeSessionIdRef = useRef(0);
  // Last (sessionId, gain) pushed to native, so frequent listener events don't
  // re-issue identical setBoost calls. Cleared whenever the session is released.
  const appliedRef = useRef<{ sessionId: number; gainMb: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const version = editVersionRef.current;
    getSetting(db, AUDIO_BOOST_SETTING_KEY)
      .then((stored) => {
        if (!cancelled && version === editVersionRef.current) {
          setGainMbState(parseAudioBoost(stored));
        }
      })
      .catch((error) => console.warn(`[player] Could not read ${AUDIO_BOOST_SETTING_KEY}:`, error));
    return () => {
      cancelled = true;
    };
  }, [db]);

  const syncBoost = useCallback(
    (targetGainMb: AudioBoostGainMb) => {
      const sessionId = readAudioSessionId(player);
      const prevSessionId = activeSessionIdRef.current;

      if (prevSessionId > 0 && prevSessionId !== sessionId) {
        AudioBoost.release(prevSessionId);
        activeSessionIdRef.current = 0;
        appliedRef.current = null;
      }

      if (sessionId <= 0) return;

      const last = appliedRef.current;
      if (last && last.sessionId === sessionId && last.gainMb === targetGainMb) return;

      if (targetGainMb <= 0) {
        if (prevSessionId === sessionId) {
          AudioBoost.setBoost(sessionId, 0);
          activeSessionIdRef.current = 0;
          appliedRef.current = { sessionId, gainMb: 0 };
        }
        return;
      }

      const applied = AudioBoost.setBoost(sessionId, targetGainMb);
      if (applied) {
        activeSessionIdRef.current = sessionId;
        appliedRef.current = { sessionId, gainMb: targetGainMb };
      }
    },
    [player],
  );

  useEffect(() => {
    syncBoost(gainMb);
  }, [gainMb, syncBoost]);

  useEffect(() => {
    if (!player || Platform.OS !== 'android') return;

    const handleSync = () => {
      syncBoost(gainMbRef.current);
    };

    const statusSub = player.addListener('statusChange', handleSync);
    const sourceLoadSub = player.addListener('sourceLoad', handleSync);
    const playingSub = player.addListener('playingChange', handleSync);
    const audioTrackSub = player.addListener('audioTrackChange', handleSync);

    return () => {
      statusSub.remove();
      sourceLoadSub.remove();
      playingSub.remove();
      audioTrackSub.remove();
      const sessionId = activeSessionIdRef.current;
      activeSessionIdRef.current = 0;
      appliedRef.current = null;
      if (sessionId > 0) {
        AudioBoost.release(sessionId);
      }
    };
  }, [player, syncBoost]);

  const setGainMb = useCallback(
    async (next: AudioBoostGainMb) => {
      const version = ++editVersionRef.current;
      setGainMbState(next);
      try {
        await setSetting(db, AUDIO_BOOST_SETTING_KEY, String(next));
      } catch (error) {
        console.warn(`[player] Could not save ${AUDIO_BOOST_SETTING_KEY}:`, error);
        const stored = await getSetting(db, AUDIO_BOOST_SETTING_KEY).catch(() => null);
        if (version === editVersionRef.current) {
          setGainMbState(parseAudioBoost(stored));
        }
      }
    },
    [db],
  );

  return { available: AUDIO_BOOST_AVAILABLE, gainMb, setGainMb };
}
