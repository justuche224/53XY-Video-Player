import { registerWebModule, NativeModule } from 'expo';

// Audio boost via Android LoudnessEnhancer is Android-only; web is a no-op stub.
class AudioBoostModule extends NativeModule<{}> {
  setBoost(_sessionId: number, _gainMb: number): boolean {
    return false;
  }
  release(_sessionId: number): void {}
}

export default registerWebModule(AudioBoostModule, 'AudioBoostModule');
