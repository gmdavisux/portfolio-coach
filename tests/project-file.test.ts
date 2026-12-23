import { describe, expect, it } from 'vitest';
import { decryptProjectFile, encryptProjectFile, isEncryptedProjectFile, makeProjectFile, parseProjectFile, withEditableFile, EDITABLE_FILE_NAME } from '../src/core/project-file.ts';
import { makeZip, readZip } from '../src/core/zip.ts';
import { utf8 } from '../src/core/bytes.ts';
import type { SiteProject } from '../src/core/types.ts';

const project = (): SiteProject => ({
  version: 1,
  settings: { siteUrl: 'https://jane.github.io', workType: 'UX design', presentAs: 'either', draftMode: 'api', showCredit: false },
  style: {
    primary: '#0a58ca', background: '#ffffff', text: '#212529', header: '#212529',
    headingFont: 'custom:Atkinson Hyperlegible', bodyFont: 'inter',
    customFonts: [{ name: 'Atkinson Hyperlegible', bold: true }], radius: 'soft',
  } as SiteProject['style'],
  pages: [
    { id: 'home-1', pageType: 'home', answers: { name: 'Jane' } },
    {
      id: 'case-1', pageType: 'caseStudy',
      answers: { projectName: 'Loop', steering: 'Plain words.' },
      manualEdits: true, editedFields: ['title'],
      removed: [{ kind: 'section', id: 'sec-gone' } as never],
      card: { fit: 'contain', position: 'top' },
      content: {
        schemaVersion: 1, pageType: 'caseStudy', slug: 'loop', title: 'Loop',
        metaDescription: 'A loop.', navLabel: 'Loop', includeInNav: true,
        sections: [{ id: 'sec-a', heading: null, body: 'Intro.' }],
        images: [{ id: 'hero', purpose: 'hero', alt: 'The loop', suggestedShot: 'Bench photo' }],
        facts: [], openQuestions: [], assumptions: [],
      } as never,
    },
  ],
});

const target = { owner: 'jane', repo: 'jane.github.io', branch: 'main', enablePages: true };

describe('project file', () => {
  it('round-trips project, images, and publish target', () => {
    const images = {
      'case-1/hero': { ext: 'jpg', data: new Uint8Array([1, 2, 3, 255]) },
      'case-1/card': { ext: 'png', data: new Uint8Array([9, 8]) },
      'stale-page/hero': { ext: 'jpg', data: new Uint8Array([0]) },
    };
    const bytes = makeProjectFile(project(), images, target, '2026-12-22T00:00:00.000Z');
    const paths = readZip(bytes).map((f) => f.path);
    expect(paths).toContain('manifest.json');
    expect(paths).toContain('project.json');
    expect(paths).toContain('images/case-1/hero.jpg');
    expect(paths).not.toContain('images/stale-page/hero.jpg');
    const back = parseProjectFile(bytes);
    expect(back.project.settings.presentAs).toBe('either');
    expect(back.project.settings.draftMode).toBe('api');
    expect(back.project.settings.showCredit).toBe(false);
    expect(back.project.style?.customFonts).toEqual([{ name: 'Atkinson Hyperlegible', bold: true }]);
    const cs = back.project.pages[1];
    expect(cs.editedFields).toEqual(['title']);
    expect(cs.removed).toHaveLength(1);
    expect(cs.card).toEqual({ fit: 'contain', position: 'top' });
    expect([...back.images['case-1/hero'].data]).toEqual([1, 2, 3, 255]);
    expect(back.images['case-1/hero'].ext).toBe('jpg');
    expect(back.images['case-1/card'].ext).toBe('png');
    expect(back.publishTarget).toEqual(target);
    // No credential-shaped fields anywhere in the file.
    const text = new TextDecoder().decode(bytes);
    expect(text).not.toMatch(/gemini|token|ollama/i);
  });

  it('imports when an image file is missing from the zip', () => {
    const bytes = makeProjectFile(project(), {}, target);
    const back = parseProjectFile(bytes);
    expect(back.images).toEqual({});
    expect(back.project.pages).toHaveLength(2);
  });

  it('refuses a newer format version', () => {
    const bytes = makeZip([
      { path: 'manifest.json', content: JSON.stringify({ app: 'benchdog-works', kind: 'project', formatVersion: 99 }) },
      { path: 'project.json', content: '{}' },
    ]);
    expect(() => parseProjectFile(bytes)).toThrow('made by a newer version');
  });

  it('refuses junk and wrong zips with a plain error', () => {
    expect(() => parseProjectFile(utf8('not a zip'))).toThrow('not a Benchdog Works project file');
    const siteZip = makeZip([{ path: 'site/index.html', content: '<h1>Hi</h1>' }]);
    expect(() => parseProjectFile(siteZip)).toThrow('not a Benchdog Works project file');
    const broken = makeZip([
      { path: 'manifest.json', content: JSON.stringify({ app: 'benchdog-works', kind: 'project', formatVersion: 1 }) },
      { path: 'project.json', content: '{"project":{"settings":{},"pages":[]}}' },
    ]);
    expect(() => parseProjectFile(broken)).toThrow('not a Benchdog Works project file');
  });
});

describe('encrypted editable export', () => {
  it('encrypts, decrypts, and round-trips through parse', async () => {
    const plain = makeProjectFile(project(), {}, target);
    const enc = await encryptProjectFile(plain, 'a long passphrase here');
    expect(isEncryptedProjectFile(enc)).toBe(true);
    expect(isEncryptedProjectFile(plain)).toBe(false);
    expect(new TextDecoder().decode(enc)).not.toContain('Jane');
    const back = parseProjectFile(await decryptProjectFile(enc, 'a long passphrase here'));
    expect(back.project.pages[0].answers.name).toBe('Jane');
  });
  it('wrong password and tampering fail plainly', async () => {
    const enc = await encryptProjectFile(makeProjectFile(project(), {}, target), 'right passphrase');
    await expect(decryptProjectFile(enc, 'wrong passphrase')).rejects.toThrow(/did not open/);
    const tampered = enc.slice(); tampered[tampered.length - 1] ^= 1;
    await expect(decryptProjectFile(tampered, 'right passphrase')).rejects.toThrow(/did not open/);
  });
  it('site files include the editable copy only when chosen', async () => {
    const files = [{ path: 'index.html', content: '<h1>x</h1>' }];
    expect(withEditableFile(files, null).map((f) => f.path)).toEqual(['index.html']);
    const enc = await encryptProjectFile(makeProjectFile(project(), {}, target), 'pw');
    const paths = readZip(makeZip(withEditableFile(files, enc), 'site')).map((f) => f.path);
    expect(paths).toContain(`site/${EDITABLE_FILE_NAME}`);
    expect(paths.join()).not.toContain('project.json');
  });
});
