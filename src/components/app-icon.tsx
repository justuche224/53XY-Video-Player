import { SymbolView, type AndroidSymbol } from 'expo-symbols';
import regularWeight from 'expo-symbols/androidWeights/regular';
import semiBoldWeight from 'expo-symbols/androidWeights/semiBold';
import { View } from 'react-native';

export type AppIconName = AndroidSymbol;

/**
 * Material Symbols font map to merge into `useFonts(...)` in `_layout.tsx`
 * so both regular and active/semibold weights are preloaded before the splash
 * hides.
 */
export const MATERIAL_SYMBOL_FONTS = {
  [regularWeight.name]: regularWeight.font,
  [semiBoldWeight.name]: semiBoldWeight.font,
} as const;

const WEIGHT_REGULAR = { ios: 'regular' as const, android: regularWeight };
const WEIGHT_BOLD = { ios: 'semibold' as const, android: semiBoldWeight };

/**
 * Unified Material Symbols icon primitive powered by `expo-symbols`.
 * Uses `weight="bold"` for active/selected states (e.g. active navigation tabs,
 * selected chips, checked indicators) and `weight="regular"` at rest.
 */
export function AppIcon({
  name,
  size = 24,
  color,
  weight = 'regular',
}: {
  name: AppIconName;
  size?: number;
  color: string;
  weight?: 'regular' | 'bold';
}) {
  return (
    <SymbolView
      name={{ android: name, web: name }}
      size={size}
      tintColor={color}
      weight={weight === 'bold' ? WEIGHT_BOLD : WEIGHT_REGULAR}
      fallback={<View style={{ width: size, height: size }} />}
    />
  );
}
