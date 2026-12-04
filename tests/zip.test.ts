import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, makeZip } from '../src/core/zip.ts';
import { utf8 } from '../src/core/bytes.ts';

describe('zip', () => {
  it('computes CRC-32', () => {
    expect(crc32(utf8('123456789'))).toBe(0xcbf43926);
  });

  it('writes a zip that unzip can read back', () => {
    const files = [
      { path: 'index.html', content: '<h1>Hi</h1>' },
      { path: 'images/a/b.bin', content: new Uint8Array([0, 255, 7]) },
    ];
    const dir = mkdtempSync(join(tmpdir(), 'pcz-'));
    const zipPath = join(dir, 'site.zip');
    writeFileSync(zipPath, makeZip(files, 'site'));
    const list = execFileSync('unzip', ['-Z1', zipPath]).toString().trim().split('\n');
    expect(list).toEqual(['site/index.html', 'site/images/a/b.bin']);
    execFileSync('unzip', ['-q', '-t', zipPath]);
    execFileSync('unzip', ['-q', zipPath, '-d', dir]);
    expect(readFileSync(join(dir, 'site/index.html'), 'utf8')).toBe('<h1>Hi</h1>');
    expect([...readFileSync(join(dir, 'site/images/a/b.bin'))]).toEqual([0, 255, 7]);
  });
});
