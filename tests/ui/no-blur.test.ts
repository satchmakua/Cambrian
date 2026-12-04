import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The game's panels sit over a live canvas: the breeder's stage, the valley, a planet, the menu's
 * creature. A backdrop blur makes the browser read back and blur what is under a panel on every frame,
 * which a laptop's own graphics pay for in frames, so no style in the game asks for one.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');

function styled(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(css|tsx)$/.test(e.name))
    .map((e) => join(e.parentPath ?? dir, e.name));
}

describe('panels over a live canvas', () => {
  it('blur nothing behind them', () => {
    const offenders = styled(SRC).filter((file) => {
      // (a comment naming the rule is no use of it)
      const code = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/[^\n]*/g, '');
      return /backdrop-filter\s*:|backdropFilter\s*:/.test(code);
    });
    expect(offenders).toEqual([]);
  });
});
