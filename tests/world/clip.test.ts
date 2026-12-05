/**
 * A clip of a line changing (world/clip.ts): how long it runs and what it shows when, which kinds of file are
 * tried in what order, what is drawn where on a frame, and how a canvas is recorded. The drawing is checked on
 * a canvas that only writes down what it is asked for, and the recording against a recorder that only keeps
 * count.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLIP_BODIES, CLIP_FORMATS, CLIP_H, CLIP_STAGE, CLIP_W, clipAt, clipFormats, clipTimeline, drawClipFrame, readyFormat, recordCanvas, type ClipBody, type ClipFormat, type ClipParts } from '../../src/world/clip';
import type { Picture } from '../../src/world/postcard';

describe('a clip’s timing', () => {
  it('a clip of one body runs a few seconds; each further body adds the same', () => {
    const one = clipTimeline(1).total;
    const two = clipTimeline(2).total;
    expect(one).toBeGreaterThan(2500);
    expect(one).toBeLessThan(6000);
    expect(two).toBeGreaterThan(one);
    for (let n = 2; n < 12; n++) expect(clipTimeline(n + 1).total - clipTimeline(n).total).toBe(two - one);
  });

  it('a clip of the most bodies a line is shown by is still short', () => {
    expect(clipTimeline(CLIP_BODIES).total).toBeLessThan(12000);
  });

  it('there is always at least one body, and a count is taken whole', () => {
    for (const n of [0, -3, NaN, 0.4]) expect(clipTimeline(n)).toEqual(clipTimeline(1));
    expect(clipTimeline(4.9)).toEqual(clipTimeline(4));
  });
});

describe('what a clip shows when', () => {
  const line = clipTimeline(5);
  const times = Array.from({ length: Math.floor(line.total / 10) + 1 }, (_, k) => k * 10);

  it('opens on the founder standing alone, with no closing words', () => {
    expect(clipAt(line, 0)).toEqual({ from: 0, to: 0, mix: 0, shown: 0, yaw: 0, closing: 0 });
  });

  it('ends on the last body standing alone, its closing words all in', () => {
    expect(clipAt(line, line.total)).toMatchObject({ from: 4, to: 4, mix: 0, shown: 4, closing: 1 });
  });

  it('runs through every body in order, and never back', () => {
    const shown = times.map((t) => clipAt(line, t).shown);
    expect([...new Set(shown)]).toEqual([0, 1, 2, 3, 4]);
    for (let k = 1; k < shown.length; k++) expect(shown[k]).toBeGreaterThanOrEqual(shown[k - 1]);
  });

  it('a dissolve goes from one body to the next, eased, and the caption changes half way', () => {
    let dissolves = 0;
    for (let k = 1; k < times.length; k++) {
      const was = clipAt(line, times[k - 1]);
      const at = clipAt(line, times[k]);
      expect(at.mix).toBeGreaterThanOrEqual(0);
      expect(at.mix).toBeLessThanOrEqual(1);
      if (at.mix === 0) {
        expect(at.to).toBe(at.from);
        continue;
      }
      expect(at.to).toBe(at.from + 1);
      expect(at.shown).toBe(at.mix > 0.5 ? at.to : at.from);
      // (within one dissolve the mix only grows, and never by a leap)
      if (was.mix > 0 && was.from === at.from) {
        expect(at.mix).toBeGreaterThanOrEqual(was.mix);
        expect(at.mix - was.mix).toBeLessThan(0.05);
      } else dissolves++;
    }
    // one dissolve between each body and the next
    expect(dissolves).toBe(4);
  });

  it('every body stands alone for a while before it gives way', () => {
    for (let body = 0; body < 5; body++) {
      const alone = times.filter((t) => {
        const at = clipAt(line, t);
        return at.from === body && at.mix === 0;
      });
      expect(alone.length * 10).toBeGreaterThanOrEqual(250);
    }
  });

  it('the stage turns a little one way and back, smoothly', () => {
    const yaws = times.map((t) => clipAt(line, t).yaw);
    expect(Math.max(...yaws)).toBeGreaterThan(0.2);
    expect(Math.min(...yaws)).toBeLessThan(-0.2);
    for (const y of yaws) expect(Math.abs(y)).toBeLessThan(0.6);
    for (let k = 1; k < yaws.length; k++) expect(Math.abs(yaws[k] - yaws[k - 1])).toBeLessThan(0.01);
  });

  it('the closing words come in only once the last body stands alone, and stay', () => {
    let seen = 0;
    for (const t of times) {
      const at = clipAt(line, t);
      expect(at.closing).toBeGreaterThanOrEqual(seen);
      if (at.closing > 0) expect(at).toMatchObject({ from: 4, to: 4, mix: 0 });
      seen = at.closing;
    }
    // they are all in for long enough to be read
    expect(times.filter((t) => clipAt(line, t).closing === 1).length * 10).toBeGreaterThan(1800);
  });

  it('a time before the start or past the end is the start or the end; no time at all is the start', () => {
    expect(clipAt(line, -500)).toEqual(clipAt(line, 0));
    expect(clipAt(line, line.total + 9000)).toEqual(clipAt(line, line.total));
    expect(clipAt(line, NaN)).toEqual(clipAt(line, 0));
  });

  it('a line of one body stands the whole clip through, and still ends on its closing words', () => {
    const one = clipTimeline(1);
    for (let t = 0; t <= one.total; t += 50) expect(clipAt(one, t)).toMatchObject({ from: 0, to: 0, mix: 0, shown: 0 });
    expect(clipAt(one, one.total).closing).toBe(1);
  });
});

describe('the kinds of file a clip is tried in', () => {
  it('an MP4 is tried before a WebM, and only what the browser says it writes is tried', () => {
    expect(clipFormats(() => true)).toEqual([...CLIP_FORMATS]);
    expect(clipFormats(() => true)[0].ext).toBe('mp4');
    const webm = clipFormats((mime) => mime.startsWith('video/webm'));
    expect(webm.length).toBeGreaterThan(0);
    expect(webm.every((f) => f.ext === 'webm')).toBe(true);
    const exts = clipFormats(() => true).map((f) => f.ext);
    expect(exts.lastIndexOf('mp4')).toBeLessThan(exts.indexOf('webm'));
  });

  it('a browser that writes none of them, or will not say, gives none', () => {
    expect(clipFormats(() => false)).toEqual([]);
    expect(
      clipFormats(() => {
        throw new Error('not here');
      }),
    ).toEqual([]);
  });

  it('every kind names its file’s ending as its type does', () => {
    for (const f of CLIP_FORMATS) expect(f.mime.startsWith(`video/${f.ext}`)).toBe(true);
  });

  it('where there is no page to record on, there is no format', async () => {
    expect(await readyFormat()).toBeNull();
  });
});

/** a picture of a size, with nothing in it */
const picture = (width: number, height: number): Picture => ({ width, height }) as unknown as Picture;

