import {
  audioFormatName,
  audioNotice,
  isAudioTrackSupported,
  matchPlayableTrack,
  restoreAudio,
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

  test.each([
    ['audio/x-unknown', 'Unknown format'],
    ['audio/vnd.dts.uhd', 'DTS:X'],
    ['audio/vnd.dts.uhd;profile=p1', 'DTS:X'],
    ['AUDIO/VND.DTS.UHD', 'DTS:X'],
  ])('%s -> %s', (codec, name) => {
    expect(audioFormatName(codec)).toBe(name);
  });

  test('object prototype keys are not format names', () => {
    expect(audioFormatName('constructor')).toBe('CONSTRUCTOR');
    expect(audioFormatName('toString')).toBe('TOSTRING');
    expect(audioFormatName('__proto__')).toBe('__PROTO__');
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
  test('no playingId: names the selected track, not the first supported one', () => {
    expect(audioNotice([dts({ isDefault: true }), ja(), en({ isSelected: true })], null)).toEqual({
      kind: 'fallback',
      message: "DTS audio isn't supported on this device — playing English (AAC)",
    });
  });
  test('a selected but unsupported track is ignored', () => {
    expect(
      audioNotice([dts({ isDefault: true, isSelected: true }), ja(), en()], null)?.message,
    ).toBe("DTS audio isn't supported on this device — playing Japanese (AAC)");
  });
  test('playingId wins over isSelected', () => {
    expect(
      audioNotice([dts({ isDefault: true }), ja(), en({ isSelected: true })], 'ja')?.message,
    ).toContain('playing Japanese (AAC)');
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

describe('restoreAudio', () => {
  const memory = { language: 'ja', name: null, index: 0 };
  test('switches to the remembered track and names it', () => {
    const player: { audioTrack: AudioTrackInfo | null } = { audioTrack: null };
    const tracks = [en(), ja()];
    expect(restoreAudio(player, tracks, memory)).toBe('Japanese');
    expect(player.audioTrack).toBe(tracks[1]);
  });
  // One player goes on to the next file in picture-in-picture. Track ids repeat
  // from file to file, and it still reports the track chosen in the last one.
  test('also when the player still names the same track of the previous file', () => {
    const player: { audioTrack: AudioTrackInfo | null } = { audioTrack: ja() };
    const tracks = [en({ isSelected: true }), ja({ isSelected: false })];
    expect(restoreAudio(player, tracks, memory)).toBe('Japanese');
    expect(player.audioTrack).toBe(tracks[1]);
  });
  test('leaves a file without that language alone', () => {
    const player: { audioTrack: AudioTrackInfo | null } = { audioTrack: null };
    expect(restoreAudio(player, [en()], memory)).toBeNull();
    expect(player.audioTrack).toBeNull();
  });
});

describe('matchPlayableTrack', () => {
  const aacJa = ja({ id: 'aac-ja' });
  test('first language match unsupported -> later playable match', () => {
    expect(matchPlayableTrack([dts(), en(), aacJa], { language: 'ja', name: null, index: 0 })).toBe(aacJa);
  });
  test('supported first match is used as is', () => {
    const tracks = [ja(), en()];
    expect(matchPlayableTrack(tracks, { language: 'en', name: null, index: 1 })).toBe(tracks[1]);
  });
  test('language and name: exact playable match preferred', () => {
    const named = ja({ id: 'named', name: 'Commentary' });
    const tracks = [dts({ name: 'Commentary' }), aacJa, named];
    expect(matchPlayableTrack(tracks, { language: 'ja', name: 'Commentary', index: 0 })).toBe(named);
  });
  test('no playable track in the remembered language -> null', () => {
    expect(matchPlayableTrack([dts(), en()], { language: 'ja', name: null, index: 0 })).toBeNull();
  });
  test('index alone never picks a different track', () => {
    expect(matchPlayableTrack([dts(), en()], { language: null, name: null, index: 0 })).toBeNull();
  });
  test('no match at all -> null', () => {
    expect(matchPlayableTrack([en()], { language: 'fr', name: null, index: null })).toBeNull();
  });
});
