/**
 * The player's profile: what is kept across games, not in any one save. The CODEX of the discoveries their
 * worlds have made (sim/discoveries.ts), the INSIGHT those discoveries earned, and what insight has opened:
 * kinds of animal to start from and breed toward, planets to play on, scenarios. A fresh profile starts with
 * the starter valley's ten kinds, the Earthlike planet and the first scenario; SANDBOX opens everything at
 * once, for a player who would rather just play.
 *
 * What a discovery earns: its full worth the first time it enters the codex, half (rounded up) each time
 * after, in another game. Doubled in a scenario or a weekly challenge; nothing while god mode is on (its
 * mutation and weather are the player's hand, not the world's evolution). A discovery is counted once, by its
 * world's seed, its id and the moment it was made: a game loaded back and played again counts nothing twice,
 * and neither does a valley replayed bit for bit from the same seed.
 *
 * It also keeps whether the player has had the guided first game (ui/guide.ts): offered to a fresh profile,
 * never again once it is finished or left.
 *
 * Kept in localStorage beside the settings (it is a few kilobytes), and exported and imported as a file from
 * the codex. Everything read back is checked field by field; what will not read starts a fresh profile.
 */
import { create } from 'zustand';
import type { Found } from '../sim/discoveries';
import { DISCOVERIES, discoveryById } from '../sim/discoveries';
import { better, readResult } from './challenge';
import { SESSION_KEY } from './saves';

export const PROFILE_KEY = 'cambrian.profile.v1';
export const PROFILE_FORMAT = 'cambrian-profile';

/** One discovery in the codex: when it was first made (the browser's clock), what it was, and how often. */
export interface CodexEntry {
  first: number;
  text: string;
  times: number;
}

/**
 * The player's profile: insight earned and spent, the codex, what is unlocked, the weekly results, and the
 * guided game's mark.
 */
export interface Profile {
  /** insight earned in all, and spent on unlocks */
  earned: number;
  spent: number;
  codex: Record<string, CodexEntry>;
  /** the discoveries already counted (countKey), the newest last */
  counted: string[];
  /** the unlocks bought (UNLOCKS' ids) */
  unlocked: string[];
  sandbox: boolean;
  /** the best result of each weekly challenge played (week → its result code) */
  results: Record<string, string>;
  /** the guided first game: still to be offered ('fresh'), or finished or left ('done') */
  guide: GuideMark;
}

/** Whether the guided first game is still to be offered. */
export type GuideMark = 'fresh' | 'done';

/**
 * A new player's profile.
 *
 * @returns The profile.
 */
export const emptyProfile = (): Profile => ({ earned: 0, spent: 0, codex: {}, counted: [], unlocked: [], sandbox: false, results: {}, guide: 'fresh' });

/** the most counted keys kept (the oldest let go: a game that old is not played back to the moment) */
const COUNTED_MAX = 2000;

/**
 * The insight a profile has to spend.
 *
 * @param p - The profile.
 * @returns The insight.
 */
export const insightOf = (p: Profile): number => p.earned - p.spent;

// --- unlocks -------------------------------------------------------------------------------------------

/** What an unlock opens: a kind, a planet, a scenario, or the sliders' far ends. */
export type UnlockKind = 'kind' | 'planet' | 'scenario' | 'extremes';

/** Something insight can buy: what it opens, and its price. */
export interface Unlock {
  id: string;
  kind: UnlockKind;
  /** the morphotype, planet preset or scenario it opens */
  ref: string;
  cost: number;
}

/** open from the start: the starter valley's kinds, the Earthlike planet, the first scenario */
export const FREE: Record<UnlockKind, readonly string[]> = {
  kind: ['rodent', 'ungulate', 'insectoid', 'bird', 'fish', 'cephalopod', 'anuran', 'otter', 'canid', 'felid'],
  planet: ['earthlike'],
  scenario: ['three-levels'],
  extremes: [],
};

const kinds = (cost: number, ids: string[]): Unlock[] => ids.map((ref) => ({ id: `kind:${ref}`, kind: 'kind', ref, cost }));

