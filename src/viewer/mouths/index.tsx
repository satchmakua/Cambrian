/**
 * Mouth dispatcher (mouth overhaul) — the style band picks a build, so a lineage's mouth drifts
 * between forms as it evolves. Every variant is a surface-anchored module: geometry derives from
 * the mouth line / mouth ring traced onto the true skin (`mouthLine.ts`), so nothing floats.
 *
 *   herbivore · maw · fanged · underbite → jawed.tsx   (lips + gums + instanced teeth + gape)
 *   beak                                 → beak.tsx    (cere collar + hooked keratin halves)
 *   mandibles                            → mandibles.tsx (paired shear blades + serrations)
 *   sucker · lamprey                     → ring.tsx    (orifice lip + funnel + tooth rings)
 *   baleen                               → baleen.tsx  (fringe curtain in a heavy jaw line)
 *   proboscis · trunk                    → probe.tsx   (collared feeding tubes)
 */
import type { ReactElement } from 'react';
import type * as THREE from 'three';
import type { Phenotype } from '../../engine/grow';
import type { Carve } from '../bodyField';
import type { MeshFeature } from '../meshData';
import type { SkinSurface } from '../mouthLine';
import type { SkinQuality } from '../smoothSkin';
import { mouthVariant } from '../partStyles';
import { JawedMouth, type JawedVariant } from './jawed';
import { RingMouth } from './ring';
import { BaleenMouth } from './baleen';
import { BeakMouth } from './beak';
import { MandiblesMouth } from './mandibles';
import { ProbeMouth } from './probe';

/** A mouth, drawn by its style's builder: jawed, beak, mandibles, ring, probe or baleen. */
export function Mouth({
  f,
  dark,
  phenotype,
  carves,
  recessed,
  surface = 'kit',
  quality = 'high',
  skin,
  fur,
}: {
  f: MeshFeature;
  dark: number;
  skin?: THREE.Material; // the body's covering material (a mammal's jaw wears it)
  fur?: readonly THREE.Material[]; // …and its fur shells (a cat's whisker pads wear them)
  phenotype: Phenotype;
  carves: readonly Carve[];
  recessed: boolean;
  surface?: SkinSurface;
  quality?: SkinQuality; // the skin's (a crocodile's seam is laid on the skin as drawn at it)
}): ReactElement {
  const v = mouthVariant(f.style);
  const shared = { f, phenotype, carves, recessed, surface, dark } as const;
  if (v === 'herbivore' || v === 'maw' || v === 'fanged') {
    // the old fanged band split hinged (style < 0.22) vs underbite — kept as a parameter flip
    const variant: JawedVariant = v === 'fanged' && f.style >= 0.22 ? 'underbite' : v;
    return <JawedMouth {...shared} variant={variant} skin={skin} fur={fur} quality={quality} />;
  }
  if (v === 'beak') return <BeakMouth {...shared} />;
  if (v === 'mandibles') return <MandiblesMouth {...shared} />;
  if (v === 'sucker' || v === 'lamprey') return <RingMouth {...shared} skin={skin} />;
  if (v === 'baleen') return <BaleenMouth {...shared} />;
  // proboscis · trunk
  return <ProbeMouth {...shared} />;
}
