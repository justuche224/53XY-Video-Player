import { playbackErrorReason } from '../playback-error';

const here = () => true;
const gone = () => false;

describe('playbackErrorReason', () => {
  it.each([
    ['ERROR_CODE_IO_FILE_NOT_FOUND', 'The file was moved or deleted.'],
    ['ERROR_CODE_IO_NO_PERMISSION', "53XY isn't allowed to open this file."],
    ['ERROR_CODE_IO_UNSPECIFIED', "The file couldn't be read."],
    ['ERROR_CODE_IO_READ_POSITION_OUT_OF_RANGE', "The file couldn't be read."],
    ['ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED', "The file is damaged, or it's a kind 53XY can't read."],
    ['ERROR_CODE_PARSING_CONTAINER_MALFORMED', "The file is damaged, or it's a kind 53XY can't read."],
    ['ERROR_CODE_DECODER_INIT_FAILED', "This phone can't decode this video."],
    ['ERROR_CODE_DECODING_FORMAT_UNSUPPORTED', "This phone can't decode this video."],
    ['ERROR_CODE_DECODING_RESOURCES_RECLAIMED', 'Another app needed the video decoder.'],
    ['ERROR_CODE_AUDIO_TRACK_INIT_FAILED', "The sound couldn't be started."],
    ['ERROR_CODE_UNSPECIFIED', 'Something went wrong while playing it.'],
    ['ERROR_CODE_FROM_THE_FUTURE', 'Something went wrong while playing it.'],
  ])('explains %s', (code, reason) => {
    expect(playbackErrorReason(code, here)).toBe(reason);
  });

  // A missing file fails so fast that the error can arrive before the screen is
  // listening. Then there is no code, only a failed player.
  it('checks for the file itself when there is no code', () => {
    expect(playbackErrorReason(null, gone)).toBe('The file was moved or deleted.');
    expect(playbackErrorReason(null, here)).toBe('Something went wrong while playing it.');
  });

  it("doesn't touch the disk when the code already says what happened", () => {
    const fileExists = jest.fn(() => false);
    playbackErrorReason('ERROR_CODE_DECODING_FAILED', fileExists);
    expect(fileExists).not.toHaveBeenCalled();
  });
});
