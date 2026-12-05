/**
 * A clip of a line changing: a few seconds of video in a postcard's shape and look. The species' bodies stand
 * on a stage one after another, from its founder to what it is now, each dissolving into the next while the
 * stage turns a little one way and back; its name, the day and the generation run beside them, and the clip
 * ends on what has changed. Each frame is drawn on a 2D canvas, and the browser itself records that canvas
 * (`MediaRecorder`): as an MP4 where it will write one, as a WebM where it will not.
 *
 * The timeline (`clipTimeline`, `clipAt`) and the order formats are tried in (`clipFormats`) are plain
 * arithmetic, tested headlessly; the drawing and the recording are the browser's.
 */
import type { Floor } from '../viewer/turntable';
import { BODY, FG, GOLD, MUTED, TITLE, glass, goldTitle, rounded, words, wrapLines, type Picture } from './postcard';

/** A clip's size in pixels: three by two, as its postcard is (and whole blocks of sixteen, as an encoder likes). */
export const CLIP_W = 1200;
export const CLIP_H = 800;

/** The most bodies a clip runs through: the line's film, thinned to as many. */
export const CLIP_BODIES = 8;

/**
 * Where the stage's picture sits in a frame: the bodies are drawn there, at its size. (Its middle is right of
 * the frame's, clear of the name plate; its right edge is past the frame's, where no body reaches.)
 */
export const CLIP_STAGE = { x: 290, y: 4, w: 960, h: 720 } as const;

/** how long the founder stands before anything changes, each body's share of the run, and each dissolve (ms) */
const LEAD = 900;
const STEP = 850;
const FADE = 500;
/** how long the clip rests on the last body, and when its closing words come in: time enough to read them (ms) */
const REST = 3000;
const CLOSING_AFTER = 200;
const CLOSING_IN = 500;

/** how far the stage turns either way (radians), and how long one way and back takes (ms) */
const SWING = 0.42;
const SWING_MS = 6400;

/** A clip's timing: how many bodies it runs through, and how long it lasts. */
export interface ClipTimeline {
  bodies: number;
  /** how long it lasts (ms) */
  total: number;
}

/**
 * The timing of a clip of so many bodies.
 *
 * @param bodies - How many bodies the line is shown by (at least 1).
 * @returns The timeline.
 */
export function clipTimeline(bodies: number): ClipTimeline {
  const n = Math.max(1, Math.floor(bodies) || 1);
  return { bodies: n, total: LEAD + (n - 1) * STEP + REST };
}

/** What a clip shows at one moment. */
export interface ClipMoment {
  /** the body standing, and the one it is dissolving into (the same one, between dissolves) */
  from: number;
  to: number;
  /** how far the dissolve has come (0: all `from` … 1: all `to`) */
  mix: number;
  /** the body its caption is of: the one more than half there */
  shown: number;
  /** how far the stage is turned (radians) */
  yaw: number;
  /** how far the closing words have come in (0…1) */
  closing: number;
}

/**
 * What a clip shows at a time.
 *
 * @param line - Its timeline.
 * @param t - The time since it began (ms): one before its start or after its end is taken as its start or end.
 * @returns The moment.
 */
export function clipAt(line: ClipTimeline, t: number): ClipMoment {
  const at = Math.min(line.total, Math.max(0, Number.isFinite(t) ? t : 0));
  const last = line.bodies - 1;
  const run = at - LEAD;
  let from = 0;
  let to = 0;
  let mix = 0;
  if (run >= last * STEP) from = to = last;
  else if (run > 0) {
    from = Math.floor(run / STEP);
    // (each body stands a while, then gives way to the next: eased, so neither end of a dissolve jumps)
    const x = Math.min(1, Math.max(0, (run - from * STEP - (STEP - FADE)) / FADE));
    mix = x * x * (3 - 2 * x);
    to = mix > 0 ? from + 1 : from;
  }
  const rested = at - (line.total - REST) - CLOSING_AFTER;
  return {
    from,
    to,
    mix,
    shown: mix > 0.5 ? to : from,
    yaw: SWING * Math.sin((at / SWING_MS) * Math.PI * 2),
    closing: Math.min(1, Math.max(0, rested / CLOSING_IN)),
  };
}

/** What a clip says, beside its bodies. */
export interface ClipParts {
  /** the species' name, and its colour as a hue (0…1) */
  name: string;
  hue: number;
  /**
   * each body it runs through, in order: the day it was that and its generation, or a word for it in the
   * generation's place ("its founder", "now")
   */
  stops: { day: number; gen: number; note?: string }[];
  /** what it ends on: how the body has changed since its founder, or how the species lives */
  closing: string;
  /** where it was recorded: "A valley · seed 48213" */
  place: string;
  /** when: "Year 3 · day 27 · spring" */
  when: string;
}

