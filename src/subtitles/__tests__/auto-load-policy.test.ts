import { shouldAutoLoadSibling } from '../auto-load-policy';

describe('shouldAutoLoadSibling', () => {
  it.each([
    [false, true, false, true],
    [true, true, false, false],
    [false, false, false, false],
    [false, true, true, false],
  ])('with embedded=%s, folder=%s, suppressed=%s returns %s', (embedded, folder, suppress, expected) => {
    expect(shouldAutoLoadSibling(embedded, folder, suppress)).toBe(expected);
  });
});
