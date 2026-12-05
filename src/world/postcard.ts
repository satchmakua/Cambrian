/**
 * A postcard from a world: the view as it stands, with a species' card laid over it and a strip along the foot
 * saying where and when it was taken. It is drawn on a 2D canvas in the game's own look (a panel of blue glass
 * lit from above, a gold title with a dark rim, the game's two faces) and saved as a picture.
 *
 * The card says what the species card on the World screen says (speciesWords.ts): how it stands, its founder
 * beside what it is now, how its body has changed, how it lives and what it came from.
 *
 * `coverRect` and `wrapLines` are plain arithmetic, tested headlessly; the drawing is the browser's. The look's
 * pieces (the glass, the gold title, words with their shadow) are the clip's too (clip.ts).
 */
import type { CardWords } from './speciesWords';

/** A postcard's size in pixels: three by two, as a postcard is. */
export const POSTCARD_W = 1800;
export const POSTCARD_H = 1200;

/** The game's two faces, as a canvas names them (fonts.css): the one titles are set in, and the one for the rest. */
export const TITLE = '"Signika Variable", "Signika", "Trebuchet MS", sans-serif';
export const BODY = '"Asap Variable", "Asap", "Segoe UI", sans-serif';

/** The look's colours (index.css `:root`), for a canvas, which reads no stylesheet. */
export const FG = '#f4f8fc';
export const MUTED = '#a9c3db';
export const GOLD = '#ffd04a';
const GONE = '#ff9a86';

/** Something a canvas can draw that knows its size. */
export type Picture = CanvasImageSource & { width: number; height: number };

/** What a postcard is made of. */
export interface PostcardParts {
  /** the view: the world as it was drawn (any size: it is cut to fill the card) */
  still: Picture;
  /** the species' name, and its colour as a hue (0…1) */
  name: string;
  hue: number;
  /** its card, in words */
  words: CardWords;
  /** its founder's portrait (null where it has not changed, or is not drawn yet) and its own */
  founder: Picture | null;
  now: Picture | null;
  /** where it was taken: "A valley · seed 48213" */
  place: string;
  /** when: "Year 3 · day 27 · spring" */
  when: string;
}

/**
 * The part of a picture that fills a frame of another shape, cut evenly from both sides (as a stylesheet's
 * `object-fit: cover` does).
 *
 * @param sw - The picture's width.
 * @param sh - The picture's height.
 * @param dw - The frame's width.
 * @param dh - The frame's height.
 * @returns The part to draw: its corner and size, in the picture's pixels. A picture or a frame with no area
 *   gives the whole picture.
 */
export function coverRect(sw: number, sh: number, dw: number, dh: number): { x: number; y: number; w: number; h: number } {
  if (!(sw > 0 && sh > 0 && dw > 0 && dh > 0)) return { x: 0, y: 0, w: Math.max(0, sw), h: Math.max(0, sh) };
  const want = dw / dh;
  if (sw / sh > want) {
    const w = sh * want;
    return { x: (sw - w) / 2, y: 0, w, h: sh };
  }
  const h = sw / want;
  return { x: 0, y: (sh - h) / 2, w: sw, h };
}

/**
 * Breaks text into lines no wider than a width, at its spaces. Where there are more lines than allowed, the
 * last one kept ends in an ellipsis, after a whole word where one fits; a single word wider than the width is
 * cut to fit, and ends in one too.
 *
 * @param measure - How wide a piece of text is drawn.
 * @param text - The text.
 * @param width - The widest a line may be.
 * @param most - The most lines to give back (at least 1).
 * @returns The lines: none for empty text.
 */
