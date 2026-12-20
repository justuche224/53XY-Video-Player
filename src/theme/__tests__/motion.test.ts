import { MOTION, MOTION_REDUCED, resolveSpring, springFromExpressive } from '../motion';

describe('M3 Expressive spring motion tokens', () => {
  it('converts dampingRatio and stiffness to Reanimated damping = 2 * zeta * sqrt(k * m)', () => {
    expect(springFromExpressive(0.6, 800)).toEqual({ damping: 34, stiffness: 800, mass: 1 });
    expect(springFromExpressive(1.0, 1600)).toEqual({ damping: 80, stiffness: 1600, mass: 1 });
  });

  it('keeps spatial springs underdamped and effects springs critically damped', () => {
    const zeta = (c: { damping?: number; stiffness?: number; mass?: number }) =>
      (c.damping ?? 0) / (2 * Math.sqrt((c.stiffness ?? 1) * (c.mass ?? 1)));

    expect(zeta(MOTION.fastSpatial)).toBeLessThan(0.7);
    expect(zeta(MOTION.defaultSpatial)).toBeLessThan(0.9);
    expect(zeta(MOTION.slowSpatial)).toBeLessThan(0.9);

    expect(zeta(MOTION.fastEffects)).toBeCloseTo(1.0, 1);
    expect(zeta(MOTION.defaultEffects)).toBeCloseTo(1.0, 1);
    expect(zeta(MOTION.slowEffects)).toBeCloseTo(1.0, 1);
  });

  it('returns the instant settle config when reduced motion is enabled', () => {
    expect(resolveSpring(MOTION.defaultSpatial, false)).toBe(MOTION.defaultSpatial);
    expect(resolveSpring(MOTION.defaultSpatial, true)).toBe(MOTION_REDUCED);
  });
});
