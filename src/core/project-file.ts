// The editable project as one file, for backup or moving to another
// browser. A zip holding manifest.json, project.json, and the stored
// files under images/ — photos, download bytes, and video covers alike,
// keyed by block id, so the format needs no new version for them.
// Credentials never travel: no Gemini key, no GitHub token, no Ollama
// choice. The publish target (owner, repo, branch) is not a credential,
// so it rides along.
import { migrateProject } from './migrate.ts';
import type { ImageFile, OutFile, SiteProject } from './types.ts';
import { makeZip, readZip } from './zip.ts';

export const PROJECT_FILE_FORMAT = 1;

export interface PublishTargetLite {
  owner: string;
  repo: string;
  branch: string;
  enablePages: boolean;
}

export interface ImportedProject {
  project: SiteProject;
  images: Record<string, ImageFile>;
  publishTarget: PublishTargetLite;
}

const BAD = 'That file is not a Benchdog Works project file. Nothing was changed.';
const seg = (s: string) => encodeURIComponent(s);
const unseg = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
const safeExt = (ext: string) => (/^[a-z0-9]{1,8}$/i.test(ext) ? ext.toLowerCase() : 'bin');

export function makeProjectFile(
  project: SiteProject,
  images: Record<string, ImageFile>,
  publishTarget: PublishTargetLite,
  exportedAt = new Date().toISOString(),
): Uint8Array {
  const pageIds = new Set(project.pages.map((p) => p.id));
  const files: OutFile[] = [
    {
      path: 'manifest.json',
      content: JSON.stringify({ app: 'benchdog-works', kind: 'project', formatVersion: PROJECT_FILE_FORMAT, exportedAt }, null, 2),
    },
    {
      path: 'project.json',
      content: JSON.stringify({ project, publishTarget }, null, 2),
    },
  ];
  for (const [key, f] of Object.entries(images)) {
    const slash = key.indexOf('/');
    if (slash < 0) continue;
    const draftId = key.slice(0, slash);
    const imageId = key.slice(slash + 1);
    if (!pageIds.has(draftId) || !imageId) continue;
    files.push({ path: `images/${seg(draftId)}/${seg(imageId)}.${safeExt(f.ext)}`, content: f.data });
  }
  return makeZip(files);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function parseProjectFile(data: Uint8Array): ImportedProject {
  let files: OutFile[];
  try {
    files = readZip(data);
  } catch {
    throw new Error(BAD);
  }
  const byPath = new Map(files.map((f) => [f.path, f.content as Uint8Array]));
  const dec = new TextDecoder();
  const json = (path: string): unknown => {
    const raw = byPath.get(path);
    if (!raw) throw new Error(BAD);
    try { return JSON.parse(dec.decode(raw)); } catch { throw new Error(BAD); }
  };
  const manifest = json('manifest.json');
  if (!isRecord(manifest) || manifest.app !== 'benchdog-works' || manifest.kind !== 'project'
    || typeof manifest.formatVersion !== 'number') throw new Error(BAD);
  if (manifest.formatVersion > PROJECT_FILE_FORMAT)
    throw new Error('This project file was made by a newer version. Nothing was changed.');
  const body = json('project.json');
  if (!isRecord(body) || !isRecord(body.project)) throw new Error(BAD);
  const raw = body.project as unknown as SiteProject;
  if (!isRecord(raw.settings) || !Array.isArray(raw.pages) || raw.pages.length === 0) throw new Error(BAD);
  for (const p of raw.pages) {
    if (!isRecord(p) || typeof p.id !== 'string' || typeof p.pageType !== 'string' || !isRecord(p.answers))
      throw new Error(BAD);
    if (p.content !== undefined && (!isRecord(p.content) || !Array.isArray(p.content.sections) || !Array.isArray(p.content.images)))
      throw new Error(BAD);
  }
  let project: SiteProject;
  try {
    project = migrateProject(raw);
  } catch {
    throw new Error(BAD);
  }
  const t = isRecord(body.publishTarget) ? body.publishTarget : {};
  const publishTarget: PublishTargetLite = {
    owner: typeof t.owner === 'string' ? t.owner : '',
    repo: typeof t.repo === 'string' ? t.repo : '',
    branch: typeof t.branch === 'string' ? t.branch : '',
    enablePages: t.enablePages !== false,
  };
  const pageIds = new Set(project.pages.map((p) => p.id));
  const images: Record<string, ImageFile> = {};
  for (const f of files) {
    const m = /^images\/([^/]+)\/([^/]+)\.([a-z0-9]{1,8})$/i.exec(f.path);
    if (!m) continue;
    const draftId = unseg(m[1]);
    if (!pageIds.has(draftId)) continue;
    images[`${draftId}/${unseg(m[2])}`] = { ext: m[3].toLowerCase(), data: f.content as Uint8Array };
  }
  return { project, images, publishTarget };
}

// ---- encrypted editable export ----
// "Export as editable" wraps the project zip in AES-GCM encryption so it
// can ride inside the finished site or a public repo. The password is the
// only key; there is no reset. Header is one JSON line, then ciphertext.
export const EDITABLE_FILE_NAME = 'editable-project.pce';
const ENC_MAGIC = 'benchdog-works-encrypted-project';
const PBKDF2_ITERATIONS = 310_000;

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptProjectFile(data: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, data as BufferSource));
  const header = new TextEncoder().encode(JSON.stringify({
    magic: ENC_MAGIC, formatVersion: 1, iterations: PBKDF2_ITERATIONS, salt: b64(salt), iv: b64(iv),
  }) + '\n');
  const out = new Uint8Array(header.length + cipher.length);
  out.set(header); out.set(cipher, header.length);
  return out;
}

export function isEncryptedProjectFile(data: Uint8Array): boolean {
  const head = new TextDecoder().decode(data.slice(0, 200));
  return head.includes(ENC_MAGIC);
}

export async function decryptProjectFile(data: Uint8Array, password: string): Promise<Uint8Array> {
  const nl = data.indexOf(10);
  if (nl < 0) throw new Error(BAD);
  let header: Record<string, unknown>;
  try { header = JSON.parse(new TextDecoder().decode(data.slice(0, nl))); } catch { throw new Error(BAD); }
  if (header.magic !== ENC_MAGIC || typeof header.salt !== 'string' || typeof header.iv !== 'string')
    throw new Error(BAD);
  if (typeof header.formatVersion === 'number' && header.formatVersion > 1)
    throw new Error('This project file was made by a newer version. Nothing was changed.');
  try {
    const key = await deriveKey(password, unb64(header.salt));
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64(header.iv) as BufferSource }, key, data.slice(nl + 1) as BufferSource);
    return new Uint8Array(plain);
  } catch {
    throw new Error('That password did not open this file. Nothing was changed.');
  }
}

/** Site files plus the encrypted editable copy, only when chosen. The plain
 *  project file is never bundled or published. */
export function withEditableFile(files: OutFile[], encrypted: Uint8Array | null): OutFile[] {
  if (!encrypted) return files;
  return [...files.filter((f) => f.path !== EDITABLE_FILE_NAME),
    { path: EDITABLE_FILE_NAME, content: encrypted }];
}
