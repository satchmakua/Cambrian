/**
 * Shareable genome strings (DESIGN §4.6).
 *
 *   encode(genome) → "CAM1:" + base64url( JSON(canonicalize(genome)) )
 *   decode("CAM1:…") → validate( JSON.parse( … ) )
 *
 * A randomly-seeded creature could be shared as just its seed, but an *evolved* one
 * has a mutated structure, so we serialize the whole (small) genome. `canonicalize`
 * sorts keys so the same creature always yields the same string. Decode validates the
 * version and the full shape, rejecting corrupt input gracefully.
 *
 * Deviation from DESIGN §4.6: no deflate step — genomes are tiny and keeping the
 * engine dependency-free (no pako / no async CompressionStream) is worth more than a
 * few hundred bytes. Revisit if strings ever get unwieldy.
 */
import { DEPTH_MAX, GENE_BOUNDS, clamp } from './bounds';
import {
  GENOME_VERSION,
  TEMPER_KEYS,
  WEB_MAX,
  type Genome,
  type Temper,
  type SegmentGene,
  type AppendageGene,
  type Symmetry,
  type Terminal,
  type PartKind,
  type CoveringType,
  type PatternType,
} from './genome';

export const SHARE_PREFIX = 'CAM2:'; // bumped for genome v2 (spherical aim + part kinds)

const SYMMETRIES: readonly Symmetry[] = ['bilateral', 'radial', 'none'];
const TERMINALS: readonly Terminal[] = [
  'none', 'foot', 'fin', 'claw', 'eye', 'mouth', 'pincer', 'paw', 'hoof', 'hand',
  'club', 'barb', 'ear', 'gill', 'crest', 'carapace', 'whisker',
];
const KINDS: readonly PartKind[] = [
  'leg', 'arm', 'wing', 'fin', 'tail', 'horn', 'spine', 'frill', 'antenna', 'tentacle', 'eyestalk', 'maw',
  'plate', 'ear', 'gill', 'crest', 'whisker',
];
const COVERING_TYPES: readonly CoveringType[] = ['skin', 'scales', 'fur', 'feathers', 'chitin', 'slime', 'plates', 'crystal'];
const PATTERN_TYPES: readonly PatternType[] = [
  'plain', 'stripes', 'bands', 'spots', 'ocelli', 'reticulate', 'mottle', 'gradient',
];

/**
 * Encodes a genome as a share string: `CAM2:` and the genome's canonical JSON, in base64url.
 *
 * @param g - The genome.
 * @returns The string.
 */
export function encodeGenome(g: Genome): string {
  return SHARE_PREFIX + toBase64Url(JSON.stringify(canonicalize(g)));
}

/**
 * Decodes a share string into a genome, checked gene by gene.
 *
 * @param input - The string.
 * @returns The genome.
 * @throws Error when the string lacks the `CAM2:` prefix, cannot be decoded, or holds no valid genome.
 */
export function decodeGenome(input: string): Genome {
  const s = input.trim();
  if (!s.startsWith(SHARE_PREFIX)) {
    throw new Error('Not a Cambrian v2 creature string (missing "CAM2:" prefix).');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fromBase64Url(s.slice(SHARE_PREFIX.length)));
  } catch {
    throw new Error('Corrupt creature string — could not decode.');
  }
  return validateGenome(parsed);
}

// --- canonical JSON (stable key order) --------------------------------------

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize); // preserve array order
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) out[k] = canonicalize(v);
    }
    return out;
  }
  return value;
}

// --- validation (reject corrupt input) --------------------------------------

/**
 * A genome from untrusted data (a parsed save file): checked field by field, or a readable error.
 *
 * @param o - The parsed data.
 * @returns The genome.
 */
export function checkGenome(o: unknown): Genome {
  return validateGenome(o);
}