/** Everything that can be bought, cheapest first within each sort: the familiar kinds before the strange. */
export const UNLOCKS: readonly Unlock[] = [
  ...kinds(1, ['ursid', 'lizard', 'primate', 'mustelid', 'raptor', 'crab', 'chelonian', 'pinniped']),
  ...kinds(2, ['crocodilian', 'serpent', 'shark', 'arachnid', 'ratite', 'biped', 'starfish', 'urchin']),
  ...kinds(3, ['dragon', 'wyvern', 'horror', 'slime', 'chimera', 'arthro-alien', 'crystalline']),
  { id: 'planet:archipelago', kind: 'planet', ref: 'archipelago', cost: 2 },
  { id: 'planet:pangaea', kind: 'planet', ref: 'pangaea', cost: 2 },
  { id: 'planet:desert', kind: 'planet', ref: 'desert', cost: 3 },
  { id: 'planet:ice', kind: 'planet', ref: 'ice', cost: 3 },
  { id: 'planet:hothouse', kind: 'planet', ref: 'hothouse', cost: 3 },
  { id: 'planet:highlands', kind: 'planet', ref: 'highlands', cost: 3 },
  { id: 'extremes', kind: 'extremes', ref: 'extremes', cost: 3 },
  { id: 'scenario:take-wing', kind: 'scenario', ref: 'take-wing', cost: 2 },
  { id: 'scenario:ice-age', kind: 'scenario', ref: 'ice-age', cost: 2 },
  { id: 'scenario:across', kind: 'scenario', ref: 'across', cost: 3 },
  { id: 'scenario:ice-cap', kind: 'scenario', ref: 'ice-cap', cost: 3 },
];

/**
 * The unlock for a kind, planet or scenario.
 *
 * @param kind - What sort it is.
 * @param ref - Which one.
 * @returns The unlock, or undefined when nothing locks it.
 */
export function unlockOf(kind: UnlockKind, ref: string): Unlock | undefined {
  return UNLOCKS.find((u) => u.kind === kind && u.ref === ref);
}

/**
 * Is this kind / planet / scenario open to the player? (Anything not in the catalogue is: a kind a later
 * version adds is not locked away by an older profile.)
 *
 * @param p - The profile.
 * @param kind - What sort it is.
 * @param ref - Which one.
 * @returns True when it is open.
 */
export function isOpen(p: Profile, kind: UnlockKind, ref: string): boolean {
  if (p.sandbox || FREE[kind].includes(ref)) return true;
  const u = unlockOf(kind, ref);
  return !u || p.unlocked.includes(u.id);
}

/**
 * What a locked choice says of itself in a list: "dragon · 3 insight" (its name alone if open).
 *
 * @param p - The profile.
 * @param kind - What sort it is.
 * @param ref - Which one.
 * @param name - Its name.
 * @returns The name, with its price when locked.
 */
export function lockedName(p: Profile, kind: UnlockKind, ref: string, name = ref): string {
  if (isOpen(p, kind, ref)) return name;
  return `${name} · ${unlockOf(kind, ref)?.cost ?? 0} insight`;
}

/**
 * Until the far ends are bought, the planet designer's sliders reach only these (a preset already past
 * one keeps its own value: an ice world bought is an ice world).
 */
export const INNER_RANGES: Partial<Record<'land' | 'relief' | 'rugged' | 'temperature' | 'wetness' | 'tilt', { min: number; max: number }>> = {
  land: { min: 0.3, max: 0.7 },
  relief: { min: 10, max: 30 },
  rugged: { min: 0, max: 0.8 },
  temperature: { min: -0.5, max: 0.5 },
  wetness: { min: -0.5, max: 0.5 },
  tilt: { min: 0, max: 0.7 },
};

/**
 * Spend insight on an unlock (null: not enough, already open, or no such unlock).
 *
 * @param p - The profile.
 * @param id - The unlock's id.
 * @returns The changed profile, or null.
 */
export function buy(p: Profile, id: string): Profile | null {
  const u = UNLOCKS.find((x) => x.id === id);
  if (!u || p.unlocked.includes(id) || insightOf(p) < u.cost) return null;
  return { ...p, spent: p.spent + u.cost, unlocked: [...p.unlocked, id] };
}

