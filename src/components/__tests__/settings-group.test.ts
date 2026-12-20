import { RADIUS } from '@/theme/resolve-theme';

jest.mock('@/theme/theme-provider', () => ({
  useTheme: () => ({
    colors: { onSurface: '#fff', primary: '#abc', onSurfaceVariant: '#aaa' },
    spacing: require('@/theme/resolve-theme').SPACING,
    radius: require('@/theme/resolve-theme').RADIUS,
    elevation: () => '#121216',
  }),
}));

import { segmentedCardRadii } from '../settings-group';

describe('segmentedCardRadii', () => {
  it('rounds all four corners for a single-item group', () => {
    expect(segmentedCardRadii(0, 1)).toEqual({
      borderTopLeftRadius: RADIUS.lg,
      borderTopRightRadius: RADIUS.lg,
      borderBottomLeftRadius: RADIUS.lg,
      borderBottomRightRadius: RADIUS.lg,
    });
  });

  it('rounds outer edges and tightens inner edges for a two-item group', () => {
    expect(segmentedCardRadii(0, 2)).toEqual({
      borderTopLeftRadius: RADIUS.lg,
      borderTopRightRadius: RADIUS.lg,
      borderBottomLeftRadius: RADIUS.xs,
      borderBottomRightRadius: RADIUS.xs,
    });
    expect(segmentedCardRadii(1, 2)).toEqual({
      borderTopLeftRadius: RADIUS.xs,
      borderTopRightRadius: RADIUS.xs,
      borderBottomLeftRadius: RADIUS.lg,
      borderBottomRightRadius: RADIUS.lg,
    });
  });

  it('uses tight inner corners on all four sides for middle items', () => {
    expect(segmentedCardRadii(1, 3)).toEqual({
      borderTopLeftRadius: RADIUS.xs,
      borderTopRightRadius: RADIUS.xs,
      borderBottomLeftRadius: RADIUS.xs,
      borderBottomRightRadius: RADIUS.xs,
    });
  });
});
