// Commit a built site to a GitHub repo in ONE commit using the Git Data API.
// v0 auth: a fine-grained personal access token the user pastes (Contents: read & write
// on that one repo; Pages: read & write if you want the app to switch Pages on).
import { fromBase64, toBase64, toBytes } from './bytes.ts';
import { MANIFEST_PATH } from './render.ts';
import type { OutFile } from './types.ts';

export interface PublishOptions {
  token: string;
  owner: string;
  repo: string;
  /** Defaults to the repo's default branch (or "main" for an empty repo). */
  branch?: string;
  files: OutFile[];
  message?: string;
  /** Try to switch on GitHub Pages (branch root) if it is off. */
  enablePages?: boolean;
  fetchImpl?: typeof fetch;
  onProgress?: (msg: string) => void;
}

export interface PublishResult {
  commitSha: string;
  commitUrl: string;
  pagesUrl: string;
  branch: string;
  removed: string[];
  warnings: string[];
}

export class PublishError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

export function pagesUrlFor(owner: string, repo: string): string {
  const o = owner.toLowerCase();
  return repo.toLowerCase() === `${o}.github.io` ? `https://${o}.github.io/` : `https://${o}.github.io/${repo}/`;
}

const API = 'https://api.github.com';

export async function publishToGitHub(o: PublishOptions): Promise<PublishResult> {
  const f = o.fetchImpl ?? fetch;
  const say = o.onProgress ?? (() => {});
  const warnings: string[] = [];
  const repoPath = `/repos/${encodeURIComponent(o.owner)}/${encodeURIComponent(o.repo)}`;

  async function gh(method: string, path: string, body?: unknown, okMissing = false): Promise<any> {
    const res = await f(API + path, {
      method,
      headers: {
        Authorization: `Bearer ${o.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (okMissing && (res.status === 404 || res.status === 409)) return null;
    if (!res.ok) {
      let detail = '';
      try { detail = ((await res.json()) as { message?: string }).message ?? ''; } catch { /* ignore */ }
      throw new PublishError(friendly(res.status, detail, method, path), res.status);
    }
    return res.status === 204 ? null : res.json();
  }

  function friendly(status: number, detail: string, method: string, path: string): string {
    if (status === 401) return 'GitHub did not accept the token. Check that you copied all of it and that it has not expired.';
    if (status === 403) return `The token is not allowed to do this (${detail || 'forbidden'}). Give it "Contents: Read and write" on ${o.owner}/${o.repo}.`;
    if (status === 404 && path === repoPath) return `Could not find ${o.owner}/${o.repo}. Create the repository first, and make sure the token has access to it.`;
    return `GitHub error ${status} on ${method} ${path}${detail ? `: ${detail}` : ''}.`;
  }

  if (!o.token.trim()) throw new PublishError('Paste a GitHub token first.');
  say('Checking the repository…');
  const repoInfo = await gh('GET', repoPath);
  const branch = o.branch || repoInfo.default_branch || 'main';

  let ref = await gh('GET', `${repoPath}/git/ref/heads/${encodeURIComponent(branch)}`, undefined, true);
  if (!ref) {
    // Empty repository (or new branch): the Git Data API needs at least one commit to exist.
    say('The repository is empty; creating a first commit…');
    await gh('PUT', `${repoPath}/contents/.nojekyll`, { message: 'Initialize site', content: '', branch });
    ref = await gh('GET', `${repoPath}/git/ref/heads/${encodeURIComponent(branch)}`);
  }
  const parentSha: string = ref.object.sha;
  const parent = await gh('GET', `${repoPath}/git/commits/${parentSha}`);

  // Files this app wrote last time, so pages the user deleted get removed. We only ever
  // delete paths listed in our own manifest, never anything else in the repo.
  let previous: string[] = [];
  const prevManifest = await gh('GET', `${repoPath}/contents/${MANIFEST_PATH}?ref=${encodeURIComponent(branch)}`, undefined, true);
  if (prevManifest?.content) {
    try {
      const m = JSON.parse(new TextDecoder().decode(fromBase64(prevManifest.content)));
      if (Array.isArray(m.files)) previous = m.files.filter((x: unknown) => typeof x === 'string');
    } catch {
      warnings.push('Could not read the previous portfolio-coach.json, so no old files were removed.');
    }
  }
  const newPaths = new Set(o.files.map((x) => x.path));
  const removed = previous.filter((p) => !newPaths.has(p)).sort();

  const tree: { path: string; mode: string; type: string; sha: string | null }[] = [];
  let n = 0;
  for (const file of o.files) {
    say(`Uploading ${++n} of ${o.files.length}: ${file.path}`);
    const blob = await gh('POST', `${repoPath}/git/blobs`, { content: toBase64(toBytes(file.content)), encoding: 'base64' });
    tree.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  for (const p of removed) tree.push({ path: p, mode: '100644', type: 'blob', sha: null });

  say('Creating the commit…');
  const newTree = await gh('POST', `${repoPath}/git/trees`, { base_tree: parent.tree.sha, tree });
  const commit = await gh('POST', `${repoPath}/git/commits`, {
    message: o.message || 'Update portfolio (Portfolio Coach)',
    tree: newTree.sha,
    parents: [parentSha],
  });
  await gh('PATCH', `${repoPath}/git/refs/heads/${encodeURIComponent(branch)}`, { sha: commit.sha });

  if (o.enablePages) {
    say('Checking GitHub Pages…');
    try {
      const pages = await gh('GET', `${repoPath}/pages`, undefined, true);
      if (!pages) await gh('POST', `${repoPath}/pages`, { source: { branch, path: '/' } });
    } catch (e) {
      warnings.push(`Your files are committed, but GitHub Pages could not be switched on automatically (${(e as Error).message}). Turn it on in the repo's Settings → Pages: "Deploy from a branch", ${branch}, / (root).`);
    }
  }

  return {
    commitSha: commit.sha,
    commitUrl: `https://github.com/${o.owner}/${o.repo}/commit/${commit.sha}`,
    pagesUrl: pagesUrlFor(o.owner, o.repo),
    branch,
    removed,
    warnings,
  };
}