/** The bodies as one frame shows them. */
export interface ClipBody {
  /** the stage's picture for this frame: the body standing, or two of them part way through a dissolve */
  picture: Picture;
  /** where the stage's floor is on that picture */
  floor: Floor;
  /** how wide the body stands on the floor now, in the floor's units */
  span: number;
}

/** the name plate and the plate of closing words: their left, top and width, and the strip along the foot */
const PLATE = { x: 36, y: 36, w: 400 } as const;
const FOOT = 76;
/** how large the glass's rim and shadow are drawn, against a postcard's */
const K = 0.7;

/**
 * Draws one frame of a clip: the stage and the body on it, the species' name with the day and how far
 * through its line the clip is, the closing words as they come in, and the strip along the foot. The canvas
 * should be {@link CLIP_W} by {@link CLIP_H}, and the game's faces loaded (`postcardFonts`).
 *
 * @param ctx - The canvas to draw on.
 * @param parts - What the clip says.
 * @param at - The moment to draw.
 * @param body - The bodies as this frame shows them (null: the stage stands empty, while they are got ready).
 */
export function drawClipFrame(ctx: CanvasRenderingContext2D, parts: ClipParts, at: ClipMoment, body: ClipBody | null): void {
  const W = CLIP_W, H = CLIP_H;
  const stage = CLIP_STAGE;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // --- the stage: the well a portrait sits in, as wide as the frame, and the light on its floor ---
  const mid = stage.x + stage.w / 2;
  const well = ctx.createRadialGradient(mid, H * 0.4, 0, mid, H * 0.4, W * 0.72);
  well.addColorStop(0, '#22507a');
  well.addColorStop(0.55, '#123152');
  well.addColorStop(1, '#081a2e');
  ctx.fillStyle = well;
  ctx.fillRect(0, 0, W, H);
  if (body) {
    const fx = stage.x + body.floor.x;
    const fy = stage.y + body.floor.y;
    const flat = Math.max(0.05, body.floor.squash);
    // a pool of light on the floor, as wide as the stage, and the body's shadow in it
    ctx.save();
    ctx.translate(fx, fy);
    ctx.scale(1, flat);
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, stage.w * 0.46);
    pool.addColorStop(0, 'rgba(150, 205, 255, 0.2)');
    pool.addColorStop(0.7, 'rgba(150, 205, 255, 0.06)');
    pool.addColorStop(1, 'rgba(150, 205, 255, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(0, 0, stage.w * 0.46, 0, Math.PI * 2);
    ctx.fill();
    const r = Math.max(8, body.span * body.floor.unit * 0.56);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    shade.addColorStop(0, 'rgba(2, 10, 20, 0.6)');
    shade.addColorStop(0.6, 'rgba(2, 10, 20, 0.34)');
    shade.addColorStop(1, 'rgba(2, 10, 20, 0)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (body.picture.width > 0 && body.picture.height > 0) ctx.drawImage(body.picture, stage.x, stage.y, stage.w, stage.h);
  }

  // --- the name plate: the species' colour and name, the day, and how far through its line ---
  const { x, y, w } = PLATE;
  const padX = 24;
  const head = 66;
  const inner = w - padX * 2;
  const stops = parts.stops;
  const stop = stops[Math.min(stops.length - 1, Math.max(0, at.shown))];
  const dots = stops.length > 1;
  const plateH = head + 58 + (dots ? 30 : 0);
  glass(ctx, x, y, w, plateH, 22, true, K);
  ctx.save();
  rounded(ctx, x + 2, y + 2, w - 4, head - 2, [20, 20, 0, 0]);
  ctx.clip();
  ctx.fillStyle = 'rgba(5, 20, 38, 0.32)';
  ctx.fillRect(x, y, w, head);
  const band = ctx.createLinearGradient(0, y, 0, y + head * 0.7);
  band.addColorStop(0, 'rgba(255, 255, 255, 0.1)');
  band.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = band;
  ctx.fillRect(x, y, w, head);
  ctx.restore();
  ctx.fillStyle = 'rgba(150, 205, 255, 0.2)';
  ctx.fillRect(x + 2, y + head, w - 4, 2);
  ctx.fillStyle = `hsl(${Math.round(parts.hue * 360)} 62% 58%)`;
  rounded(ctx, x + padX - 4, y + 18, 6, 32, 3);
  ctx.fill();
  const title = `650 32px ${TITLE}`;
  ctx.font = title;
  const measure = (s: string): number => ctx.measureText(s).width;
  words(ctx, wrapLines(measure, parts.name, inner - 18, 1)[0] ?? '', x + padX + 14, y + 45, title, FG);
  if (stop) {
    const day = words(ctx, `day ${stop.day}`, x + padX, y + head + 40, `700 30px ${BODY}`, GOLD);
    const beside = stop.note ?? (stop.gen > 0 ? `generation ${stop.gen}` : '');
    if (beside) words(ctx, beside, x + padX + day + 14, y + head + 40, `500 22px ${BODY}`, MUTED);
  }
  if (dots) {
    // one mark for each body the line is shown by: lit up to the one standing, which is the largest
    const gap = Math.min(26, inner / stops.length);
    const cy = y + head + 68;
    stops.forEach((_, k) => {
      const here = k === at.shown;
      ctx.beginPath();
      ctx.arc(x + padX + 7 + k * gap, cy, here ? 7 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = k <= at.shown ? GOLD : 'rgba(169, 195, 219, 0.38)';
      ctx.fill();
    });
  }

  // --- the closing words, as they come in: over the foot, on a plate of their own ---
  if (at.closing > 0 && parts.closing) {
    const text = `500 24px ${BODY}`;
    ctx.font = text;
    const lines = wrapLines(measure, parts.closing, inner, 4);
    const h = 24 + lines.length * 32 + 12;
    const top = H - FOOT - 28 - h;
    ctx.save();
    ctx.globalAlpha = at.closing;
    glass(ctx, x, top, w, h, 22, true, K);
    lines.forEach((l, k) => words(ctx, l, x + padX, top + 24 + 22 + k * 32, text, FG));
    ctx.restore();
  }

  // --- the strip along the foot, as a postcard's: the game's name, and where and when ---
  const top = H - FOOT;
  glass(ctx, -8, top, W + 16, FOOT + 8, 0, false, K);
  goldTitle(ctx, 'Cambrian', 30, top + 53, 44);
  ctx.textAlign = 'right';
  words(ctx, parts.place, W - 30, top + 34, `650 22px ${BODY}`, FG);
  words(ctx, parts.when, W - 30, top + 60, `500 18px ${BODY}`, MUTED);
  ctx.textAlign = 'left';
  ctx.restore();
}

/** A kind of video file a clip may be saved as. */
export interface ClipFormat {
  /** what the recorder is asked for */
  mime: string;
  /** the file's ending */
  ext: 'mp4' | 'webm';
}

/**
 * The formats a clip may be recorded in, the most widely played first: an MP4 plays anywhere a video does, a
 * WebM in browsers and most chat programs.
 */
export const CLIP_FORMATS: readonly ClipFormat[] = [
  { mime: 'video/mp4;codecs=avc1.42E028', ext: 'mp4' },
  { mime: 'video/mp4', ext: 'mp4' },
  { mime: 'video/webm;codecs=vp9', ext: 'webm' },
  { mime: 'video/webm;codecs=vp8', ext: 'webm' },
  { mime: 'video/webm', ext: 'webm' },
];

/**
 * The formats to try, in order: those the browser says it can write.
 *
 * @param writes - Whether the browser says it can write a format (`MediaRecorder.isTypeSupported`).
 * @returns The formats, the most widely played first: none where it writes none of them.
 */
export function clipFormats(writes: (mime: string) => boolean): ClipFormat[] {
  return CLIP_FORMATS.filter((f) => {
    try {
      return writes(f.mime);
    } catch {
      return false;
    }
  });
}

/** how many frames a second the canvas is taken at, and how many bits a second the video is given */
const FPS = 30;
const BITS = 4_000_000;
/** how long the last frame is left standing before the recorder is stopped, so it is taken (ms) */
const LAST_FRAME = 220;
/** how long past its length a recording is waited for, where the page has stopped drawing (ms) */
const OVERRUN = 4000;

/**
 * Records a canvas for a length of time, as it is drawn. `draw` is called before the recording starts (with
 * 0) and then once for each frame the page draws, with the time since the start: by the clock, so a slow
 * machine records fewer frames of a clip the same length. A page put in the background stops drawing; the
 * recording then ends where it stood, a little after its time.
 *
 * @param canvas - The canvas to record.
 * @param format - The format to record in.
 * @param ms - How long to record (ms).
 * @param draw - Draws the canvas as it stands at a time (ms since the start).
 * @param live - Whether the recording is still wanted: once it says no, the recording is stopped and thrown away.
 * @returns The video, or null where nothing was recorded (the format would not write, or it was not wanted).
 */
export function recordCanvas(canvas: HTMLCanvasElement, format: ClipFormat, ms: number, draw: (t: number) => void, live: () => boolean = () => true): Promise<Blob | null> {
  return new Promise((resolve) => {
    let stream: MediaStream;
    let recorder: MediaRecorder;
    try {
      draw(0);
      stream = canvas.captureStream(FPS);
      recorder = new MediaRecorder(stream, { mimeType: format.mime, videoBitsPerSecond: BITS });
    } catch {
      resolve(null);
      return;
    }
    const chunks: Blob[] = [];
    let wanted = true;
    let over = false;
    let frame = 0;
    let guard: ReturnType<typeof setTimeout> | undefined;
    let tail: ReturnType<typeof setTimeout> | undefined;
    const finish = (): void => {
      for (const track of stream.getTracks()) track.stop();
      resolve(wanted && chunks.length > 0 ? new Blob(chunks, { type: format.mime.split(';')[0] }) : null);
    };
    const end = (): void => {
      if (over) return;
      over = true;
      cancelAnimationFrame(frame);
      clearTimeout(guard);
      clearTimeout(tail);
      if (recorder.state === 'inactive') finish();
      else recorder.stop();
    };
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = finish;
    recorder.onerror = () => {
      wanted = false;
      end();
    };
    try {
      recorder.start();
    } catch {
      wanted = false;
      end();
      return;
    }
    const began = performance.now();
    const tick = (): void => {
      if (over) return;
      if (!live()) {
        wanted = false;
        end();
        return;
      }
      const t = performance.now() - began;
      draw(Math.min(t, ms));
      if (t >= ms) tail = setTimeout(end, LAST_FRAME);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    guard = setTimeout(end, ms + OVERRUN);
  });
}

/** the formats still to be tried in this browser, the most widely played first (null: not asked yet) */
let LEFT: ClipFormat[] | null = null;
/** a trial under way (a promise of what it finds) */
let TRYING: Promise<ClipFormat | null> | null = null;
/**
 * a trial: how long a canvas is recorded for (ms), the least a file with a picture in it weighs (bytes: a
 * heading alone is a few hundred), and how many times a format is tried before it is given up
 */
const TRIAL_MS = 400;
const TRIAL_BYTES = 1000;
const TRIALS = 8;

/**
 * Whether the page is in the background, where nothing is drawn and so nothing can be recorded.
 *
 * @returns True when it is.
 */
const unseen = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/**
 * The format this browser records a clip in, with its encoder running: the first it both says it writes and
 * does. (A browser may say it writes an MP4 and hand back an empty file, where the machine has no encoder for
 * one.) Each is tried on a blank canvas of a clip's size, and one that writes nothing is not tried again.
 *
 * The trial is also what makes a clip whole, so it is run before every recording. A browser's encoder takes a
 * second or more to start when it has not been used for a while, and what is drawn before then is not in the
 * file: a clip recorded cold opened on a still, then leapt ahead. So a format is tried a few times over, a
 * moment each, until a trial comes back with a picture in it: the clip that follows is recorded from its
 * first frame. (A trial is stopped to be read: an MP4's pictures are handed over only every few seconds
 * while it records.) The canvas is on the page, out of sight: a recorder is given the frames of one that is
 * not on the page late.
 *
 * @returns The format, or null where the browser records no canvas, or the page is in the background (where
 *   nothing can be tried).
 */
export function readyFormat(): Promise<ClipFormat | null> {
  TRYING ??= (async () => {
    if (typeof MediaRecorder === 'undefined' || typeof document === 'undefined') return null;
    LEFT ??= clipFormats((mime) => MediaRecorder.isTypeSupported(mime));
    const blank = document.createElement('canvas');
    blank.width = CLIP_W;
    blank.height = CLIP_H;
    const ctx = blank.getContext('2d');
    if (!ctx || typeof blank.captureStream !== 'function') return null;
    blank.setAttribute('aria-hidden', 'true');
    blank.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    document.body.appendChild(blank);
    // (a different picture each frame: a canvas that does not change gives a recorder nothing to take)
    let turn = 0;
    const paint = (): void => {
      ctx.fillStyle = `hsl(${(turn += 7) % 360} 60% 40%)`;
      ctx.fillRect(0, 0, CLIP_W, CLIP_H);
    };
    try {
      while (LEFT.length > 0) {
        for (let k = 0; k < TRIALS; k++) {
          const made = await recordCanvas(blank, LEFT[0], TRIAL_MS, paint);
          if (made && made.size >= TRIAL_BYTES) return LEFT[0];
          // (nothing is drawn in the background: no fault of the format)
          if (unseen()) return null;
        }
        LEFT.shift();
      }
      return null;
    } finally {
      blank.remove();
    }
  })().finally(() => {
    TRYING = null;
  });
  return TRYING;
}

/**
 * Tells the choice of format that one it chose wrote nothing after all: it is not chosen again, and the next
 * is tried in its place. (Not where the page is in the background: nothing was drawn there to record.)
 *
 * @param format - The format that wrote nothing.
 */
export function dropClipFormat(format: ClipFormat): void {
  if (unseen()) return;
  LEFT = (LEFT ?? [...CLIP_FORMATS]).filter((f) => f.mime !== format.mime);
}
