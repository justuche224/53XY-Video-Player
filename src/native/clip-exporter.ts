// Thin re-export of the local ClipExporter Expo module (Android lossless
// MediaExtractor + MediaMuxer clip remuxing), so app code imports via @/native.
export { default as ClipExporter } from '../../modules/clip-exporter/src/ClipExporterModule';
export type { ExportClipResult } from '../../modules/clip-exporter/src/ClipExporterModule';
