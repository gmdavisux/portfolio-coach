// Browser persistence: the project (answers + validated content) in localStorage,
// image files in IndexedDB (they are too big for localStorage).
import type { ImageFile, SiteProject } from '../core/types.ts';

const PROJECT_KEY = 'portfolio-coach.project.v1';
const TOKEN_KEY = 'portfolio-coach.github-token';
const PUBLISH_KEY = 'portfolio-coach.publish-target';
const GEMINI_KEY = 'portfolio-coach.gemini-key';
const OLLAMA_KEY = 'portfolio-coach.ollama';

export function loadProject(): SiteProject | null {
  try {
    const raw = localStorage.getItem(PROJECT_KEY);
    return raw ? (JSON.parse(raw) as SiteProject) : null;
  } catch {
    return null;
  }
}
export function saveProject(p: SiteProject): void {
  localStorage.setItem(PROJECT_KEY, JSON.stringify(p));
}
export function clearProject(): void {
  localStorage.removeItem(PROJECT_KEY);
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY) ?? '',
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** The Gemini API key, browser only, same pattern as the GitHub token. */
export const geminiKeyStore = {
  get: () => localStorage.getItem(GEMINI_KEY) ?? '',
  set: (k: string) => localStorage.setItem(GEMINI_KEY, k),
  clear: () => localStorage.removeItem(GEMINI_KEY),
};

export interface OllamaChoice { address: string; model: string }
/** The local Ollama address and model the person picked, browser only. */
export const ollamaStore = {
  get: (): OllamaChoice => {
    try {
      const v = JSON.parse(localStorage.getItem(OLLAMA_KEY) ?? '{}') as Partial<OllamaChoice>;
      return { address: v.address ?? '', model: v.model ?? '' };
    } catch {
      return { address: '', model: '' };
    }
  },
  set: (v: OllamaChoice) => localStorage.setItem(OLLAMA_KEY, JSON.stringify(v)),
  clear: () => localStorage.removeItem(OLLAMA_KEY),
};

export interface PublishTarget { owner: string; repo: string; branch: string; enablePages: boolean }
export const publishTargetStore = {
  get: (): PublishTarget => {
    try {
      return { owner: '', repo: '', branch: '', enablePages: true, ...JSON.parse(localStorage.getItem(PUBLISH_KEY) ?? '{}') };
    } catch {
      return { owner: '', repo: '', branch: '', enablePages: true };
    }
  },
  set: (t: PublishTarget) => localStorage.setItem(PUBLISH_KEY, JSON.stringify(t)),
};

// ---- images (IndexedDB) ----
const DB = 'portfolio-coach';
const STORE = 'images';
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
/** Key: "<draftId>/<imageId>". */
export const imageDb = {
  put: (key: string, f: ImageFile) => tx('readwrite', (s) => s.put(f, key)),
  del: (key: string) => tx('readwrite', (s) => s.delete(key)),
  clear: () => tx('readwrite', (s) => s.clear()),
  async all(): Promise<Record<string, ImageFile>> {
    const keys = (await tx('readonly', (s) => s.getAllKeys())) as string[];
    const vals = (await tx('readonly', (s) => s.getAll())) as ImageFile[];
    return Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
  },
};

const DRAWER_KEY = 'portfolio-coach.drawer-open';
/** Whether the "Pages & controls" drawer is open. Open the first time, then as the person left it. */
export const drawerStore = {
  get: (): boolean => {
    try { return localStorage.getItem(DRAWER_KEY) !== 'false'; } catch { return true; }
  },
  set: (open: boolean) => { try { localStorage.setItem(DRAWER_KEY, String(open)); } catch { /* private mode */ } },
};
