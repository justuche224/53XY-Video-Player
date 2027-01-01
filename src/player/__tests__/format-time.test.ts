import { clockPartsToSec, formatTime, secToClockParts } from '../format-time';
describe('formatTime', () => {
  it('formats under an hour as m:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(9)).toBe('0:09');
    expect(formatTime(754)).toBe('12:34');
  });
  it('formats an hour or more as h:mm:ss', () => {
    expect(formatTime(3661)).toBe('1:01:01');
  });
  it('clamps bad input to 0:00', () => {
    expect(formatTime(-5)).toBe('0:00');
    expect(formatTime(NaN)).toBe('0:00');
  });
});

describe('clockPartsToSec', () => {
  it.each([
    ['2', '10', 130], ['', '45', 45], ['3', '', 180], ['0', '0', 0], ['10', '05', 605],
  ] as const)('clockPartsToSec(%s, %s) is %s', (m, s, expected) => {
    expect(clockPartsToSec(m, s)).toBe(expected);
  });

  it.each([['', ''], [' ', ''], ['1', '60'], ['1', '75'], ['a', '1'], ['1', '-2'], ['1.5', '0'], ['1', '123']] as const)(
    'clockPartsToSec(%s, %s) is null',
    (m, s) => {
      expect(clockPartsToSec(m, s)).toBeNull();
    },
  );
});

describe('secToClockParts', () => {
  it.each([[130, '2', '10'], [45, '0', '45'], [605, '10', '05'], [0, '0', '00']] as const)(
    'secToClockParts(%s)',
    (sec, minutes, seconds) => {
      expect(secToClockParts(sec)).toEqual({ minutes, seconds });
    },
  );
});
