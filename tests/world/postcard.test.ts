/**
 * A postcard from a world (world/postcard.ts) and the words on its card (world/speciesWords.ts): the cut of
 * the view that fills it, the lines its words break into, what a species' card says of it, and what is drawn
 * where. The drawing is checked on a canvas that only writes down what it is asked for.
 */
import { describe, expect, it } from 'vitest';
import { populateCast } from '../../src/sim/cast';
import { speciesProfile, type SpeciesProfile } from '../../src/sim/evolution';
import { DAY_LENGTH, createWorld } from '../../src/sim/world';
import { POSTCARD_H, POSTCARD_W, coverRect, drawPostcard, wrapLines, type Picture, type PostcardParts } from '../../src/world/postcard';
import { cardWords, lifeWords } from '../../src/world/speciesWords';

/** a picture of a size, with nothing in it */
const picture = (width: number, height: number): Picture => ({ width, height }) as unknown as Picture;

/** what a canvas was asked to write, and where */
interface Written {
  text: string;
  x: number;
  y: number;
  font: string;
  fill: string;
  align: string;
}
/** where a canvas was asked to put a picture, and the part of it taken */
interface Placed {
  pic: Picture;
  from: [number, number, number, number];
  to: [number, number, number, number];
}

/** how wide a canvas of this kind says some words are: half their size a character */
const widthOf = (s: string, font: string): number => s.length * Number(/(\d+)px/.exec(font)?.[1] ?? 10) * 0.5;

/**
 * a canvas that draws nothing and writes down the words and pictures it is given
 *
 * @returns The canvas, and what it was asked for.
 */
