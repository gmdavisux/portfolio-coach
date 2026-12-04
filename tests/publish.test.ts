import { describe, expect, it } from 'vitest';
import { publishToGitHub, pagesUrlFor, PublishError } from '../src/core/publish.ts';
import { fromBase64, toBase64, utf8 } from '../src/core/bytes.ts';

interface Call { method: string; path: string; body?: any; auth?: string }

/** Minimal in-memory fake of the GitHub endpoints the publisher uses. No network. */
function fakeGitHub(opts: { empty?: boolean; manifest?: string[]; pages?: boolean; status?: Record<string, number> } = {}) {
  const calls: Call[] = [];
  let hasCommit = !opts.empty;
  let blobN = 0;
  const json = (status: number, body: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    const path = url.replace('https://api.github.com', '');
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ method, path, body, auth: (init.headers as Record<string, string>).Authorization });
    const forced = opts.status?.[`${method} ${path.split('?')[0]}`];
    if (forced) return json(forced, { message: 'forced' });
    const r = '/repos/jane/jane.github.io';
    if (method === 'GET' && path === r) return json(200, { default_branch: 'main' });
    if (method === 'GET' && path === `${r}/git/ref/heads/main`)
      return hasCommit ? json(200, { object: { sha: 'parent1' } }) : json(409, { message: 'Git Repository is empty.' });
    if (method === 'PUT' && path === `${r}/contents/.nojekyll`) { hasCommit = true; return json(201, {}); }
    if (method === 'GET' && path === `${r}/git/commits/parent1`) return json(200, { tree: { sha: 'tree0' } });
    if (method === 'GET' && path.startsWith(`${r}/contents/portfolio-coach.json`))
      return opts.manifest ? json(200, { content: toBase64(utf8(JSON.stringify({ files: opts.manifest }))) }) : json(404, {});
    if (method === 'POST' && path === `${r}/git/blobs`) return json(201, { sha: `blob${++blobN}` });
    if (method === 'POST' && path === `${r}/git/trees`) return json(201, { sha: 'tree1' });
    if (method === 'POST' && path === `${r}/git/commits`) return json(201, { sha: 'commit1' });
    if (method === 'PATCH' && path === `${r}/git/refs/heads/main`) return json(200, {});
    if (method === 'GET' && path === `${r}/pages`) return opts.pages ? json(200, {}) : json(404, {});
    if (method === 'POST' && path === `${r}/pages`) return json(201, {});
    return json(404, { message: `unhandled ${method} ${path}` });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

const files = [
  { path: 'index.html', content: '<h1>Hi</h1>' },
  { path: 'images/x/hero.jpg', content: new Uint8Array([1, 2, 3]) },
  { path: 'portfolio-coach.json', content: '{"files":["index.html","images/x/hero.jpg","portfolio-coach.json"]}' },
];
const base = { token: 'github_pat_test', owner: 'jane', repo: 'jane.github.io', files };

describe('publishToGitHub', () => {
  it('commits every file in one commit and moves the branch', async () => {
    const gh = fakeGitHub();
    const r = await publishToGitHub({ ...base, fetchImpl: gh.fetchImpl });
    expect(r.commitSha).toBe('commit1');
    expect(r.pagesUrl).toBe('https://jane.github.io/');
    expect(gh.calls.every((c) => c.auth === 'Bearer github_pat_test')).toBe(true);
    const blobs = gh.calls.filter((c) => c.path.endsWith('/git/blobs'));
    expect(blobs).toHaveLength(3);
    expect([...fromBase64(blobs[1].body.content)]).toEqual([1, 2, 3]);
    const tree = gh.calls.find((c) => c.path.endsWith('/git/trees'))!.body;
    expect(tree.base_tree).toBe('tree0');
    expect(tree.tree.map((t: any) => t.path)).toEqual(files.map((f) => f.path));
    const commit = gh.calls.find((c) => c.method === 'POST' && c.path.endsWith('/git/commits'))!.body;
    expect(commit.parents).toEqual(['parent1']);
    expect(gh.calls.at(-1)).toMatchObject({ method: 'PATCH', body: { sha: 'commit1' } });
  });

  it('removes only files this app wrote before and no longer writes', async () => {
    const gh = fakeGitHub({ manifest: ['index.html', 'work/old/index.html', 'portfolio-coach.json'] });
    const r = await publishToGitHub({ ...base, fetchImpl: gh.fetchImpl });
    expect(r.removed).toEqual(['work/old/index.html']);
    const tree = gh.calls.find((c) => c.path.endsWith('/git/trees'))!.body.tree;
    expect(tree.find((t: any) => t.path === 'work/old/index.html').sha).toBeNull();
  });

  it('initialises an empty repository first', async () => {
    const gh = fakeGitHub({ empty: true });
    await publishToGitHub({ ...base, fetchImpl: gh.fetchImpl });
    expect(gh.calls.some((c) => c.method === 'PUT' && c.path.endsWith('/contents/.nojekyll'))).toBe(true);
  });

  it('switches Pages on when asked and it is off', async () => {
    const gh = fakeGitHub();
    await publishToGitHub({ ...base, enablePages: true, fetchImpl: gh.fetchImpl });
    expect(gh.calls.find((c) => c.method === 'POST' && c.path.endsWith('/pages'))!.body).toEqual({ source: { branch: 'main', path: '/' } });
  });

  it('turns a Pages failure into a warning, not a failed publish', async () => {
    const gh = fakeGitHub({ status: { 'POST /repos/jane/jane.github.io/pages': 403 } });
    const r = await publishToGitHub({ ...base, enablePages: true, fetchImpl: gh.fetchImpl });
    expect(r.commitSha).toBe('commit1');
    expect(r.warnings[0]).toMatch(/Settings → Pages/);
  });

  it('gives friendly errors for a bad token and a missing repo', async () => {
    const bad = fakeGitHub({ status: { 'GET /repos/jane/jane.github.io': 401 } });
    await expect(publishToGitHub({ ...base, fetchImpl: bad.fetchImpl })).rejects.toThrow(/did not accept the token/);
    const missing = fakeGitHub({ status: { 'GET /repos/jane/jane.github.io': 404 } });
    await expect(publishToGitHub({ ...base, fetchImpl: missing.fetchImpl })).rejects.toThrow(/Could not find jane\/jane.github.io/);
    await expect(publishToGitHub({ ...base, token: ' ', fetchImpl: missing.fetchImpl })).rejects.toBeInstanceOf(PublishError);
  });

  it('computes the Pages URL for user and project repos', () => {
    expect(pagesUrlFor('Jane', 'jane.github.io')).toBe('https://jane.github.io/');
    expect(pagesUrlFor('jane', 'portfolio')).toBe('https://jane.github.io/portfolio/');
  });
});
