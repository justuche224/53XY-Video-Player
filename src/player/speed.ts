// Tap order. 0.5× sits last so "a bit faster" is always the next tap.
export const SPEED_CYCLE: readonly number[] = [1, 1.25, 1.5, 1.75, 2, 0.5];

export function nextRate(current: number): number {
  const index = SPEED_CYCLE.indexOf(current);
  return index === -1 ? 1 : SPEED_CYCLE[(index + 1) % SPEED_CYCLE.length];
}
