import {
  AUDIO_BOOST_LEVELS,
  DEFAULT_AUDIO_BOOST_MB,
  formatAudioBoost,
  parseAudioBoost,
} from '../audio-boost';

describe('AUDIO_BOOST_LEVELS', () => {
  it('defines expected millibel steps from 0 to 1500', () => {
    expect(AUDIO_BOOST_LEVELS).toEqual([0, 300, 600, 900, 1200, 1500]);
    expect(DEFAULT_AUDIO_BOOST_MB).toBe(0);
  });
});

describe('parseAudioBoost', () => {
  it('parses every valid boost level string', () => {
    expect(parseAudioBoost('0')).toBe(0);
    expect(parseAudioBoost('300')).toBe(300);
    expect(parseAudioBoost('600')).toBe(600);
    expect(parseAudioBoost('900')).toBe(900);
    expect(parseAudioBoost('1200')).toBe(1200);
    expect(parseAudioBoost('1500')).toBe(1500);
  });

  it('trims surrounding whitespace', () => {
    expect(parseAudioBoost('  900 \n')).toBe(900);
  });

  it('falls back to 0 for null, undefined, empty, or unknown values', () => {
    expect(parseAudioBoost(null)).toBe(0);
    expect(parseAudioBoost(undefined)).toBe(0);
    expect(parseAudioBoost('')).toBe(0);
    expect(parseAudioBoost('abc')).toBe(0);
    expect(parseAudioBoost('-300')).toBe(0);
    expect(parseAudioBoost('450')).toBe(0);
    expect(parseAudioBoost('2000')).toBe(0);
  });
});

describe('formatAudioBoost', () => {
  it('formats 0 and non-positive or non-finite values as Off', () => {
    expect(formatAudioBoost(0)).toBe('Off');
    expect(formatAudioBoost(-300)).toBe('Off');
    expect(formatAudioBoost(Number.NaN)).toBe('Off');
    expect(formatAudioBoost(Number.POSITIVE_INFINITY)).toBe('Off');
  });

  it('formats positive millibel levels as +N dB', () => {
    expect(formatAudioBoost(300)).toBe('+3 dB');
    expect(formatAudioBoost(600)).toBe('+6 dB');
    expect(formatAudioBoost(900)).toBe('+9 dB');
    expect(formatAudioBoost(1200)).toBe('+12 dB');
    expect(formatAudioBoost(1500)).toBe('+15 dB');
  });
});
