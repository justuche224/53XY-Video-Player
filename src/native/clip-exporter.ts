// Typed wrapper around the local ClipExporter Expo module (Android lossless
// MediaExtractor + MediaMuxer clip remuxing), so app code imports via @/native.
// Safely degrades when the native module is unavailable (iOS, web, Jest, or
// before native rebuild): isAvailable() returns false and exportClip rejects.
import ClipExporterModule from '../../modules/clip-exporter/src/ClipExporterModule';
import type { ExportClipResult } from '../../modules/clip-exporter/src/ClipExporterModule';

export type { ExportClipResult };

export const ClipExporter = {
  isAvailable(): boolean {
    return ClipExporterModule !== null && ClipExporterModule !== undefined;
  },
  exportClip(
    sourceUri: string,
    startMs: number,
    endMs: number,
    outPath: string,
  ): Promise<ExportClipResult> {
    if (!ClipExporterModule) {
      return Promise.reject(new Error('Clip export is not available on this device'));
    }
    return ClipExporterModule.exportClip(sourceUri, startMs, endMs, outPath);
  },
};
