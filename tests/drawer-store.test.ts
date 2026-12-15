import { afterEach, describe, expect, it } from 'vitest';
import { drawerStore } from '../src/app/store.ts';

const mem = new Map<string, string>();
const fake = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };

describe('drawerStore', () => {
  afterEach(() => { mem.clear(); delete (globalThis as { localStorage?: unknown }).localStorage; });
  it('is open when nothing is saved (first visit, or an old save)', () => {
    (globalThis as { localStorage?: unknown }).localStorage = fake;
    expect(drawerStore.get()).toBe(true);
  });
  it('remembers closed and open', () => {
    (globalThis as { localStorage?: unknown }).localStorage = fake;
    drawerStore.set(false);
    expect(drawerStore.get()).toBe(false);
    drawerStore.set(true);
    expect(drawerStore.get()).toBe(true);
  });
  it('falls back to open when storage is blocked', () => {
    expect(drawerStore.get()).toBe(true);
    expect(() => drawerStore.set(false)).not.toThrow();
  });
});