// --- earning -------------------------------------------------------------------------------------------

/**
 * How a discovery is known again: its world's seed, its id, the moment it was made.
 *
 * @param seed - The world's seed.
 * @param f - The discovery.
 * @returns The key.
 */
export const countKey = (seed: number, f: Pick<Found, 'id' | 't'>): string => `${seed >>> 0}:${f.id}:${Math.round(f.t)}`;

/**
 * What counting a discovery did: the profile after it, the insight gained, and whether it is new to the
 * codex.
 */
export interface Earning {
  profile: Profile;
  /** insight gained (0 in god mode) */
  gained: number;
  /** new to the codex */
  first: boolean;
}

/**
 * Count a discovery a world has made into the profile (null: counted already, or not a discovery).
 *
 * @param p - The profile.
 * @param f - The discovery.
 * @param at - The world's seed, whether insight is doubled, whether god mode is on, and the time.
 * @returns The earning, or null.
 */
export function earn(p: Profile, f: Found, at: { seed: number; doubled: boolean; god: boolean; now: number }): Earning | null {
  const d = discoveryById(f.id);
  const key = countKey(at.seed, f);
  if (!d || p.counted.includes(key)) return null;
  const had = p.codex[f.id];
  const worth = had ? Math.ceil(d.insight / 2) : d.insight;
  const gained = at.god ? 0 : worth * (at.doubled ? 2 : 1);
  const counted = [...p.counted, key];
  return {
    profile: {
      ...p,
      earned: p.earned + gained,
      codex: { ...p.codex, [f.id]: had ? { ...had, times: had.times + 1 } : { first: at.now, text: f.text, times: 1 } },
      counted: counted.length > COUNTED_MAX ? counted.slice(counted.length - COUNTED_MAX) : counted,
    },
    gained,
    first: !had,
  };
}

// --- reading and writing -------------------------------------------------------------------------------

const num = (v: unknown, lo = 0, hi = 1e9): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : lo);

/**
 * A profile from anything read back: each field checked, what will not read left at its default. (One
 * written before the guide was, kept or exported, is a player's who has played already: theirs is done.)
 *
 * @param v - The value read.
 * @returns The profile.
 */
export function checkProfile(v: unknown): Profile {
  const out = emptyProfile();
  if (!v || typeof v !== 'object') return out;
  const o = v as Record<string, unknown>;
  out.guide = o.guide === 'fresh' ? 'fresh' : 'done';
  out.earned = num(o.earned);
  out.spent = Math.min(num(o.spent), out.earned);
  if (o.codex && typeof o.codex === 'object') {
    for (const [id, e] of Object.entries(o.codex as Record<string, unknown>)) {
      if (!discoveryById(id) || !e || typeof e !== 'object') continue;
      const x = e as Record<string, unknown>;
      out.codex[id] = { first: num(x.first, 0, 8.64e15), text: typeof x.text === 'string' ? x.text.slice(0, 200) : '', times: Math.max(1, num(x.times)) };
    }
  }
  if (Array.isArray(o.counted)) out.counted = o.counted.filter((k): k is string => typeof k === 'string' && k.length < 80).slice(-COUNTED_MAX);
  if (Array.isArray(o.unlocked)) out.unlocked = [...new Set(o.unlocked.filter((id): id is string => typeof id === 'string' && UNLOCKS.some((u) => u.id === id)))];
  out.sandbox = o.sandbox === true;
  if (o.results && typeof o.results === 'object') {
    for (const [week, code] of Object.entries(o.results as Record<string, unknown>)) {
      const r = typeof code === 'string' ? readResult(code) : null;
      if (r && r.week === week) out.results[week] = code as string;
    }
  }
  return out;
}

/**
 * Keep a challenge's result, if it is the week's best yet.
 *
 * @param p - The profile.
 * @param code - The result's code.
 * @returns The profile, with the result if it is the best.
 */
export function recordResult(p: Profile, code: string): Profile {
  const r = readResult(code);
  if (!r) return p;
  const had = p.results[r.week] ? readResult(p.results[r.week]) : null;
  if (had && better(r, had) <= 0) return p;
  return { ...p, results: { ...p.results, [r.week]: code } };
}

