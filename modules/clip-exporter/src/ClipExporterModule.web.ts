import { NativeModule, registerWebModule } from 'expo';

import type { ExportClipResult } from './ClipExporterModule';

// Clip export is Android-only; web is a stub.
class ClipExporterModule extends NativeModule<{}> {
  async exportClip(
    _sourceUri: string,
    _startMs: number,
    _endMs: number,
    _outPath: string,
  ): Promise<ExportClipResult> {
    throw new Error('ClipExporter is only supported on Android');
  }
}

export default registerWebModule(ClipExporterModule, 'ClipExporterModule');
