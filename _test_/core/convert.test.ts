import { describe, expect, it } from 'vitest';
import { toDbNumber, toNumber } from '../../src/core/convert.js';

describe('toNumber (legacy varchar money/number columns -> number)', () => {
  it.each([
    ['120', 120],
    [' 12.50 ', 12.5],
    ['', 0],
    [null, 0],
    [undefined, 0],
    ['abc', 0],
    [42, 42],
    ['1,200', 1200],
  ])('%j -> %j', (input, expected) => {
    expect(toNumber(input)).toBe(expected);
  });
});

describe('toDbNumber (number -> varchar column value)', () => {
  it('writes integers without decimals and trims float noise', () => {
    expect(toDbNumber(120)).toBe('120');
    expect(toDbNumber(0.1 + 0.2)).toBe('0.3');
    expect(toDbNumber(12.5)).toBe('12.5');
  });
});