/** what a canvas was asked to write, where, and how strongly */
interface Written {
  text: string;
  x: number;
  y: number;
  font: string;
  fill: string;
  align: string;
  alpha: number;
}

/** how wide a canvas of this kind says some words are: half their size a character */
const widthOf = (s: string, font: string): number => s.length * Number(/(\d+)px/.exec(font)?.[1] ?? 10) * 0.5;

/**
 * a canvas that draws nothing and writes down the words, pictures and circles it is given
 *
 * @returns The canvas, and what it was asked for.
 */
function paper(): { ctx: CanvasRenderingContext2D; written: Written[]; placed: { pic: Picture; at: number[] }[]; circles: { x: number; y: number; r: number; fill: string }[] } {
  const written: Written[] = [];
  const placed: { pic: Picture; at: number[] }[] = [];
  const circles: { x: number; y: number; r: number; fill: string }[] = [];
  let arcs: { x: number; y: number; r: number }[] = [];
  const state: Record<string | symbol, unknown> = { font: '10px sans-serif', fillStyle: '#000', textAlign: 'left', globalAlpha: 1 };
  const paint = { addColorStop: (): void => undefined };
  const ctx = new Proxy(state, {
    get(t, key) {
      if (key === 'measureText') return (s: string) => ({ width: widthOf(s, String(t.font)) });
      if (key === 'fillText') return (text: string, x: number, y: number) => void written.push({ text, x, y, font: String(t.font), fill: String(t.fillStyle), align: String(t.textAlign), alpha: Number(t.globalAlpha) });
      if (key === 'drawImage') return (pic: Picture, ...at: number[]) => void placed.push({ pic, at });
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => paint;
      if (key === 'beginPath') return () => void (arcs = []);
      if (key === 'arc') return (x: number, y: number, r: number) => void arcs.push({ x, y, r });
      if (key === 'fill') return () => void circles.push(...arcs.map((a) => ({ ...a, fill: String(t.fillStyle) })));
      return key in t ? t[key] : (): void => undefined;
    },
    set(t, key, v) {
      t[key] = v;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, written, placed, circles };
}

describe('a frame of a clip as drawn', () => {
  const parts: ClipParts = {
    name: 'canid α',
    hue: 0.07,
    stops: [
      { day: 2, gen: 0, note: 'its founder' },
      { day: 9, gen: 3 },
      { day: 14, gen: 0 },
      { day: 24, gen: 6, note: 'now' },
    ],
    closing: 'Since its founder: bigger, stockier, faster.',
    place: 'A valley · seed 1',
    when: 'Year 3 · day 25 · spring',
  };
  const line = clipTimeline(parts.stops.length);
  const body = (): ClipBody => ({ picture: picture(CLIP_STAGE.w, CLIP_STAGE.h), floor: { x: 480, y: 520, unit: 150, squash: 0.3 }, span: 2 });
  /** the moment a body stands alone */
  const standing = (k: number): ReturnType<typeof clipAt> => ({ from: k, to: k, mix: 0, shown: k, yaw: 0, closing: 0 });
  /** the marks along the name plate: one small circle for each body the line is shown by */
  const marks = (circles: { r: number; fill: string }[]): { r: number; fill: string }[] => circles.filter((c) => c.r < 10);

  it('says the species’ name, the day, and what its first body is', () => {
    const { ctx, written } = paper();
    drawClipFrame(ctx, parts, clipAt(line, 0), body());
    const texts = written.map((w) => w.text);
    expect(texts).toContain('canid α');
    expect(texts).toContain('day 2');
    expect(texts).toContain('its founder');
    expect(texts).not.toContain('now');
    // the day is in the look’s gold, larger than what stands beside it
    const day = written.find((w) => w.text === 'day 2')!;
    const beside = written.find((w) => w.text === 'its founder')!;
    expect(day.fill).toBe('#ffd04a');
    expect(Number(/(\d+)px/.exec(day.font)![1])).toBeGreaterThan(Number(/(\d+)px/.exec(beside.font)![1]));
    expect(beside.x).toBeGreaterThan(day.x + widthOf('day 2', day.font));
    expect(beside.y).toBe(day.y);
  });

  it('a body between the first and the last is said by its generation, or by its day alone', () => {
    const second = paper();
    drawClipFrame(second.ctx, parts, standing(1), body());
    expect(second.written.map((w) => w.text)).toEqual(expect.arrayContaining(['day 9', 'generation 3']));
    const third = paper();
    drawClipFrame(third.ctx, parts, standing(2), body());
    const texts = third.written.map((w) => w.text);
    expect(texts).toContain('day 14');
    expect(texts.some((t) => /generation/.test(t))).toBe(false);
  });

  it('part way through a dissolve the caption is of the body more than half there', () => {
    const before = paper();
    drawClipFrame(before.ctx, parts, { from: 1, to: 2, mix: 0.4, shown: 1, yaw: 0.1, closing: 0 }, body());
    expect(before.written.map((w) => w.text)).toContain('day 9');
    const after = paper();
    drawClipFrame(after.ctx, parts, { from: 1, to: 2, mix: 0.6, shown: 2, yaw: 0.1, closing: 0 }, body());
    expect(after.written.map((w) => w.text)).toContain('day 14');
  });

  it('one mark for each body, lit up to the one standing, which is the largest', () => {
    const { ctx, circles } = paper();
    drawClipFrame(ctx, parts, standing(2), body());
    const dots = marks(circles);
    expect(dots).toHaveLength(4);
    expect(dots.map((d) => d.fill === '#ffd04a')).toEqual([true, true, true, false]);
    expect(dots[2].r).toBeGreaterThan(dots[0].r);
    expect(dots[0].r).toBe(dots[1].r);
  });

  it('a line of one body has no marks', () => {
    const { ctx, circles, written } = paper();
    drawClipFrame(ctx, { ...parts, stops: [{ day: 3, gen: 0, note: 'unchanged' }] }, standing(0), body());
    expect(marks(circles)).toHaveLength(0);
    expect(written.map((w) => w.text)).toEqual(expect.arrayContaining(['day 3', 'unchanged']));
  });

  it('the stage’s picture is put where the stage is, at its size, over the body’s shadow', () => {
    const { ctx, placed, circles } = paper();
    const b = body();
    drawClipFrame(ctx, parts, standing(0), b);
    expect(placed).toEqual([{ pic: b.picture, at: [CLIP_STAGE.x, CLIP_STAGE.y, CLIP_STAGE.w, CLIP_STAGE.h] }]);
    // a pool of light and a shadow: two large circles, laid on the floor
    expect(circles.filter((c) => c.r >= 10)).toHaveLength(2);
    // the shadow is as wide as the body stands
    const wide = paper();
    drawClipFrame(wide.ctx, parts, standing(0), { ...b, span: 4 });
    const radii = (cs: { r: number }[]): number[] => cs.filter((c) => c.r >= 10).map((c) => c.r);
    expect(Math.min(...radii(wide.circles))).toBeGreaterThan(Math.min(...radii(circles)));
  });

  it('with no bodies yet the stage stands empty, and the rest is drawn all the same', () => {
    const { ctx, placed, circles, written } = paper();
    drawClipFrame(ctx, parts, clipAt(line, 0), null);
    expect(placed).toHaveLength(0);
    expect(circles.filter((c) => c.r >= 10)).toHaveLength(0);
    expect(written.map((w) => w.text)).toEqual(expect.arrayContaining(['canid α', 'day 2', 'Cambrian']));
  });

  it('the closing words are written only as they come in, and as faintly as they have', () => {
    const none = paper();
    drawClipFrame(none.ctx, parts, standing(3), body());
    expect(none.written.some((w) => /Since its founder/.test(w.text))).toBe(false);
    const half = paper();
    drawClipFrame(half.ctx, parts, { ...standing(3), closing: 0.5 }, body());
    const said = half.written.filter((w) => /Since|stockier|faster/.test(w.text));
    expect(said.map((w) => w.text).join(' ')).toBe(parts.closing);
    for (const w of said) expect(w.alpha).toBe(0.5);
    // they stand over the foot, under the name
    const name = half.written.find((w) => w.text === 'canid α')!;
    for (const w of said) {
      expect(w.y).toBeGreaterThan(name.y + 200);
      expect(w.y).toBeLessThan(CLIP_H - 76);
    }
  });

  it('closing words too long for their plate are cut to a few lines, each inside it', () => {
    const { ctx, written } = paper();
    const long = `Since its founder: ${Array.from({ length: 60 }, (_, k) => `longer limb ${k}`).join(', ')}.`;
    drawClipFrame(ctx, { ...parts, closing: long }, { ...standing(3), closing: 1 }, body());
    const said = written.filter((w) => /Since|limb/.test(w.text));
    expect(said.length).toBeLessThanOrEqual(4);
    expect(said[said.length - 1].text.endsWith('…')).toBe(true);
    for (const w of said) expect(w.x + widthOf(w.text, w.font)).toBeLessThanOrEqual(36 + 400);
  });

  it('the strip along the foot: the game’s name at the left, and where and when at the right', () => {
    const { ctx, written } = paper();
    drawClipFrame(ctx, parts, standing(0), body());
    const game = written.filter((w) => w.text === 'Cambrian');
    expect(game.length).toBeGreaterThan(0);
    for (const g of game) {
      expect(g.x).toBeLessThan(60);
      expect(g.y).toBeGreaterThan(CLIP_H - 76);
    }
    const place = written.find((w) => w.text === parts.place)!;
    const when = written.find((w) => w.text === parts.when)!;
    expect(place.align).toBe('right');
    expect(when.align).toBe('right');
    expect(place.x).toBe(when.x);
    expect(place.x).toBeGreaterThan(CLIP_W - 60);
    expect(when.y).toBeGreaterThan(place.y);
    expect(when.y).toBeLessThan(CLIP_H);
  });

  it('nothing is written wider than the frame, however long the name', () => {
    const { ctx, written } = paper();
    drawClipFrame(ctx, { ...parts, name: 'a species with a name far too long for any plate to hold it whole' }, { ...standing(3), closing: 1 }, body());
    const name = written.find((w) => w.text.startsWith('a species'))!;
    expect(name.text.endsWith('…')).toBe(true);
    for (const w of written) {
      const wide = widthOf(w.text, w.font);
      const left = w.align === 'right' ? w.x - wide : w.x;
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + wide).toBeLessThanOrEqual(CLIP_W);
    }
  });

  it('drawing it leaves the canvas writing from the left, as it found it', () => {
    const { ctx } = paper();
    drawClipFrame(ctx, parts, { ...standing(3), closing: 1 }, body());
    expect(ctx.textAlign).toBe('left');
  });
});

/** a recorder that records nothing: it keeps count, and hands over a file of a size when it is stopped */
class Recorder {
  static made: Recorder[] = [];
  /** how many bytes the next ones hand over (0: nothing) */
  static bytes = 5000;
  /** whether the next one can be made at all */
  static works = true;
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(
    readonly stream: unknown,
    readonly options: { mimeType: string; videoBitsPerSecond: number },
  ) {
    if (!Recorder.works) throw new Error('no encoder');
    Recorder.made.push(this);
  }
  start(): void {
    this.state = 'recording';
  }
  stop(): void {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob([new Uint8Array(Recorder.bytes)]) });
    this.onstop?.();
  }
}

