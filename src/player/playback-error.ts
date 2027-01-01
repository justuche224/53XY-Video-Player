const MOVED = 'The file was moved or deleted.';
const UNKNOWN = 'Something went wrong while playing it.';

/**
 * Why a video didn't play, in words, from ExoPlayer's name for the error.
 *
 * `code` is null when the player had already failed before anyone was listening.
 * Only a missing file fails that fast, so then the file itself is checked.
 */
export function playbackErrorReason(code: string | null, fileExists: () => boolean): string {
  if (code === null) return fileExists() ? UNKNOWN : MOVED;
  if (code === 'ERROR_CODE_IO_FILE_NOT_FOUND') return MOVED;
  if (code === 'ERROR_CODE_IO_NO_PERMISSION') return "53XY isn't allowed to open this file.";
  if (code.startsWith('ERROR_CODE_IO_')) return "The file couldn't be read.";
  if (code.startsWith('ERROR_CODE_PARSING_')) return "The file is damaged, or it's a kind 53XY can't read.";
  if (code === 'ERROR_CODE_DECODING_RESOURCES_RECLAIMED') return 'Another app needed the video decoder.';
  if (code.startsWith('ERROR_CODE_DECOD')) return "This phone can't decode this video.";
  if (code.startsWith('ERROR_CODE_AUDIO_TRACK_')) return "The sound couldn't be started.";
  return UNKNOWN;
}
