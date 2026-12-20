import {
  applyOledOverrides,
  elevationColor,
  ICON,
  isThemeMode,
  normalizeMaterialColor,
  normalizeMaterialScheme,
  OLED_SURFACE_OVERRIDES,
  RADIUS,
  resolveColorScheme,
  resolveTheme,
  shadowFor,
  SPACING,
  type Material3Theme,
} from '../resolve-theme';

const fake: Material3Theme = {
  light: { primary: '#5e4fa6', background: '#ffffff', surface: '#ffffff', onSurface: '#000000' },
  dark: {
    primary: '#cfbcff',
    background: '#141218',
    surface: '#141218',
    surfaceContainerLow: '#1d1b20',
    surfaceContainer: '#211f26',
    surfaceContainerHigh: '#2b2930',
    onSurface: '#e6e0e9',
  },
};

describe('resolveTheme', () => {
  it('selects the dark palette when scheme is dark', () => {
    const t = resolveTheme(fake, 'dark');
    expect(t.isDark).toBe(true);
    expect(t.isOled).toBe(false);
    expect(t.colors).toBe(fake.dark);
  });

  it('selects the light palette for light or null scheme', () => {
    expect(resolveTheme(fake, 'light').colors).toBe(fake.light);
    expect(resolveTheme(fake, null).isDark).toBe(false);
    expect(resolveTheme(fake, undefined).colors).toBe(fake.light);
  });

  it('exposes the spacing and radius scales', () => {
    const t = resolveTheme(fake, 'light');
    expect(t.spacing).toBe(SPACING);
    expect(t.radius).toBe(RADIUS);
  });

  it('applies true-black OLED overrides in dark mode while keeping accents intact', () => {
    const t = resolveTheme(fake, 'dark', { oled: true });
    expect(t.isDark).toBe(true);
    expect(t.isOled).toBe(true);
    expect(t.colors.background).toBe('#000000');
    expect(t.colors.surface).toBe('#000000');
    expect(t.colors.surfaceContainerLowest).toBe('#000000');
    expect(t.colors.surfaceContainerLow).toBe(OLED_SURFACE_OVERRIDES.surfaceContainerLow);
    expect(t.colors.surfaceContainer).toBe(OLED_SURFACE_OVERRIDES.surfaceContainer);
    expect(t.colors.surfaceContainerHigh).toBe(OLED_SURFACE_OVERRIDES.surfaceContainerHigh);
    expect(t.colors.primary).toBe('#cfbcff');
    expect(t.colors.onSurface).toBe('#e6e0e9');
    expect(t.shadow(1)).toBe('none');
  });

  it('ignores OLED overrides in light mode', () => {
    const t = resolveTheme(fake, 'light', { oled: true });
    expect(t.isDark).toBe(false);
    expect(t.isOled).toBe(false);
    expect(t.colors).toBe(fake.light);
    expect(t.shadow(1)).not.toBe('none');
  });
});

describe('theme mode & color normalization helpers', () => {
  it('validates ThemeMode values', () => {
    expect(isThemeMode('system')).toBe(true);
    expect(isThemeMode('light')).toBe(true);
    expect(isThemeMode('dark')).toBe(true);
    expect(isThemeMode('oled')).toBe(false);
    expect(isThemeMode(null)).toBe(false);
  });

  it('resolves explicit and system color schemes', () => {
    expect(resolveColorScheme('light', 'dark')).toBe('light');
    expect(resolveColorScheme('dark', 'light')).toBe('dark');
    expect(resolveColorScheme('system', 'dark')).toBe('dark');
    expect(resolveColorScheme('system', 'light')).toBe('light');
    expect(resolveColorScheme('system', null)).toBe('light');
  });

  it('strips opaque FF alpha from 8-digit Compose hex colors while preserving translucent ones', () => {
    expect(normalizeMaterialColor('#141218FF')).toBe('#141218');
    expect(normalizeMaterialColor('#cfbcffff')).toBe('#cfbcff');
    expect(normalizeMaterialColor('#14121880')).toBe('#14121880');
    expect(normalizeMaterialColor('#141218')).toBe('#141218');
    expect(normalizeMaterialScheme({ background: '#141218FF', scrim: '#00000080' })).toEqual({
      background: '#141218',
      scrim: '#00000080',
    });
  });

  it('returns original object when OLED overrides are inactive', () => {
    expect(applyOledOverrides(fake.dark, true, false)).toBe(fake.dark);
    expect(applyOledOverrides(fake.light, false, true)).toBe(fake.light);
  });
});

