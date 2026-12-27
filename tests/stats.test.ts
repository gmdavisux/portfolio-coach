import { describe, expect, it } from 'vitest';
import { statsEnabled } from '../src/app/stats.ts';

describe('usage stats gate', () => {
  it('counts only on the hosted domain, with a code, without Do Not Track', () => {
    expect(statsEnabled('usersimple.com', null, 'benchdog')).toBe(true);
    expect(statsEnabled('localhost', null, 'benchdog')).toBe(false);
    expect(statsEnabled('someone.github.io', null, 'benchdog')).toBe(false);
    expect(statsEnabled('usersimple.com', '1', 'benchdog')).toBe(false);
    expect(statsEnabled('usersimple.com', null, '')).toBe(false);
  });
});