export function wrapLines(measure: (s: string) => number, text: string, width: number, most: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const allowed = Math.max(1, most);
  const lines: string[] = [];
  // what a line that stops short ends in, in place of the punctuation it stopped at
  const trailed = (s: string): string => `${s.replace(/[\s,.;:—…-]+$/, '')}…`;
  // a piece cut, from its end, until it fits with an ellipsis after it
  const cut = (s: string): string => {
    let out = s;
    while (out.length > 1 && measure(`${out}…`) > width) out = out.slice(0, -1);
    return trailed(out);
  };
  // a word as a line takes it: cut where it is wider than a whole line
  const fitted = (word: string): string => (measure(word) > width ? cut(word) : word);
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : fitted(word);
    if (!line || measure(next) <= width) {
      line = next;
      continue;
    }
    if (lines.length === allowed - 1) {
      // (the last line allowed, with words still to come)
      lines.push(measure(trailed(line)) <= width ? trailed(line) : cut(line));
      return lines;
    }
    lines.push(line);
    line = fitted(word);
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Lays down the outline of a box with rounded corners, as the canvas's path: to fill, stroke or clip to.
 *
 * @param ctx - The canvas.
 * @param x - Its left.
 * @param y - Its top.
 * @param w - Its width.
 * @param h - Its height.
 * @param r - Its corners' radius (one, or one for each corner from the top left round).
 */
export function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | [number, number, number, number]): void {
  const [tl, tr, br, bl] = typeof r === 'number' ? [r, r, r, r] : r;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

/**
 * A panel of the look's glass: lit along its top edge, darker toward its foot, with a pale rim.
 *
 * @param ctx - The canvas.
 * @param x - Its left.
 * @param y - Its top.
 * @param w - Its width.
 * @param h - Its height.
 * @param r - Its corners' radius (one, or one for each corner from the top left round).
 * @param lifted - Whether it stands off what is under it (a shadow beneath).
 * @param k - How large its rim and its shadow are drawn: 1 on a postcard, less on a smaller picture.
 */
export function glass(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | [number, number, number, number], lifted: boolean, k = 1): void {
  ctx.save();
  if (lifted) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 70 * k;
    ctx.shadowOffsetY = 28 * k;
  }
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  // (solid, where the game's panels let a little through: on a still, what lies under one shows as a ghost)
  g.addColorStop(0, 'rgb(46, 99, 148)');
  g.addColorStop(0.34, 'rgb(28, 66, 104)');
  g.addColorStop(1, 'rgb(17, 44, 73)');
  ctx.fillStyle = g;
  rounded(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.restore();
  ctx.save();
  // the dark line outside the rim, then the rim, then the light caught along the top
  ctx.lineWidth = 6 * k;
  ctx.strokeStyle = 'rgba(2, 10, 20, 0.55)';
  rounded(ctx, x, y, w, h, r);
  ctx.stroke();
  ctx.lineWidth = 2 * k;
  ctx.strokeStyle = 'rgba(160, 212, 255, 0.45)';
  ctx.stroke();
  rounded(ctx, x + 2, y + 2, w - 4, h - 4, typeof r === 'number' ? Math.max(0, r - 2) : (r.map((c) => Math.max(0, c - 2)) as [number, number, number, number]));
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.fillRect(x, y + 2, w, 2);
  ctx.restore();
}

/**
 * A title in the look's gold: lit from above, with its dark rim and the shadow it stands on.
 *
 * @param ctx - The canvas.
 * @param s - The title.
 * @param x - Its left.
 * @param y - Its baseline.
 * @param px - Its size.
 */
export function goldTitle(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, px: number): void {
  ctx.save();
  ctx.font = `700 ${px}px ${TITLE}`;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = px * 0.085;
  ctx.strokeStyle = 'rgba(3, 12, 22, 0.85)';
  ctx.strokeText(s, x, y + px * 0.07);
  ctx.strokeStyle = 'rgba(6, 18, 32, 0.92)';
  ctx.strokeText(s, x, y);
  const g = ctx.createLinearGradient(0, y - px * 0.76, 0, y + px * 0.2);
  g.addColorStop(0, '#fff6c8');
  g.addColorStop(0.44, '#ffd856');
  g.addColorStop(0.56, '#eca71c');
  g.addColorStop(1, '#f9cf55');
  ctx.fillStyle = g;
  ctx.fillText(s, x, y);
  ctx.restore();
}

/**
 * Words on glass: the look's text, with the soft shadow that lifts it off the panel.
 *
 * @param ctx - The canvas.
 * @param s - The words.
 * @param x - Their left (their middle or right, by the canvas's `textAlign`).
 * @param y - Their baseline.
 * @param font - Their font, as a canvas names one.
 * @param color - Their colour.
 * @returns How wide they were drawn.
 */
export function words(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color: string): number {
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  return ctx.measureText(s).width;
}

/**
 * A portrait in its well: the dark hollow a creature's picture sits in on its card.
 *
 * @param ctx - The canvas.
 * @param pic - The portrait (null: the well is left empty).
 * @param x - The well's left.
 * @param y - Its top.
 * @param w - Its width.
 * @param h - Its height.
 */
function figure(ctx: CanvasRenderingContext2D, pic: Picture | null, x: number, y: number, w: number, h: number): void {
  ctx.save();
  rounded(ctx, x, y, w, h, 16);
  const g = ctx.createRadialGradient(x + w / 2, y + h * 0.4, 0, x + w / 2, y + h * 0.4, Math.hypot(w, h) * 0.6);
  g.addColorStop(0, '#1d4469');
  g.addColorStop(1, '#0a2038');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  if (pic) {
    const c = coverRect(pic.width, pic.height, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pic, c.x, c.y, c.w, c.h, x, y, w, h);
  }
  ctx.restore();
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(150, 205, 255, 0.16)';
  rounded(ctx, x, y, w, h, 16);
  ctx.stroke();
  ctx.restore();
}

/** The card's measures, in the postcard's pixels: the World's species card, drawn at twice its size. */
const CARD = { x: 48, y: 48, w: 600, padX: 28, head: 76, line: 35, text: 25 } as const;
/** The strip along the foot: the game's name, and where and when. */
const FOOT = 100;

/**
 * Draws a postcard: the still filling the card, the species' card over its left, and the strip along its
 * foot. The canvas should be {@link POSTCARD_W} by {@link POSTCARD_H}, and the game's faces loaded
 * ({@link postcardFonts}), or the words are set in the browser's own.
 *
 * @param ctx - The canvas to draw on.
 * @param parts - What the postcard is made of.
 */
export function drawPostcard(ctx: CanvasRenderingContext2D, parts: PostcardParts): void {
  const W = POSTCARD_W, H = POSTCARD_H;
  const { still, words: say } = parts;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0a1f33';
  ctx.fillRect(0, 0, W, H);
  if (still.width > 0 && still.height > 0) {
    const c = coverRect(still.width, still.height, W, H);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(still, c.x, c.y, c.w, c.h, 0, 0, W, H);
  }

  // --- the species' card ---
  const { x, y, w, padX, head, line, text } = CARD;
  const inner = w - padX * 2;
  const body = `500 ${text}px ${BODY}`;
  ctx.font = body;
  const measure = (s: string): number => ctx.measureText(s).width;
  const since = say.since ? wrapLines(measure, say.since, inner, 4) : [];
  const life = wrapLines(measure, say.life, inner, 3);
  const from = say.from ? wrapLines(measure, say.from, inner, 2) : [];
  const two = say.captions[0] !== null;
  const figW = two ? (inner - 12) / 2 : Math.min(inner, 400);
  const figH = figW * 0.75;
  const paras = [since, life, from].filter((p) => p.length > 0);
  const h = head + 20 + line + 14 + figH + 34 + 12 + paras.reduce((n, p) => n + p.length * line + 10, 0) + 14;
  glass(ctx, x, y, w, h, 28, true);
  // its head: a band across the top, the name on it beside a bar of the species' colour
  ctx.save();
  rounded(ctx, x + 2, y + 2, w - 4, head - 2, [26, 26, 0, 0]);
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
  rounded(ctx, x + padX - 4, y + 22, 6, 34, 3);
  ctx.fill();
  const title = `650 34px ${TITLE}`;
  ctx.font = title;
  words(ctx, wrapLines(measure, parts.name, inner - 20, 1)[0] ?? '', x + padX + 14, y + 51, title, FG);

  let at = y + head + 20 + 26;
  // how it stands, in gold (in red, if it died out), and its record after it
  const bold = `700 ${text}px ${BODY}`;
  const stood = words(ctx, say.status, x + padX, at, bold, say.gone && say.status.startsWith('died') ? GONE : GOLD);
  ctx.font = body;
  const gap = measure(' ');
  words(ctx, wrapLines(measure, `· ${say.record}`, inner - stood - gap, 1)[0] ?? '', x + padX + stood + gap, at, body, MUTED);
  at += line - 26 + 14;

  // its founder beside what it is now (or the one picture, where it has not changed)
  const caption = `500 22px ${BODY}`;
  const figX = two ? x + padX : x + (w - figW) / 2;
  if (two) {
    figure(ctx, parts.founder, figX, at, figW, figH);
    figure(ctx, parts.now, figX + figW + 12, at, figW, figH);
  } else figure(ctx, parts.now, figX, at, figW, figH);
  ctx.textAlign = 'center';
  if (two) {
    words(ctx, say.captions[0] ?? '', figX + figW / 2, at + figH + 26, caption, MUTED);
    words(ctx, say.captions[1], figX + figW + 12 + figW / 2, at + figH + 26, caption, MUTED);
  } else words(ctx, say.captions[1], figX + figW / 2, at + figH + 26, caption, MUTED);
  ctx.textAlign = 'left';
  at += figH + 34 + 12;

  for (const p of paras) {
    for (const l of p) {
      words(ctx, l, x + padX, at + 26, body, p === from ? MUTED : FG);
      at += line;
    }
    at += 10;
  }

  // --- the strip along the foot: the game's name, and where and when ---
  const top = H - FOOT;
  glass(ctx, -8, top, W + 16, FOOT + 8, 0, false);
  goldTitle(ctx, 'Cambrian', 40, top + 68, 58);
  ctx.textAlign = 'right';
  words(ctx, parts.place, W - 40, top + 44, `650 28px ${BODY}`, FG);
  words(ctx, parts.when, W - 40, top + 78, `500 23px ${BODY}`, MUTED);
  ctx.textAlign = 'left';
  ctx.restore();
}

/**
 * Has the browser fetch the game's two faces in the weights a postcard is set in, so a canvas can draw with
 * them (a canvas falls back to the browser's own face for one not yet loaded, and says nothing).
 *
 * @returns A promise that resolves when they are loaded, or cannot be: a postcard is drawn either way.
 */
export async function postcardFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([`700 58px ${TITLE}`, `650 34px ${TITLE}`, `500 25px ${BODY}`, `700 25px ${BODY}`, `650 28px ${BODY}`].map((f) => document.fonts.load(f, 'Cambrian αβγ 0123')));
  } catch {
    /* set in the browser's own face */
  }
}

/**
 * A picture from its address, ready to draw.
 *
 * @param url - The picture's address (a portrait's object URL, for one).
 * @returns The picture, or null where it will not load.
 */
export function loadPicture(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
