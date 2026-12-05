import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../../vite.config';

/**
 * The game is served from under a path (GitHub Pages puts it at /Cambrian/), and one build should run
 * wherever else its folder is put. So the build asks for its own files relative to the page, and nothing in
 * the source asks for a file at the site's root: under a path, the root is somebody else's site, and the
 * page would come up blank with nothing in the tests to say so.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(css|ts|tsx)$/.test(e.name))
    .map((e) => join(e.parentPath ?? dir, e.name));
}

/** A file asked for from the site's root: in a style, a fetch, a worker, an address, or a tag. */
const FROM_ROOT = [
  /url\(\s*['"]?\/(?!\/)/,
  /\b(?:fetch|import|new\s+URL|new\s+(?:Shared)?Worker|new\s+Audio)\(\s*['"`]\/(?!\/)/,
  /\b(?:src|href|poster)=\s*\{?\s*['"`]\/(?!\/)/,
];

describe('a build served from under a path', () => {
  it('asks for its own files relative to the page', () => {
    expect(config.base).toBe('./');
  });

  it('has no source that asks for a file at the root of the site', () => {
    const offenders = sources(SRC).filter((file) => {
      // (a comment showing such an address asks for nothing)
      const code = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
      return FROM_ROOT.some((re) => re.test(code));
    });
    expect(offenders.map((f) => relative(SRC, f))).toEqual([]);
  });

  it('would catch one that did', () => {
    const asks = (code: string): boolean => FROM_ROOT.some((re) => re.test(code));
    for (const code of ["fetch('/data/names.json')", 'background: url(/img/paper.png);', '<img src="/logo.png" />', "new Worker('/assets/worker.js')", "new URL('/fonts/a.woff2', import.meta.url)", '<a href={`/play`}>'])
      expect(asks(code), code).toBe(true);
    for (const code of ["fetch('./data/names.json')", 'background: url(./paper.png);', "new Worker(new URL('./simWorker.ts', import.meta.url), { type: 'module' })", '<a href={location.pathname}>', "fetch('//example.org/x')", 'url("data:image/png;base64,AAAA")', "import('./lab/planet/PlanetLab')", '<a href="https://example.org/">'])
      expect(asks(code), code).toBe(false);
  });
});