describe('recording a canvas', () => {
  const MP4: ClipFormat = { mime: 'video/mp4;codecs=avc1.42E028', ext: 'mp4' };
  let stopped = 0;
  /** a canvas that hands over a stream of one track */
  const canvas = (): HTMLCanvasElement => ({ captureStream: () => ({ getTracks: () => [{ stop: () => void stopped++ }] }) }) as unknown as HTMLCanvasElement;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    Recorder.made = [];
    Recorder.bytes = 5000;
    Recorder.works = true;
    stopped = 0;
    vi.stubGlobal('MediaRecorder', Recorder);
    // (the page draws sixty times a second)
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => setTimeout(() => cb(performance.now()), 1000 / 60));
    vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('draws the start before it records, then each frame by the clock, and never past the end', async () => {
    const drawn: number[] = [];
    const made = recordCanvas(canvas(), MP4, 1000, (t) => void drawn.push(t));
    expect(drawn).toEqual([0]);
    expect(Recorder.made).toHaveLength(1);
    expect(Recorder.made[0].state).toBe('recording');
    await vi.advanceTimersByTimeAsync(3000);
    const blob = await made;
    expect(drawn.length).toBeGreaterThan(50);
    for (let k = 1; k < drawn.length; k++) expect(drawn[k]).toBeGreaterThanOrEqual(drawn[k - 1]);
    expect(drawn[drawn.length - 1]).toBe(1000);
    expect(Math.max(...drawn)).toBe(1000);
    // the file is what the recorder handed over, named by its kind alone
    expect(blob?.size).toBe(5000);
    expect(blob?.type).toBe('video/mp4');
    expect(Recorder.made[0].options.mimeType).toBe(MP4.mime);
    expect(Recorder.made[0].state).toBe('inactive');
    expect(stopped).toBe(1);
  });

  it('the last frame is left standing a moment before the recorder is stopped', async () => {
    const made = recordCanvas(canvas(), MP4, 500, () => undefined);
    await vi.advanceTimersByTimeAsync(520);
    expect(Recorder.made[0].state).toBe('recording');
    await vi.advanceTimersByTimeAsync(400);
    expect(Recorder.made[0].state).toBe('inactive');
    expect((await made)?.size).toBe(5000);
  });

  it('a recorder that hands over nothing gives no file', async () => {
    Recorder.bytes = 0;
    const made = recordCanvas(canvas(), MP4, 300, () => undefined);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await made).toBeNull();
  });

  it('a recorder that cannot be made gives no file, and nothing is left running', async () => {
    Recorder.works = false;
    const drawn: number[] = [];
    expect(await recordCanvas(canvas(), MP4, 300, (t) => void drawn.push(t))).toBeNull();
    expect(Recorder.made).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(drawn).toEqual([0]);
  });

  it('once it is no longer wanted it stops at the next frame and gives nothing', async () => {
    let wanted = true;
    const drawn: number[] = [];
    const made = recordCanvas(canvas(), MP4, 5000, (t) => void drawn.push(t), () => wanted);
    await vi.advanceTimersByTimeAsync(400);
    const before = drawn.length;
    expect(before).toBeGreaterThan(10);
    wanted = false;
    await vi.advanceTimersByTimeAsync(100);
    expect(await made).toBeNull();
    expect(Recorder.made[0].state).toBe('inactive');
    expect(stopped).toBe(1);
    await vi.advanceTimersByTimeAsync(6000);
    expect(drawn.length).toBe(before);
  });

  it('a page that stops drawing still ends: a while past its time, with what was recorded', async () => {
    // (a page in the background is given no frames to draw)
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const made = recordCanvas(canvas(), MP4, 1000, () => undefined);
    await vi.advanceTimersByTimeAsync(1500);
    expect(Recorder.made[0].state).toBe('recording');
    await vi.advanceTimersByTimeAsync(4000);
    expect(Recorder.made[0].state).toBe('inactive');
    expect((await made)?.size).toBe(5000);
  });
});
