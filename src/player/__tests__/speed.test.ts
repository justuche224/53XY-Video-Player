import { nextRate, SPEED_CYCLE } from '../speed';

describe('nextRate', () => {
  it('steps through every speed and comes back to normal', () => {
    const seen: number[] = [];
    let rate = 1;
    do {
      rate = nextRate(rate);
      seen.push(rate);
    } while (rate !== 1);
    expect(seen).toEqual([1.25, 1.5, 1.75, 2, 0.5, 1]);
    expect(SPEED_CYCLE).toHaveLength(seen.length);
  });

  it('returns to normal from a speed that is not in the list', () => {
    expect(nextRate(3)).toBe(1);
  });
});
