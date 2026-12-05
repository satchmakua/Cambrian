/**
 * The weekly challenge: one world and one goal a week, the same for every player that week, from the date
 * alone (no server). A challenge is a scenario played on a seed the week chooses (and, for a planet's
 * scenario, the planet its design and that seed make). How it went is a short RESULT CODE — the week, the
 * scenario, won or lost, the day it ended on, how many discoveries the world made — with a check on the end,
 * so two players can paste each other's and compare.
 *
 * A challenge is open to everyone, whatever their profile has unlocked: its discoveries earn double.
 */
import { mix32 } from '../engine/rng';
import { PLANET_PRESETS, type PlanetDesign } from '../sim/planetDesign';
import { scenarioById } from '../sim/scenarios';

/** A week's challenge: its week, its seed, and the scenario it is played as. */
export interface Challenge {
  /** "2026-W48" (the ISO week) */
  week: string;
  seed: number;
  scenario: string;
  planet?: PlanetDesign;
}

/** The weeks turn through these in order: a valley's three, then a planet's two. */
const ROTATION: readonly { scenario: string; planet?: string }[] = [
  { scenario: 'three-levels' },
  { scenario: 'across', planet: 'archipelago' },
  { scenario: 'take-wing' },
  { scenario: 'ice-cap', planet: 'earthlike' },
  { scenario: 'ice-age' },
];

export const WEEK = /^(\d{4})-W(\d{2})$/;

/**
 * The ISO 8601 week a date falls in ("2026-W48"), by the date in UTC.
 *
 * @param d - The date.
 * @returns The week.
 */
export function weekOf(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  // (the week's Thursday decides its year)
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const n = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(n).padStart(2, '0')}`;
}

/**
 * A word's hash: the week's seed and the result's check come from it.
 *
 * @param s - The word.
 * @returns The hash.
 */
const hashOf = (s: string) => mix32(...[...s].map((c) => c.charCodeAt(0)));

/**
 * The week's challenge (null: not a week).
 *
 * @param week - The week.
 * @returns The challenge, or null.
 */
export function challengeOf(week: string): Challenge | null {
  const m = WEEK.exec(week);
  if (!m) return null;
  const n = Number(m[1]) * 53 + Number(m[2]);
  const r = ROTATION[n % ROTATION.length];
  const planet = r.planet ? PLANET_PRESETS.find((p) => p.id === r.planet)?.design : undefined;
  // (a seed the new-game panel could show: five digits, never 0)
  const seed = (hashOf(`cambrian ${week}`) % 99999) + 1;
  return { week, seed, scenario: r.scenario, ...(planet ? { planet: { ...planet } } : {}) };
}

/**
 * This week's challenge.
 *
 * @param now - The date.
 * @returns The challenge.
 */
export function thisWeek(now = new Date()): Challenge {
  return challengeOf(weekOf(now))!;
}

/** A challenge's result: the week, the scenario, whether it was won and on which day, and what was found. */
export interface Result {
  week: string;
  scenario: string;
  won: boolean;
  day: number;
  found: number;
}

const check = (body: string) => (hashOf(body) % 46656).toString(36).toUpperCase().padStart(3, '0');

/**
 * "2026-W48 · three-levels · WON · day 1212 · 7 found · K3Q"
 *
 * @param r - The result.
 * @returns The code.
 */
export function resultCode(r: Result): string {
  const body = `${r.week}.${r.scenario}.${r.won ? 'W' : 'L'}.${r.day}.${r.found}`;
  return `${body}.${check(body)}`;
}

/**
 * A result code read back (null: mistyped, or not one).
 *
 * @param code - The code.
 * @returns The result, or null.
 */
export function readResult(code: string): Result | null {
  const parts = code.trim().split('.');
  if (parts.length !== 6) return null;
  const [week, scenario, wl, day, found, sum] = parts;
  if (!WEEK.test(week) || !scenarioById(scenario) || (wl !== 'W' && wl !== 'L') || !/^\d{1,7}$/.test(day) || !/^\d{1,3}$/.test(found)) return null;
  if (check(parts.slice(0, 5).join('.')) !== sum.toUpperCase()) return null;
  return { week, scenario, won: wl === 'W', day: Number(day), found: Number(found) };
}

/**
 * Who did better that week: a win beats a loss; between wins, the sooner; between losses, the later; and
 * between two that ended on the same day, the one with more discoveries.
 *
 * @param a - One result.
 * @param b - The other.
 * @returns 1 when `a` did better, -1 when `b` did, 0 for a tie.
 */
export function better(a: Result, b: Result): -1 | 0 | 1 {
  if (a.won !== b.won) return a.won ? 1 : -1;
  if (a.day !== b.day) return (a.won ? a.day < b.day : a.day > b.day) ? 1 : -1;
  return a.found === b.found ? 0 : a.found > b.found ? 1 : -1;
}
