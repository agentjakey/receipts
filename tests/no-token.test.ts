import { describe, expect, it } from 'vitest';
import { assertNoToken, tokensVisible } from '../scripts/lib/no-token.ts';

describe('build token guard', () => {
  it('throws in CI when any GitHub token is in the environment', () => {
    for (const k of ['GH_TOKEN', 'GITHUB_TOKEN', 'WRAPPED_TOKEN']) {
      expect(() => assertNoToken('test', { CI: 'true', [k]: 'x' })).toThrow(k);
    }
  });
  it('passes in CI without tokens, and names nothing but the variable', () => {
    expect(() => assertNoToken('test', { CI: 'true' })).not.toThrow();
    expect(tokensVisible({ GH_TOKEN: 'secret-value' })).toEqual(['GH_TOKEN']);
  });
  it('this test process itself has no token in CI', () => {
    if (process.env.CI) expect(tokensVisible()).toEqual([]);
  });
});
