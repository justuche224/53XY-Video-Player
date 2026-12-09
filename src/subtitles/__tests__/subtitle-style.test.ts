import {
  DEFAULT_SUBTITLE_STYLE,
  SUBTITLE_BG_OPTIONS,
  SUBTITLE_FONT_SIZES,
  SUBTITLE_POSITIONS,
  SUBTITLE_SIZES,
  parseSubtitleBgOpacity,
  parseSubtitleBool,
  parseSubtitlePosition,
  parseSubtitleSize,
  resolveSubtitleBottomOffset,
} from '../subtitle-style';

describe('subtitle-style', () => {
  describe('defaults and option arrays', () => {
    it('exports expected option arrays and defaults', () => {
      expect(SUBTITLE_SIZES).toEqual(['s', 'm', 'l', 'xl']);
      expect(SUBTITLE_BG_OPTIONS).toEqual([0, 0.45, 0.75]);
      expect(SUBTITLE_POSITIONS).toEqual(['low', 'default', 'high']);
      expect(DEFAULT_SUBTITLE_STYLE).toEqual({
        size: 'm',
        bgOpacity: 0,
        position: 'default',
        bold: false,
      });
      expect(SUBTITLE_FONT_SIZES.s).toBeLessThan(SUBTITLE_FONT_SIZES.m);
      expect(SUBTITLE_FONT_SIZES.m).toBeLessThan(SUBTITLE_FONT_SIZES.l);
      expect(SUBTITLE_FONT_SIZES.l).toBeLessThan(SUBTITLE_FONT_SIZES.xl);
    });
  });

  describe('parseSubtitleSize', () => {
    it('parses all valid size keys', () => {
      expect(parseSubtitleSize('s')).toBe('s');
      expect(parseSubtitleSize('m')).toBe('m');
      expect(parseSubtitleSize('l')).toBe('l');
      expect(parseSubtitleSize('xl')).toBe('xl');
    });

    it('falls back to default for null, empty, or unknown values', () => {
      expect(parseSubtitleSize(null)).toBe(DEFAULT_SUBTITLE_STYLE.size);
      expect(parseSubtitleSize('')).toBe(DEFAULT_SUBTITLE_STYLE.size);
      expect(parseSubtitleSize('M')).toBe(DEFAULT_SUBTITLE_STYLE.size);
      expect(parseSubtitleSize('xxl')).toBe(DEFAULT_SUBTITLE_STYLE.size);
    });
  });

  describe('parseSubtitleBgOpacity', () => {
    it('parses all valid opacity values', () => {
      expect(parseSubtitleBgOpacity('0')).toBe(0);
      expect(parseSubtitleBgOpacity('0.45')).toBe(0.45);
      expect(parseSubtitleBgOpacity('0.75')).toBe(0.75);
      expect(parseSubtitleBgOpacity('0.450')).toBe(0.45);
    });

    it('falls back to default for null, empty, or unsupported values', () => {
      expect(parseSubtitleBgOpacity(null)).toBe(DEFAULT_SUBTITLE_STYLE.bgOpacity);
      expect(parseSubtitleBgOpacity('')).toBe(DEFAULT_SUBTITLE_STYLE.bgOpacity);
      expect(parseSubtitleBgOpacity('   ')).toBe(DEFAULT_SUBTITLE_STYLE.bgOpacity);
      expect(parseSubtitleBgOpacity('0.5')).toBe(DEFAULT_SUBTITLE_STYLE.bgOpacity);
      expect(parseSubtitleBgOpacity('1')).toBe(DEFAULT_SUBTITLE_STYLE.bgOpacity);
      expect(parseSubtitleBgOpacity('dark')).toBe(DEFAULT_SUBTITLE_STYLE.bgOpacity);
    });
  });

  describe('parseSubtitlePosition', () => {
    it('parses all valid position values', () => {
      expect(parseSubtitlePosition('low')).toBe('low');
      expect(parseSubtitlePosition('default')).toBe('default');
      expect(parseSubtitlePosition('high')).toBe('high');
    });

    it('falls back to default for null or invalid values', () => {
      expect(parseSubtitlePosition(null)).toBe(DEFAULT_SUBTITLE_STYLE.position);
      expect(parseSubtitlePosition('')).toBe(DEFAULT_SUBTITLE_STYLE.position);
      expect(parseSubtitlePosition('top')).toBe(DEFAULT_SUBTITLE_STYLE.position);
      expect(parseSubtitlePosition('HIGH')).toBe(DEFAULT_SUBTITLE_STYLE.position);
    });
  });

  describe('parseSubtitleBool', () => {
    it('parses explicit true and false strings', () => {
      expect(parseSubtitleBool('true')).toBe(true);
      expect(parseSubtitleBool('false')).toBe(false);
    });

    it('falls back to default for null or unrecognized strings', () => {
      expect(parseSubtitleBool(null)).toBe(DEFAULT_SUBTITLE_STYLE.bold);
      expect(parseSubtitleBool('')).toBe(DEFAULT_SUBTITLE_STYLE.bold);
      expect(parseSubtitleBool('1')).toBe(DEFAULT_SUBTITLE_STYLE.bold);
      expect(parseSubtitleBool('yes')).toBe(DEFAULT_SUBTITLE_STYLE.bold);
    });
  });

  describe('resolveSubtitleBottomOffset', () => {
    it('orders resting offsets low < default < high and adds bottom inset', () => {
      const low = resolveSubtitleBottomOffset(false, 'low', 0);
      const mid = resolveSubtitleBottomOffset(false, 'default', 0);
      const high = resolveSubtitleBottomOffset(false, 'high', 0);

      expect(low).toBe(12);
      expect(mid).toBe(24);
      expect(high).toBe(56);
      expect(low).toBeLessThan(mid);
      expect(mid).toBeLessThan(high);

      expect(resolveSubtitleBottomOffset(false, 'default', 16)).toBe(40);
      expect(resolveSubtitleBottomOffset(false, 'high', 20)).toBe(76);
    });

    it('clears the bottom bar when lifted and keeps high above default', () => {
      const lowLifted = resolveSubtitleBottomOffset(true, 'low', 0);
      const midLifted = resolveSubtitleBottomOffset(true, 'default', 0);
      const highLifted = resolveSubtitleBottomOffset(true, 'high', 0);

      expect(lowLifted).toBe(96);
      expect(midLifted).toBe(96);
      expect(highLifted).toBe(128);
      expect(lowLifted).toBeGreaterThan(resolveSubtitleBottomOffset(false, 'low', 0));
      expect(midLifted).toBeGreaterThan(resolveSubtitleBottomOffset(false, 'default', 0));
      expect(highLifted).toBeGreaterThan(midLifted);
      expect(resolveSubtitleBottomOffset(true, 'high', 12)).toBe(140);
    });

    it('clamps negative bottom insets to zero', () => {
      expect(resolveSubtitleBottomOffset(false, 'default', -10)).toBe(24);
      expect(resolveSubtitleBottomOffset(true, 'default', -5)).toBe(96);
    });
  });
});
