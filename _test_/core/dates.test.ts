import { describe, expect, it } from 'vitest';
import { localYmd } from '../../src/core/dates.js';

describe('localYmd', () => {
  it('formats the server-local calendar date as YYYY-MM-DD', () => {
    expect(localYmd(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
    expect(localYmd(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });
});