const SCHEME = {
  surface: '#100', surfaceContainerLow: '#111', surfaceContainer: '#122',
  surfaceContainerHigh: '#133', surfaceVariant: '#199',
};
const THEME = { light: SCHEME, dark: SCHEME } as any;

describe('elevation + icon + radius tokens', () => {
  it('maps elevation levels to surface-container tones', () => {
    expect(elevationColor(SCHEME, 0)).toBe('#100');
    expect(elevationColor(SCHEME, 1)).toBe('#111');
    expect(elevationColor(SCHEME, 2)).toBe('#122');
    expect(elevationColor(SCHEME, 3)).toBe('#133');
  });

  it('falls back to surfaceVariant when a tone is absent', () => {
    expect(elevationColor({ surfaceVariant: '#199' }, 2)).toBe('#199');
  });

  it('exposes icon scale and an xl radius', () => {
    expect(ICON.md).toBe(24);
    expect(RADIUS.xl).toBe(28);
  });

  it('attaches icon + elevation + shadow to resolved tokens', () => {
    const t = resolveTheme(THEME, 'dark');
    expect(t.icon.lg).toBe(28);
    expect(t.elevation(2)).toBe('#122');
    expect(t.shadow(1)).toBe(shadowFor(true, 1));
  });
});

describe('RADIUS — Material 3 Expressive shape scale', () => {
  // Values are the M3 shape tokens; see ShapeTokens.kt. `md` is corner.large (16),
  // not corner.medium (12) — that remap is what softened the whole app.
  it('matches the M3 corner tokens', () => {
    expect(RADIUS.none).toBe(0);
    expect(RADIUS.xs).toBe(4); //  corner.extraSmall
    expect(RADIUS.sm).toBe(8); //  corner.small
    expect(RADIUS.md).toBe(16); // corner.large
    expect(RADIUS.lg).toBe(20); // corner.largeIncreased
    expect(RADIUS.xl).toBe(28); // corner.extraLarge
    expect(RADIUS.xxl).toBe(32); // corner.extraLargeIncreased
    expect(RADIUS.max).toBe(48); // corner.extraExtraLarge
  });

  it('increases monotonically so a "bump one step" edit is always rounder', () => {
    const steps = [RADIUS.none, RADIUS.xs, RADIUS.sm, RADIUS.md, RADIUS.lg, RADIUS.xl, RADIUS.xxl, RADIUS.max];
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
    expect(RADIUS.pill).toBeGreaterThan(RADIUS.max);
  });
});

describe('shadowFor', () => {
  it('draws nothing at level 0 or in OLED dark mode', () => {
    expect(shadowFor(false, 0)).toBe('none');
    expect(shadowFor(true, 0)).toBe('none');
    expect(shadowFor(true, 1, true)).toBe('none');
    expect(shadowFor(true, 3, true)).toBe('none');
  });

  it('grows blur and spread with the elevation level', () => {
    const [l1, l2, l3] = [1, 2, 3].map((l) => shadowFor(false, l as 1 | 2 | 3));
    expect(l1).toContain('0px 1px 3px 1px');
    expect(l2).toContain('0px 2px 6px 2px');
    expect(l3).toContain('0px 4px 8px 3px');
  });

  it('keeps every level a valid two-shadow boxShadow string', () => {
    for (const isDark of [false, true]) {
      for (const level of [1, 2, 3] as const) {
        const value = shadowFor(isDark, level);
        expect(value.split('rgba(').length - 1).toBe(2);
        expect(value).toMatch(/^0px 1px 2px 0px rgba\(0,0,0,[\d.]+\), 0px \d+px \d+px \d+px rgba\(0,0,0,[\d.]+\)$/);
      }
    }
  });
});
