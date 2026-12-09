// Typed wrapper around the local AudioBoost Expo module (Android LoudnessEnhancer
// attached to ExoPlayer's audioSessionId). Safely degrades to no-ops when the
// native module is unavailable (iOS, web, Jest, or before native rebuild).
import AudioBoostModule from '../../modules/audio-boost/src/AudioBoostModule';

export const AudioBoost = {
  isAvailable(): boolean {
    return AudioBoostModule !== null && AudioBoostModule !== undefined;
  },
  setBoost(sessionId: number, gainMb: number): boolean {
    if (!AudioBoostModule) return false;
    return AudioBoostModule.setBoost(sessionId, gainMb);
  },
  release(sessionId: number): void {
    AudioBoostModule?.release(sessionId);
  },
};
