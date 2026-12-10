import { NativeModule, requireOptionalNativeModule } from 'expo';

export interface ExportClipResult {
  /** file:// uri of the written MP4 clip. */
  uri: string;
  /** Actual duration of the exported clip in milliseconds. */
  durationMs: number;
}

declare class ClipExporterModule extends NativeModule<{}> {
  /**
   * Losslessly remuxes video & audio tracks between `[startMs, endMs]` into an
   * MP4 file at `outPath` using Android's MediaExtractor + MediaMuxer.
   */
  exportClip(
    sourceUri: string,
    startMs: number,
    endMs: number,
    outPath: string,
  ): Promise<ExportClipResult>;
}

export default requireOptionalNativeModule<ClipExporterModule>('ClipExporter');
