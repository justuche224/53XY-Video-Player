import { NativeModule, requireOptionalNativeModule } from 'expo';

declare class AudioBoostModule extends NativeModule<{}> {
  /**
   * Apply a LoudnessEnhancer gain (in millibels, 0..1500) to an Android audio session.
   * Passing gainMb = 0 disables and releases any enhancer attached to that session.
   * Returns true if applied/released cleanly, false if unavailable or sessionId <= 0.
   */
  setBoost(sessionId: number, gainMb: number): boolean;
  /** Disable and release any LoudnessEnhancer attached to the given audio session. */
  release(sessionId: number): void;
}

export default requireOptionalNativeModule<AudioBoostModule>('AudioBoost');
