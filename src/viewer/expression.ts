/**
 * Faces — what a creature is going through, shown in the parts of its face it already has: its lids, its jaw,
 * its ears. Nothing is added to the face: the eyes go wide or narrow, the jaw opens, the ears are laid back or
 * pricked forward.
 *   - in flight from a hunter: eyes wide, the whites showing; ears flat back against the skull; the mouth open,
 *     panting;
 *   - on the hunt, running down its prey: ears forward, eyes narrowed a little, the jaw agape;
 *   - stalking: the fixed stare, eyes narrowed, ears pricked, the mouth shut;
 *   - just bitten: a wince — eyes squeezed, ears back, the mouth open on its cry;
 *   - courting: ears up, eyes softened, the mouth just parted;
 *   - asleep: eyes shut;
 *   - calling: the jaw opens on the call (its voice: world/voice.ts).
 * Pure: the World's actors ease toward it each frame.
 */
import { createContext } from 'react';
import type { Action } from '../sim/world';

/**
 * The ears' set, as the World's actors ease it: laid back 0 … 1, pricked forward 0 … 1. With none in context
 * (the breeder, the Studio) the ears stand as they were grown.
 */
export interface EarControl {
  back: number;
  up: number;
}
export const EarContext = createContext<EarControl | null>(null);

/**
 * how far an ear laid flat turns back about its base (rad), and how far out toward its side; how far a
 * pricked
 * one turns forward
 */
export const EAR_BACK = 0.95;
export const EAR_OUT = 0.3;
export const EAR_UP = 0.22;

/**
 * how far wide eyes draw the lids back past their open rest, and how far a squint closes them (× the way to
 * shut)
 */
export const LID_WIDE = 0.35;
export const LID_NARROW = 0.5;

/**
 * A face: lids (shut 0 … 1; wide 0 … 1, drawn back past their open rest; narrow 0 … 1, a squint), the jaw's
 * opening (as the jaw takes it: 0 shut … ~1.35 agape), the ears (back 0 … 1, laid flat; up 0 … 1, pricked).
 */
export interface Face {
  shut: number;
  wide: number;
  narrow: number;
  jaw: number;
  earsBack: number;
  earsUp: number;
}

/** What a creature's face reads from: what it is doing, how asleep it is, its feeding and its alarm. */
export interface FaceState {
  action: Action;
  /** 0 awake … 1 asleep */
  sleep: number;
  /** 0 … 1 feeding (head down), and its chewing's beat (0 … 1) */
  eat: number;
  chew: number;
  /** 0 … 1 stalking */
  stalk: number;
  /** 0 … 1 courting display */
  display: number;
  /** seconds since it was last bitten */
  bitten: number;
  /** 0 … 1 how far into a call it is (0: not calling) */
  calling: number;
}

/** how long a bitten animal winces (s) */
export const WINCE = 0.7;

/**
 * A creature's face for its state: how shut its eyes are, how wide or narrow, its jaw, and its ears.
 *
 * @param s - The creature's state.
 * @returns The face.
 */
export function faceOf(s: FaceState): Face {
  const awake = 1 - s.sleep;
  const f: Face = { shut: Math.min(1, s.sleep * 1.4), wide: 0, narrow: 0, jaw: 0, earsBack: 0, earsUp: 0 };
  if (s.action === 'flee') {
    f.wide = 1;
    f.earsBack = 1;
    f.jaw = 0.55;
  } else if (s.action === 'hunt') {
    // (creeping up: the stare; the chase: the jaws open)
    f.earsUp = 1;
    f.narrow = 0.25 + 0.3 * s.stalk;
    f.jaw = 1.35 * (1 - s.stalk) + 0.05 * s.stalk;
  } else if (s.action === 'mate') {
    f.earsUp = 0.6 * Math.max(s.display, 0.3);
    f.shut = Math.max(f.shut, 0.2 * s.display);
    f.jaw = 0.15 * s.display;
  } else if (s.eat > 0.4) f.jaw = 0.3 + 0.45 * s.chew;
  // just bitten: a wince over whatever else
  if (s.bitten < WINCE) {
    const w = 1 - s.bitten / WINCE;
    f.narrow = Math.max(f.narrow, 0.8 * w);
    f.wide *= 1 - w;
    f.earsBack = Math.max(f.earsBack, w);
    f.jaw = Math.max(f.jaw, 0.8 * w);
  }
  // calling: the jaw opens on the call
  if (s.calling > 0) f.jaw = Math.max(f.jaw, 0.9 * Math.sin(Math.PI * Math.min(1, s.calling)));
  f.wide *= awake;
  f.narrow *= awake;
  f.earsUp *= awake;
  f.jaw *= awake;
  return f;
}
