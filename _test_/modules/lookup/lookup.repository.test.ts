import { describe, expect, it } from 'vitest';
import { likePattern } from '../../../src/modules/lookup/lookup.repository.js';

describe('likePattern', () => {
  it('wraps with % and escapes wildcards', () => {
    expect(likePattern('abc')).toBe('%abc%');
    expect(likePattern('50%_x\\')).toBe('%50\\%\\_x\\\\%');
  });
});
