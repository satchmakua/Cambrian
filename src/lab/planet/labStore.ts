/**
 * The planet lab's settings: the planet's size, relief and land, how many it may hold, how fast its time
 * runs, and the creature the camera follows. Read first from the URL, so a view can be shared or shot again:
 * ?lab=planet&r=300&relief=30&land=0.6&continents=0.45&rugged=0.5&temperature=0&wetness=0&cap=165&seed=7&speed=1
 *   &tilt=0.5&shelf=0.25&view=orbit|region|ground|low&follow=1&at=lon,lat
 */
import { create } from 'zustand';
import { CAPACITIES } from '../../sim/model';
import { PLANET_CAPS } from '../../sim/planetDesign';
import type { ViewName } from '../../world/planet/GlobeCamera';

/** The planet lab's settings: the planet's making, and the view. */
export interface LabState {
  /** the planet's radius (bu) */
  radius: number;
  /** the highest ground above the sea (bu) */
  relief: number;
  /** the share of the surface above the sea */
  land: number;
  /** a few great continents (0) … many smaller lands (1) */
  continents: number;
  /** gentle (0) … rugged (1) */
  rugged: number;
  /** colder (−1: an ice world) … warmer (1: a hothouse) */
  temperature: number;
  /** drier (−1) … wetter (1) */
  wetness: number;
  /** how far the axis leans (0: no seasons … 0.5: the Earth's … 1: harsh) */
  tilt: number;
  /** the shallow seas (0: coasts that drop to the deep … 1: wide shelves) */
  shelf: number;
  /** how many it may hold at once (the valley's three sizes) */
  cap: number;
  seed: number;
  /** how fast its time runs (0: stopped) */
  speed: number;
  /** the creature the camera follows, by id */
  follow: number | null;
  set: (p: Partial<Omit<LabState, 'set'>>) => void;
}

const Q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

function num(key: string, fallback: number, lo: number, hi: number): number {
  const v = Number(Q.get(key));
  return Q.has(key) && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}

// (it opens on the planet liked best on 2026-11-21: 250–400 bu across the middle, 30 bu of relief, 60% land)
export const useLab = create<LabState>()((set) => ({
  radius: num('r', 300, 40, 600),
  relief: num('relief', 30, 0, 40),
  land: num('land', 0.6, 0.1, 0.8),
  continents: num('continents', 0.45, 0, 1),
  rugged: num('rugged', 0.5, 0, 1),
  temperature: num('temperature', 0, -1, 1),
  wetness: num('wetness', 0, -1, 1),
  tilt: num('tilt', 0.5, 0, 1),
  shelf: num('shelf', 0.25, 0, 1),
  cap: ((c) => (PLANET_CAPS.includes(c) ? c : CAPACITIES[0]))(num('cap', CAPACITIES[0], 1, 10000)),
  seed: num('seed', 7, 0, 2 ** 31) >>> 0,
  speed: num('speed', 1, 0, 16),
  follow: null,
  set: (p) => set(p),
}));

/** the view the lab opens on */
export const START_VIEW: ViewName = ((v) => (v === 'region' || v === 'ground' || v === 'low' ? v : 'orbit'))(Q.get('view'));

/** ?at=lon,lat (degrees): open over that place, not the homeland (for shots of a planet's lakes and ranges) */
export const START_AT: [number, number, number] | null = ((v) => {
  const m = v?.split(',').map(Number);
  if (!m || m.length !== 2 || !m.every(Number.isFinite)) return null;
  const lon = (m[0] * Math.PI) / 180, lat = (m[1] * Math.PI) / 180;
  return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)];
})(Q.get('at'));

/** ?follow=1: open following the animal nearest the place the lab opens on */
export const START_FOLLOW = Q.get('follow') === '1';

/** ?days=…: run the world on this many days before showing it (a later hour, a world grown and spread) */
export const START_DAYS = num('days', 0, 0, 60);

/** ?jump=…: move the clock on this many days before showing it, without living them (to see a season) */
export const START_JUMP = num('jump', 0, 0, 1200);
