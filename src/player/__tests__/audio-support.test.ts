import {
  audioFormatName,
  audioNotice,
  isAudioTrackSupported,
  unsupportedSuffix,
  type AudioTrackInfo,
} from '../audio-support';

describe('audioFormatName', () => {
  test.each([
    ['audio/vnd.dts', 'DTS'],
    ['audio/vnd.dts.hd', 'DTS-HD'],
    ['audio/vnd.dts.hd;profile=lbr', 'DTS Express'],
    ['audio/vnd.dts.uhd;profile=p2', 'DTS:X'],
    ['audio/true-hd', 'TrueHD'],
    ['audio/ac3', 'AC3'],
    ['audio/eac3', 'E-AC3'],
    ['audio/eac3-joc', 'E-AC3 Atmos'],
    ['audio/ac4', 'AC-4'],
    ['audio/mp4a-latm', 'AAC'],
    ['audio/mpeg', 'MP3'],
    ['audio/flac', 'FLAC'],
    ['audio/opus', 'Opus'],
    ['audio/vorbis', 'Vorbis'],
    ['audio/alac', 'ALAC'],
    ['audio/raw', 'PCM'],
    ['audio/x-something', 'X-SOMETHING'],
    ['audio/x-something;profile=1', 'X-SOMETHING'],
    ['AUDIO/VND.DTS', 'DTS'],
    ['AUDIO/VND.DTS.HD;PROFILE=LBR', 'DTS Express'],
  ])('%s -> %s', (codec, name) => {
    expect(audioFormatName(codec)).toBe(name);
  });

  test('missing codec', () => {
    expect(audioFormatName(null)).toBe('Unknown format');
    expect(audioFormatName(undefined)).toBe('Unknown format');
    expect(audioFormatName('')).toBe('Unknown format');
    expect(audioFormatName('audio/')).toBe('Unknown format');
  });
});

describe('isAudioTrackSupported', () => {
  const base = { label: 'English', language: 'en' };
  test('flag decides, missing means supported', () => {
    expect(isAudioTrackSupported({ ...base, isSupported: false })).toBe(false);
    expect(isAudioTrackSupported({ ...base, isSupported: true })).toBe(true);
    expect(isAudioTrackSupported(base)).toBe(true);
  });
});

const en = (extra: Partial<AudioTrackInfo> = {}): AudioTrackInfo => ({
  id: 'en', label: 'English', language: 'en', codec: 'audio/mp4a-latm', isSupported: true, ...extra,
});
const ja = (extra: Partial<AudioTrackInfo> = {}): AudioTrackInfo => ({
  id: 'ja', label: 'Japanese', language: 'ja', codec: 'audio/mp4a-latm', isSupported: true, ...extra,
});
const dts = (extra: Partial<AudioTrackInfo> = {}): AudioTrackInfo =>
  ({ id: 'dts', label: 'DTS track', language: 'ja', codec: 'audio/vnd.dts', isSupported: false, ...extra });

describe('audioNotice', () => {
  test('one supported track -> null', () => {
    expect(audioNotice([en()], 'en')).toBeNull();
  });
  test('no support fields at all -> null', () => {
    const a = { id: 'en', label: 'English', language: 'en' };
    const b = { id: 'ja', label: 'Japanese', language: 'ja', isDefault: true };
    expect(audioNotice([a, b], 'ja')).toBeNull();
  });
  test('default unsupported, second playing -> fallback', () => {
    expect(audioNotice([dts({ isDefault: true }), en()], 'en')).toEqual({
      kind: 'fallback',
      message: "DTS audio isn't supported on this device — playing English (AAC)",
    });
  });
  test('no default flag: first unsupported, second playing', () => {
    expect(audioNotice([dts(), en()], 'en')).toEqual({
      kind: 'fallback',
      message: "DTS audio isn't supported on this device — playing English (AAC)",
    });
  });
  test('default supported, non-default unsupported -> null', () => {
    expect(audioNotice([en({ isDefault: true }), dts()], 'en')).toBeNull();
  });
  test('all unsupported -> none', () => {
    const t = dts({ codec: 'audio/true-hd', isDefault: true });
    const u = en({ isSupported: false, codec: 'audio/ac3' });
    expect(audioNotice([u, t], null)).toEqual({
      kind: 'none',
      message: "This video's audio (TrueHD) can't be played on this device",
    });
  });
  test('playingId null -> first supported track', () => {
    expect(audioNotice([dts({ isDefault: true }), ja(), en()], null)).toEqual({
      kind: 'fallback',
      message: "DTS audio isn't supported on this device — playing Japanese (AAC)",
    });
  });
  test('label falls back to language, then Unknown', () => {
    expect(audioNotice([dts(), en({ label: '' })], 'en')?.message).toContain('playing en (AAC)');
    expect(audioNotice([dts(), en({ label: '', language: '' })], 'en')?.message).toContain(
      'playing Unknown (AAC)',
    );
  });
  test('empty list -> null', () => {
    expect(audioNotice([], null)).toBeNull();
  });
});

describe('unsupportedSuffix', () => {
  test('unsupported names the format', () => {
    expect(unsupportedSuffix(dts())).toBe(' · DTS — not supported');
  });
  test('supported -> null', () => {
    expect(unsupportedSuffix(en())).toBeNull();
  });
  test('unknown codec', () => {
    expect(unsupportedSuffix(dts({ codec: null }))).toBe(' · Unknown format — not supported');
  });
});
