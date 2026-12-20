import type { WithSpringConfig } from 'react-native-reanimated';

/**
 * Material 3 Expressive spring motion scheme (`MotionScheme.expressive()`).
 *
 * Values are derived directly from Jetpack Compose's expressive tokens
 * (`dampingRatio` ζ, `stiffness` k) converted to Reanimated's physics form
 * `damping = 2 * ζ * sqrt(k * mass)` at `mass = 1`:
 *
 * - **Spatial** springs (ζ < 1) carry subtle physical overshoot for position,
 *   size, and corner-radius morphs.
 * - **Effects** springs (ζ = 1) are critically damped with zero overshoot for
 *   opacity, scrims, and colour cross-fades.
 */
export function springFromExpressive(dampingRatio: number, stiffness: number, mass = 1): WithSpringConfig {
  return {
    damping: Math.round(2 * dampingRatio * Math.sqrt(stiffness * mass)),
    stiffness,
    mass,
  };
}

export const MOTION = {
  /** Small controls, press morphs, toggles, chips (ζ = 0.6, k = 800). */
  fastSpatial: springFromExpressive(0.6, 800),
  /** Tab indicator, segmented pills, cards, sheets (ζ = 0.8, k = 380). */
  defaultSpatial: springFromExpressive(0.8, 380),
  /** Full-screen hero and shared transitions (ζ = 0.8, k = 200). */
  slowSpatial: springFromExpressive(0.8, 200),
  /** Quick opacity / colour shifts (ζ = 1.0, k = 3800). */
  fastEffects: springFromExpressive(1.0, 3800),
  /** Header scrims, overlays, backdrops (ζ = 1.0, k = 1600). */
  defaultEffects: springFromExpressive(1.0, 1600),
  /** Large fades / cross-fades (ζ = 1.0, k = 800). */
  slowEffects: springFromExpressive(1.0, 800),
} as const;

/** Instant settle config for `useReducedMotion()` consumers. */
export const MOTION_REDUCED: WithSpringConfig = {
  damping: 1000,
  stiffness: 10000,
  mass: 0.1,
};

export function resolveSpring(
  config: WithSpringConfig,
  reducedMotion: boolean,
): WithSpringConfig {
  return reducedMotion ? MOTION_REDUCED : config;
}