/**
 * The profile as a file of its own (the codex's export).
 *
 * @param p - The profile.
 * @returns The file's text.
 */
export function serializeProfile(p: Profile): string {
  return JSON.stringify({ format: PROFILE_FORMAT, v: 1, ...p });
}

/**
 * A profile file read back (a readable error on anything that is not one).
 *
 * @param text - The file's text.
 * @returns The profile.
 */
export function parseProfile(text: string): Profile {
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error('Not a profile — the file is not valid JSON.');
  }
  if (!o || typeof o !== 'object' || (o as { format?: unknown }).format !== PROFILE_FORMAT) throw new Error('Not a Cambrian profile.');
  return checkProfile(o);
}

/**
 * The codex's share made: discoveries in it, of all there are.
 *
 * @param p - The profile.
 * @returns How many are made, of how many.
 */
export function codexCount(p: Profile): { made: number; of: number } {
  return { made: DISCOVERIES.filter((d) => p.codex[d.id]).length, of: DISCOVERIES.length };
}

/**
 * The profile this browser keeps: `stored` (null: none kept), and whether it holds a game in progress. A
 * browser with no profile that has played already (a profile is kept only once something is earned, bought
 * or set) is a returning player's: the guided game is not for them.
 *
 * @param stored - The stored profile, or null.
 * @param played - Whether the browser holds a game in progress.
 * @returns The profile.
 */
export function profileFrom(stored: string | null, played: boolean): Profile {
  try {
    if (stored) return checkProfile(JSON.parse(stored));
  } catch {
    /* unreadable: a fresh profile */
  }
  return { ...emptyProfile(), guide: played ? 'done' : 'fresh' };
}

function load(): Profile {
  try {
    if (typeof localStorage !== 'undefined') return profileFrom(localStorage.getItem(PROFILE_KEY), localStorage.getItem(SESSION_KEY) !== null);
  } catch {
    /* storage blocked: a fresh profile */
  }
  return emptyProfile();
}

function keep(p: Profile): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    /* storage full or blocked: the profile lasts until the page closes */
  }
}

interface ProfileStore extends Profile {
  /** count a world's discoveries in (those not yet counted); what each earned, for the banner */
  earnFrom: (found: readonly Found[], at: { seed: number; doubled: boolean; god: boolean }) => (Earning & { found: Found })[];
  buy: (id: string) => boolean;
  setSandbox: (on: boolean) => void;
  record: (code: string) => void;
  replace: (p: Profile) => void;
  /** the guided first game finished or left ('done'), or to be offered again ('fresh') */
  setGuide: (mark: GuideMark) => void;
}

const current = (s: Profile): Profile => ({ earned: s.earned, spent: s.spent, codex: s.codex, counted: s.counted, unlocked: s.unlocked, sandbox: s.sandbox, results: s.results, guide: s.guide });

export const useProfile = create<ProfileStore>((set, get) => {
  const apply = (p: Profile) => {
    keep(p);
    set(p);
  };
  return {
    ...load(),
    earnFrom: (found, at) => {
      let p = current(get());
      const made: (Earning & { found: Found })[] = [];
      for (const f of found) {
        const e = earn(p, f, { ...at, now: Date.now() });
        if (!e) continue;
        p = e.profile;
        made.push({ ...e, found: f });
      }
      if (made.length) apply(p);
      return made;
    },
    buy: (id) => {
      const p = buy(current(get()), id);
      if (p) apply(p);
      return !!p;
    },
    setSandbox: (on) => apply({ ...current(get()), sandbox: on }),
    record: (code) => {
      const p = current(get());
      const q = recordResult(p, code);
      if (q !== p) apply(q);
    },
    replace: (p) => apply(checkProfile(p)),
    setGuide: (guide) => {
      if (get().guide !== guide) apply({ ...current(get()), guide });
    },
  };
});

/**
 * Is it open, by the profile as it stands now (outside React)?
 *
 * @param kind - What sort it is.
 * @param ref - Which one.
 * @returns True when it is open.
 */
export const openNow = (kind: UnlockKind, ref: string): boolean => isOpen(useProfile.getState(), kind, ref);