function paper(): { ctx: CanvasRenderingContext2D; written: Written[]; placed: Placed[] } {
  const written: Written[] = [];
  const placed: Placed[] = [];
  const state: Record<string | symbol, unknown> = { font: '10px sans-serif', fillStyle: '#000', textAlign: 'left' };
  const paint = { addColorStop: (): void => undefined };
  const ctx = new Proxy(state, {
    get(t, key) {
      if (key === 'measureText') return (s: string) => ({ width: widthOf(s, String(t.font)) });
      if (key === 'fillText') return (text: string, x: number, y: number) => void written.push({ text, x, y, font: String(t.font), fill: String(t.fillStyle), align: String(t.textAlign) });
      if (key === 'drawImage') return (pic: Picture, ...r: number[]) => void placed.push({ pic, from: [r[0], r[1], r[2], r[3]], to: [r[4], r[5], r[6], r[7]] });
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => paint;
      return key in t ? t[key] : (): void => undefined;
    },
    set(t, key, v) {
      t[key] = v;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, written, placed };
}

/** a living species of a small valley, as its card sees it */
function someSpecies(): SpeciesProfile {
  const w = createWorld(1);
  populateCast(w, 'standard');
  const p = speciesProfile(w, w.species[0].id);
  if (!p) throw new Error('the valley has no species');
  return p;
}

describe('the part of a view that fills a postcard', () => {
  it('a wider view loses its sides evenly, a taller one its top and foot', () => {
    expect(coverRect(1440, 900, 1800, 1200)).toEqual({ x: 45, y: 0, w: 1350, h: 900 });
    expect(coverRect(900, 1200, 1800, 1200)).toEqual({ x: 0, y: 300, w: 900, h: 600 });
  });

  it('a view of the same shape is taken whole, whatever its size', () => {
    expect(coverRect(3600, 2400, 1800, 1200)).toEqual({ x: 0, y: 0, w: 3600, h: 2400 });
    expect(coverRect(300, 200, 1800, 1200)).toEqual({ x: 0, y: 0, w: 300, h: 200 });
  });

  it('the part taken always has the frame’s shape and lies inside the view', () => {
    for (const [sw, sh] of [[1920, 1080], [1280, 1024], [2560, 1080], [640, 1136], [1, 1], [5000, 3]]) {
      const c = coverRect(sw, sh, POSTCARD_W, POSTCARD_H);
      expect(c.w / c.h).toBeCloseTo(POSTCARD_W / POSTCARD_H, 9);
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(sw + 1e-9);
      expect(c.y + c.h).toBeLessThanOrEqual(sh + 1e-9);
    }
  });

  it('a view or a frame with no area gives the view as it is, and never a negative size', () => {
    expect(coverRect(0, 0, 1800, 1200)).toEqual({ x: 0, y: 0, w: 0, h: 0 });
    expect(coverRect(800, 600, 0, 1200)).toEqual({ x: 0, y: 0, w: 800, h: 600 });
    expect(coverRect(-4, 600, 1800, 1200)).toEqual({ x: 0, y: 0, w: 0, h: 600 });
    expect(coverRect(NaN, 600, 1800, 1200).x).toBe(0);
  });
});

describe('words broken into lines', () => {
  const measure = (s: string): number => s.length;

  it('breaks at spaces, and no line is wider than the width', () => {
    const lines = wrapLines(measure, 'Since its founder: bigger, shorter, stockier, faster, spotted now.', 24, 9);
    expect(lines.join(' ')).toBe('Since its founder: bigger, shorter, stockier, faster, spotted now.');
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(24);
  });

  it('text that fits is one line; empty text is none', () => {
    expect(wrapLines(measure, 'a grazer', 40, 3)).toEqual(['a grazer']);
    expect(wrapLines(measure, '', 40, 3)).toEqual([]);
    expect(wrapLines(measure, '   \n ', 40, 3)).toEqual([]);
  });

  it('with more lines than allowed, the last one kept ends in an ellipsis and still fits', () => {
    const lines = wrapLines(measure, 'one two three four five six seven eight nine ten', 9, 2);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('one two');
    expect(lines[1].endsWith('…')).toBe(true);
    for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(9);
  });

  it('an ellipsis never follows a comma or a space', () => {
    const [only] = wrapLines(measure, 'bigger, shorter, stockier, faster', 10, 1);
    expect(only).toBe('bigger…');
  });

  it('a single word wider than the width is cut to fit', () => {
    const lines = wrapLines(measure, 'pneumonoultramicroscopic rodent', 10, 3);
    for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(10);
    expect(lines[lines.length - 1]).toBe('rodent');
  });

  it('never gives more lines than asked for, and at least one is always allowed', () => {
    const text = 'the quick brown fox jumps over the lazy dog and runs on through the wood to the water';
    for (const most of [0, 1, 2, 3, 5]) {
      const lines = wrapLines(measure, text, 12, most);
      expect(lines.length).toBeLessThanOrEqual(Math.max(1, most));
      expect(lines.length).toBeGreaterThan(0);
      for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(12);
    }
  });
});

describe('a species’ card in words', () => {
  const p = someSpecies();

  it('a living species: how many, its record, and how it lives', () => {
    const say = cardWords({ ...p, alive: 43, born: 212, founded: DAY_LENGTH * 2, extinctAt: null, became: null });
    expect(say.status).toBe('43 alive');
    expect(say.gone).toBe(false);
    expect(say.record).toBe('212 born · founded day 3');
    expect(say.life.endsWith('.')).toBe(true);
    expect(say.life.charAt(0)).toBe(say.life.charAt(0).toUpperCase());
  });

  it('one that has not changed shows one picture, called unchanged, and says nothing of its founder', () => {
    const say = cardWords({ ...p, differs: [] });
    expect(say.since).toBeNull();
    expect(say.captions).toEqual([null, 'unchanged']);
  });

  it('one that has changed shows its founder beside what it is now, and says how', () => {
    const say = cardWords({ ...p, differs: ['bigger', 'a longer neck'] });
    expect(say.since).toBe('Since its founder: bigger, a longer neck.');
    expect(say.captions).toEqual(['its founder', 'now']);
  });

  it('one that died out says when, and its one picture is its last', () => {
    const say = cardWords({ ...p, alive: 0, extinctAt: DAY_LENGTH * 11 + 5, became: null, differs: [] });
    expect(say.status).toBe('died out on day 12');
    expect(say.gone).toBe(true);
    expect(say.captions).toEqual([null, 'its last']);
  });

  it('one whose whole line became another says what, and when', () => {
    const say = cardWords({ ...p, alive: 0, extinctAt: DAY_LENGTH * 39, became: { id: 7, name: 'rodent β' } });
    expect(say.status).toBe('became rodent β on day 40');
    expect(say.gone).toBe(true);
  });

  it('where it came from is said as its card says it; a founding stock says nothing', () => {
    expect(cardWords({ ...p, parent: null }).from).toBeNull();
    expect(cardWords({ ...p, parent: { id: 1, name: 'rodent α', how: 'evolved' } }).from).toBe('Evolved from rodent α.');
    expect(cardWords({ ...p, parent: { id: 1, name: 'rodent α', how: 'branched' } }).from).toBe('Branched off rodent α.');
    expect(cardWords({ ...p, parent: { id: 1, name: 'rodent α', how: 'bred' } }).from).toBe('Bred, in the breeder, from rodent α.');
  });

  it('how it lives: its diet, whether it flies, where it lives, and up to three grounds with their shares', () => {
    expect(lifeWords({ diet: 'herbivore', habitat: 'land', flies: false, where: [{ biome: 'meadow', share: 0.62 }, { biome: 'wood', share: 0.3 }] })).toBe('a grazer, living on land — meadow 62%, wood 30%');
    expect(lifeWords({ diet: 'carnivore', habitat: 'land', flies: true, where: [] })).toBe('a hunter, flying, living on land');
    expect(lifeWords({ diet: 'filter', habitat: 'water', flies: false, where: [{ biome: 'deep', share: 0.5 }, { biome: 'shallow', share: 0.3 }, { biome: 'marsh', share: 0.15 }, { biome: 'sand', share: 0.05 }] })).toBe('a filter feeder, living in the water — deep 50%, shallow 30%, marsh 15%');
    expect(lifeWords({ diet: 'omnivore', habitat: 'amphibious', flies: false, where: [] })).toBe('an omnivore, living in and out of the water');
  });
});

describe('a postcard as drawn', () => {
  const p = someSpecies();
  const still = picture(1440, 900);
  const parts = (over: Partial<SpeciesProfile> = {}, more: Partial<PostcardParts> = {}): PostcardParts => ({
    still,
    name: 'canid α',
    hue: 0.07,
    words: cardWords({ ...p, alive: 8, born: 32, founded: 0, extinctAt: null, became: null, parent: null, differs: ['bigger', 'shorter, stockier', 'faster', 'spotted now'], ...over }),
    founder: picture(352, 264),
    now: picture(352, 264),
    place: 'A valley · seed 1',
    when: 'Year 3 · day 25 · spring',
    ...more,
  });
  const texts = (written: Written[]): string[] => written.map((x) => x.text);

  it('the view fills the whole card, cut to its shape', () => {
    const { ctx, placed } = paper();
    drawPostcard(ctx, parts());
    expect(placed[0].pic).toBe(still);
    expect(placed[0].from).toEqual([45, 0, 1350, 900]);
    expect(placed[0].to).toEqual([0, 0, POSTCARD_W, POSTCARD_H]);
  });

  it('a species that has changed: its name, how it stands, its founder beside what it is now, and how it changed', () => {
    const { ctx, written, placed } = paper();
    drawPostcard(ctx, parts());
    const said = texts(written);
    expect(said).toContain('canid α');
    expect(said).toContain('8 alive');
    expect(said).toContain('· 32 born · founded day 1');
    expect(said).toContain('its founder');
    expect(said).toContain('now');
    expect(said.join(' ')).toContain('Since its founder: bigger, shorter, stockier, faster, spotted now.');
    // (the view, then the two portraits side by side, at one height)
    expect(placed).toHaveLength(3);
    expect(placed[1].to[1]).toBe(placed[2].to[1]);
    expect(placed[1].to[0]).toBeLessThan(placed[2].to[0]);
  });

  it('its record is set off from how it stands by a space', () => {
    const { ctx, written } = paper();
    drawPostcard(ctx, parts());
    const stood = written.find((x) => x.text === '8 alive')!;
    const record = written.find((x) => x.text.startsWith('· 32 born'))!;
    expect(record.y).toBe(stood.y);
    expect(record.x).toBeGreaterThan(stood.x + widthOf(stood.text, stood.font));
  });

  it('a species that has not changed: one portrait, called unchanged', () => {
    const { ctx, written, placed } = paper();
    drawPostcard(ctx, parts({ differs: [] }));
    const said = texts(written);
    expect(said).toContain('unchanged');
    expect(said).not.toContain('its founder');
    expect(said.some((s) => s.startsWith('Since its founder'))).toBe(false);
    expect(placed).toHaveLength(2);
  });

  it('a portrait not drawn yet leaves its well empty, and the card is drawn all the same', () => {
    const { ctx, written, placed } = paper();
    drawPostcard(ctx, parts({}, { founder: null, now: null }));
    expect(placed).toHaveLength(1);
    expect(texts(written)).toContain('its founder');
  });

  it('the strip along the foot: the game’s name at the left, and where and when at the right', () => {
    const { ctx, written } = paper();
    drawPostcard(ctx, parts());
    const name = written.find((x) => x.text === 'Cambrian')!;
    const place = written.find((x) => x.text === 'A valley · seed 1')!;
    const when = written.find((x) => x.text === 'Year 3 · day 25 · spring')!;
    for (const x of [name, place, when]) expect(x.y).toBeGreaterThan(POSTCARD_H - 100);
    expect(name.align).toBe('left');
    expect(place.align).toBe('right');
    expect(when.align).toBe('right');
    expect(place.x).toBe(when.x);
    expect(place.x).toBeGreaterThan(POSTCARD_W - 100);
  });

  it('a species that died out is said in another colour than one alive', () => {
    const alive = paper(), dead = paper();
    drawPostcard(alive.ctx, parts());
    drawPostcard(dead.ctx, parts({ alive: 0, extinctAt: DAY_LENGTH * 3 }));
    const a = alive.written.find((x) => x.text === '8 alive')!;
    const d = dead.written.find((x) => x.text === 'died out on day 4')!;
    expect(d.fill).not.toBe(a.fill);
  });

  it('nothing on the card is written wider than the card, however long its words', () => {
    const { ctx, written } = paper();
    const long = 'a very long name indeed for a species of the valley that goes on and on α';
    drawPostcard(ctx, parts({ differs: Array.from({ length: 30 }, (_, i) => `a change numbered ${i}`), parent: { id: 1, name: long, how: 'evolved' }, born: 123456789 }, { name: long }));
    // (the card stands at the left: 48 in, 600 wide)
    const onCard = written.filter((x) => x.align === 'left' && x.y < POSTCARD_H - 100);
    expect(onCard.length).toBeGreaterThan(6);
    for (const x of onCard) expect(x.x + widthOf(x.text, x.font)).toBeLessThanOrEqual(48 + 600);
    expect(texts(written).some((s) => s.endsWith('…'))).toBe(true);
  });

  it('drawing it leaves the canvas writing from the left, as it found it', () => {
    const { ctx } = paper();
    drawPostcard(ctx, parts());
    expect(ctx.textAlign).toBe('left');
  });
});