// A creature string, a save or a World file is whatever someone typed, edited or damaged. Its SHAPE
// is checked (a wrong one is refused); its NUMBERS are brought inside the bounds every gene the game
// itself makes already keeps (bounds.ts) — so a file that says a body has a billion arms, minus five
// links or a taper of 1e300 grows the nearest legal creature instead of hanging the page, crashing
// the grower or filling a skeleton with NaN. A genome the game wrote is inside the bounds already and
// comes back exactly as it went out.
const S = GENE_BOUNDS.segment;
const A = GENE_BOUNDS.appendage;
const C = GENE_BOUNDS.covering;
const P = GENE_BOUNDS.palette;
/**
 * how deep a chain of `child` segments may be written (the grower stops at DEPTH_MAX; deeper ones
 * are dead weight, and a file a hundred thousand deep would overflow the stack just being read)
 */
const CHILD_DEPTH_MAX = DEPTH_MAX * 4;
/** appendage genes per segment that are read (the grower stops at its node cap long before) */
const APPENDAGES_READ_MAX = S.appendageCount[1] * 4;

function validateGenome(o: unknown): Genome {
  const g = obj(o, 'genome');
  if (g.version !== GENOME_VERSION) {
    throw new Error(`Unsupported creature version ${String(g.version)} (expected ${GENOME_VERSION}).`);
  }
  return {
    version: GENOME_VERSION,
    seed: u32(g.seed, 'seed'),
    symmetry: oneOf(g.symmetry, SYMMETRIES, 'symmetry'),
    radialCount: within(g.radialCount, GENE_BOUNDS.radialCount, 'radialCount'),
    // coherence is optional (M24); absent ⇒ fully coherent. Clamp anything present into [0,1].
    coherence: typeof g.coherence === 'number' && Number.isFinite(g.coherence) ? Math.min(1, Math.max(0, g.coherence)) : 1,
    covering: validateCovering(g.covering),
    palette: validatePalette(g.palette),
    body: validateSegment(g.body, 0),
    // (a temperament is optional, G4: absent stays absent, so a creature written before it comes back as it
    // went out; a tendency missing from one is 0)
    ...(g.temper === undefined ? {} : { temper: validateTemper(g.temper) }),
  };
}

function validateTemper(o: unknown): Temper {
  const t = obj(o, 'temper');
  const out = {} as Temper;
  for (const k of TEMPER_KEYS) out[k] = t[k] === undefined ? 0 : within(t[k], GENE_BOUNDS.temper, `temper.${k}`);
  return out;
}

function validateCovering(o: unknown): Genome['covering'] {
  const c = obj(o, 'covering');
  return {
    type: oneOf(c.type, COVERING_TYPES, 'covering.type'),
    pattern: oneOf(c.pattern, PATTERN_TYPES, 'covering.pattern'),
    patternScale: within(c.patternScale, C.patternScale, 'patternScale'),
    patternContrast: within(c.patternContrast, C.patternContrast, 'patternContrast'),
    sheen: within(c.sheen, C.sheen, 'sheen'),
  };
}

function validatePalette(o: unknown): Genome['palette'] {
  const p = obj(o, 'palette');
  // (hues wrap — a hue of 1.2 is a colour, not damage — so they are only kept finite and modest)
  return { hueA: within(p.hueA, HUE_READ, 'hueA'), hueB: within(p.hueB, HUE_READ, 'hueB'), sat: within(p.sat, P.sat, 'sat'), light: within(p.light, P.light, 'light') };
}
const HUE_READ: readonly [number, number] = [-64, 64];

function validateSegment(o: unknown, depth: number): SegmentGene {
  const s = obj(o, 'segment');
  const size = vec3(s.size, 'size');
  const curve = vec2(s.curve, 'curve');
  const seg: SegmentGene = {
    size: [clamp(size[0], S.size), clamp(size[1], S.size), clamp(size[2], S.size)],
    repeat: within(s.repeat, S.repeat, 'repeat'),
    taper: within(s.taper, S.taper, 'taper'),
    curve: [clamp(curve[0], S.curvePitch), clamp(curve[1], S.curveYaw)],
    appendages: arr(s.appendages, 'appendages').slice(0, APPENDAGES_READ_MAX).map(validateAppendage),
  };
  if (s.child !== undefined) {
    if (depth + 1 >= CHILD_DEPTH_MAX) fail('child');
    seg.child = validateSegment(s.child, depth + 1);
  }
  return seg;
}

