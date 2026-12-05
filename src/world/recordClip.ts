/**
 * Recording a clip (clip.ts) of a species' line. Its bodies stand on the portraits' stage, lent as a turntable
 * (viewer/portrait.tsx); each frame is the one standing, or two of them part way through a dissolve, drawn
 * onto the canvas the browser records. The canvas is the caller's, so the clip can be watched as it is made.
 */
import type { Genome } from '../engine/genome';
import { withTurntable } from '../viewer/portrait';
import { CLIP_STAGE, clipAt, clipTimeline, drawClipFrame, dropClipFormat, readyFormat, recordCanvas, type ClipFormat, type ClipParts } from './clip';
import { postcardFonts } from './postcard';

/** the least a clip weighs (bytes): a file under it holds a heading and no pictures */
const LEAST_BYTES = 20000;

/** A clip as recorded. */
export interface ClipFile {
  /** the video */
  blob: Blob;
  /** the kind of file it is */
  format: ClipFormat;
  /** how long it runs (ms) */
  ms: number;
}

/**
 * Records a clip of a line onto a canvas, as it plays.
 *
 * @param canvas - The canvas to draw and record: a clip's size (`CLIP_W` by `CLIP_H`).
 * @param parts - What the clip says.
 * @param genomes - The line's bodies, in order: one for each of the clip's stops.
 * @param live - Whether the clip is still wanted: once it says no, the recording stops and nothing is given back.
 * @param onRolling - Called when the bodies are ready and the recording begins.
 * @returns The clip, or null where there is none: the browser records no canvas, or it was no longer wanted.
 */
export async function recordClip(canvas: HTMLCanvasElement, parts: ClipParts, genomes: readonly Genome[], live: () => boolean, onRolling?: () => void): Promise<ClipFile | null> {
  const ctx = canvas.getContext('2d');
  if (!ctx || genomes.length === 0) return null;
  const line = clipTimeline(genomes.length);
  await postcardFonts();
  // (the stage stands empty while the bodies are got ready. The encoder is started meanwhile: the first time
  // it is asked for, that takes as long as they do)
  drawClipFrame(ctx, parts, clipAt(line, 0), null);
  const early = readyFormat();
  return withTurntable(genomes, CLIP_STAGE.w, CLIP_STAGE.h, async (table) => {
    const mixer = document.createElement('canvas');
    mixer.width = CLIP_STAGE.w;
    mixer.height = CLIP_STAGE.h;
    const mix = mixer.getContext('2d');
    if (!mix) return null;
    const frame = (t: number): void => {
      const at = clipAt(line, t);
      // one body, or two added together in their shares: light for light, so a dissolve neither dims nor
      // lets the stage show through where both bodies are
      mix.globalCompositeOperation = 'source-over';
      mix.globalAlpha = 1;
      mix.clearRect(0, 0, mixer.width, mixer.height);
      mix.globalAlpha = 1 - at.mix;
      table.draw(at.from, at.yaw);
      mix.drawImage(table.canvas, 0, 0, mixer.width, mixer.height);
      if (at.mix > 0) {
        table.draw(at.to, at.yaw);
        mix.globalCompositeOperation = 'lighter';
        mix.globalAlpha = at.mix;
        mix.drawImage(table.canvas, 0, 0, mixer.width, mixer.height);
      }
      const span = table.spans[at.from] + (table.spans[at.to] - table.spans[at.from]) * at.mix;
      drawClipFrame(ctx, parts, at, { picture: mixer, floor: table.floor, span });
    };
    // (a format that was seen to write and then wrote too little to be a clip is dropped, and the clip is
    // recorded again in the next: until one writes, or none is left)
    for (let format = await early; ; format = await readyFormat()) {
      if (!format || !live()) return null;
      onRolling?.();
      const blob = await recordCanvas(canvas, format, line.total, frame, live);
      if (!live()) return null;
      if (blob && blob.size >= LEAST_BYTES) return { blob, format, ms: line.total };
      // (nothing is drawn on a page in the background, so nothing was there to record: no fault of the format)
      if (document.visibilityState === 'hidden') return null;
      dropClipFormat(format);
    }
  });
}