function validateAppendage(o: unknown): AppendageGene {
  const a = obj(o, 'appendage');
  const curl = vec2(a.curl, 'curl');
  const out: AppendageGene = {
    kind: oneOf(a.kind, KINDS, 'kind'),
    style: within(a.style, A.style, 'style'),
    attachT: within(a.attachT, A.attachT, 'attachT'),
    attachAzimuth: within(a.attachAzimuth, A.attachAzimuth, 'attachAzimuth'),
    attachElevation: within(a.attachElevation, A.attachElevation, 'attachElevation'),
    roll: within(a.roll, A.roll, 'roll'),
    segments: within(a.segments, A.segments, 'segments'),
    length: within(a.length, A.length, 'length'),
    thickness: within(a.thickness, A.thickness, 'thickness'),
    taper: within(a.taper, A.taper, 'taper'),
    curl: [clamp(curl[0], A.curlPitch), clamp(curl[1], A.curlYaw)],
    terminal: oneOf(a.terminal, TERMINALS, 'terminal'),
    pair: bool(a.pair, 'pair'),
  };
  // (optional: only a part that has it carries it, so every older string decodes as it always did)
  if (a.radialPair !== undefined && bool(a.radialPair, 'radialPair')) out.radialPair = true;
  if (a.web !== undefined) {
    const w = within(a.web, [0, WEB_MAX], 'web');
    if (w > 0) out.web = w;
  }
  // (fin ↔ leg: likewise optional)
  if (a.form !== undefined) out.form = within(a.form, A.form, 'form');
  return out;
}

// --- small validators --------------------------------------------------------

function fail(field: string): never {
  throw new Error(`Corrupt creature string — bad "${field}".`);
}
function obj(v: unknown, field: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(field);
  return v as Record<string, unknown>;
}
function num(v: unknown, field: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(field);
  return v;
}
/**
 * A finite number, brought inside its gene's bounds.
 *
 * @param v - The value.
 * @param bounds - The gene's bounds.
 * @param field - The field's name, for the error.
 * @returns The number.
 */
function within(v: unknown, bounds: readonly [number, number], field: string): number {
  return clamp(num(v, field), bounds);
}
function u32(v: unknown, field: string): number {
  return num(v, field) >>> 0;
}
function bool(v: unknown, field: string): boolean {
  if (typeof v !== 'boolean') fail(field);
  return v;
}
function arr(v: unknown, field: string): unknown[] {
  if (!Array.isArray(v)) fail(field);
  return v;
}
function vec2(v: unknown, field: string): [number, number] {
  const a = arr(v, field);
  if (a.length !== 2) fail(field);
  return [num(a[0], field), num(a[1], field)];
}
function vec3(v: unknown, field: string): [number, number, number] {
  const a = arr(v, field);
  if (a.length !== 3) fail(field);
  return [num(a[0], field), num(a[1], field), num(a[2], field)];
}
function oneOf<T extends string>(v: unknown, allowed: readonly T[], field: string): T {
  if (typeof v !== 'string' || !allowed.includes(v as T)) fail(field);
  return v as T;
}

// --- UTF-8-safe base64url ----------------------------------------------------

/**
 * Writes text as base64url (UTF-8, no padding): safe in a link's fragment and in a chat message.
 *
 * @param s - The text.
 * @returns The text in base64url.
 */
export function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Reads base64url text back (UTF-8, with or without padding).
 *
 * @param s - The base64url text.
 * @returns The text it holds.
 * @throws DOMException when `s` is not base64url.
 */
export function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
