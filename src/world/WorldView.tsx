/**
 * The World screen — the ecosystem in 3D with a naturalist's HUD over it:
 *
 *   top bar     day & clock, play/pause and time-warp, release controls, back to breeding
 *   left        the census: every living species (colour, diet, count) + a population chart
 *   right       the selected creature: what it is doing, its needs (energy / health / fatigue /
 *               age), its traits as read off its body, and buttons to follow it with the camera or
 *               take it home to the breeder
 *   bottom      the field journal: births, kills, starvation, speciation, extinction as they happen
 */
import { type ReactElement, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type { Genome } from '../engine/genome';
import { WorldScene, captureStill } from './WorldScene';
import { PlanetScene } from './planet/PlanetScene';
import { usePanel } from './usePanel';
import { TreeOfLife } from './TreeOfLife';
import { SpeciesCard } from './SpeciesCard';
import { ShareCard } from './ShareCard';
import { useWorldUi, getWorld, populate, starterCast, strangerGenome, bumpVersion, changed, autosave, downloadWorld, isPlanet, readyWorld, simRate, worldSetup, type Snapshot } from './worldStore';
import { DAY_LENGTH, YEAR_DAYS, bredFromHere, dayNumber, liveCount, release, speciesById, stepWorld, type Creature, type HistorySample, type World } from '../sim/world';
import { temperOf, temperWords } from '../sim/temper';
import { genomeOfMorphotype } from '../engine/random';
import { MUTATION_DIAL, bloom, cull, forceWeather, glut, heal, makeBreed, setGodMode, setImmigration, setMutation, smite } from '../sim/god';
import { inAdoptedLine } from '../sim/evolution';
import { setRain, setSea, setWarmth, startEvent } from '../sim/levers';
import { howItDiffers } from '../sim/lineage';
import { usePortrait } from '../viewer/portrait';
import type { MouthVariant } from '../viewer/partStyles';
import { DrawnWhole, KeepPrograms, WarmShaders } from '../viewer/programs';
import { MeasureFrames } from '../viewer/FramePace';
import { WORLD_SMOOTH_MS, type StageStatus } from '../viewer/pace';
import { NARRATOR, sentence } from './narrator';
import { droughtOf, spell, weatherAt } from '../sim/weather';
import { dprOf, useQuality, useSettings } from '../ui/settings';
import { useStore } from '../ui/store';
import { useProfile } from '../ui/profile';
import { holdsRelease, useGuide } from '../ui/guide';
import { resultCode } from '../ui/challenge';
import { discoveryById } from '../sim/discoveries';
import { spreadFrom } from '../sim/ranges';
import { ChronicleMoments, MomentCard, useLiveMoments } from './Moments';
import { REPLAY } from './planet/Ranges';
import { askView } from './planet/GlobeCamera';
import { Icon, type IconName } from '../ui/menu/icons';

const SPEEDS = [1, 4, 16, 48];

/** Passing time: the spans offered at a click, and how much of each unit may be asked for (a century) */
type PassUnit = 'days' | 'seasons' | 'years';
const UNIT_DAYS: Record<PassUnit, number> = { days: 1, seasons: 3, years: YEAR_DAYS };
const PASS_MAX: Record<PassUnit, number> = { days: 100 * YEAR_DAYS, seasons: 400, years: 100 };
/** the shortest pass offered at the fast step: a year (shorter ones are quick at full detail anyway) */
const FAST_FROM = YEAR_DAYS * DAY_LENGTH;
const PASS_PICKS: { n: number; unit: PassUnit; label: string }[] = [
  { n: 1, unit: 'days', label: 'a day' },
  { n: 1, unit: 'seasons', label: 'a season' },
  { n: 1, unit: 'years', label: 'a year' },
  { n: 10, unit: 'years', label: '10 years' },
  { n: 100, unit: 'years', label: 'a century' },
];

/**
 * "40 seconds", "3 minutes", "2 hours" — how long something takes here, roughly
 *
 * @param s - The length, in seconds.
 */
function realWords(s: number): string {
  if (s < 50) return `${Math.max(5, Math.round(s / 5) * 5)} seconds`;
  if (s < 3000) return `${Math.max(1, Math.round(s / 60))} minute${Math.round(s / 60) === 1 ? '' : 's'}`;
  const h = s / 3600;
  return h < 1.75 ? 'an hour' : `${h < 10 ? h.toFixed(1).replace(/\.0$/, '') : Math.round(h)} hours`;
}
let DEV_WARMED = false;
let DEV_CROWDED = false;

const ACTION_LABEL: Record<string, string> = {
  wander: 'wandering',
  graze: 'grazing',
  forage: 'eating fruit',
  scavenge: 'going for a carcass',
  filter: 'filter-feeding',
  hunt: 'hunting',
  flee: 'fleeing!',
  sleep: 'asleep',
  mate: 'courting',
  eat: 'feeding on a kill',
};

function clock(phase: number): string {
  // phase 0 = dawn (6:00), 0.25 = noon, 0.5 = dusk (18:00)
  const hours = (6 + phase * 24) % 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Each mouth style as the creature card names it (the grazing one is called "herbivore" in the code). */
const MOUTH_WORD: Record<MouthVariant, string> = {
  herbivore: 'grazing mouth', maw: 'toothed maw', fanged: 'fangs', beak: 'beak', mandibles: 'mandibles',
  sucker: 'sucker', lamprey: 'rasping rings', baleen: 'baleen', proboscis: 'proboscis', trunk: 'trunk',
};

/**
 * "a rodent", "an ungulate"
 *
 * @param name - The name.
 */
function an(name: string): string {
  return (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + name;
}

/**
 * The lower-third line for documentary mode: what the subject is doing, and to whom.
 *
 * @param c - The selected creature.
 */
function narrate(c: NonNullable<Snapshot['selected']>): string {
  const a = c.about;
  if (c.raiding) return a ? `raids ${an(a)} nest` : 'raids a nest';
  if (c.nesting && (c.action === 'wander' || c.action === 'sleep')) return c.action === 'sleep' ? 'sleeps beside its eggs' : 'keeps watch over its nest';
  switch (c.action) {
    case 'hunt':
      return a ? `stalks ${an(a)}${c.flying ? ' from the air' : ''}` : 'is on the hunt';
    case 'flee':
      return a ? `bolts from ${an(a)}${c.flying ? ', taking to the air' : ''}` : 'runs for its life';
    case 'mate':
      return 'courts a mate';
    case 'eat':
      return a ? `feeds on the ${a} it brought down` : 'feeds on its kill';
    case 'scavenge':
      return a ? `goes for ${an(a)} carcass` : 'scavenges';
    case 'sleep':
      return 'sleeps';
    case 'graze':
      return 'grazes the meadow';
    case 'forage':
      return c.flying ? 'flies in to a fruiting bush' : 'strips a bush of fruit';
    case 'filter':
      return 'sieves the shallows';
    default:
      return c.flying ? 'is on the wing' : c.adult ? 'roams' : 'keeps close to its parent';
  }
}

function hueCss(h: number, l = 58): string {
  return `hsl(${Math.round(h * 360)} 62% ${l}%)`;
}

function PopulationChart({ history, species }: { history: HistorySample[]; species: Snapshot['species'] }) {
  const W = 260, H = 92;
  const paths = useMemo(() => {
    if (history.length < 2) return [];
    const ids = species.slice(0, 8).map((s) => s.id);
    let max = 4;
    for (const h of history) for (const id of ids) max = Math.max(max, h.pops[id] ?? 0);
    const t0 = history[0].t, t1 = history[history.length - 1].t || t0 + 1;
    return ids.map((id) => {
      const sp = species.find((s) => s.id === id)!;
      const d = history
        .map((h, i) => {
          const x = ((h.t - t0) / Math.max(1, t1 - t0)) * W;
          const y = H - ((h.pops[id] ?? 0) / max) * (H - 4) - 2;
          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join('');
      return { id, d, color: hueCss(sp.hue) };
    });
  }, [history, species]);
  return (
    <svg className="pop-chart" viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
      {paths.map((p) => (
        <path key={p.id} d={p.d} fill="none" stroke={p.color} strokeWidth={1.6} strokeLinejoin="round" />
      ))}
    </svg>
  );
}

function Bar({ label, v, color }: { label: string; v: number; color: string }) {
  return (
    <div className="need">
      <span>{label}</span>
      <span className="need-bar">
        <i style={{ width: `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`, background: color }} />
      </span>
    </div>
  );
}

/**
 * The world's screen: the scene, the HUD, the panels and cards, the clock, the god-mode tools and the
 * chronicle.
 */
export function WorldView({ founder, lineageRoot = null, onExit, onAdopt, onMenu, onStatus }: { founder: Genome; lineageRoot?: Genome | null; onExit: () => void; onAdopt: (g: Genome) => void; onMenu?: () => void; onStatus?: (s: StageStatus) => void }): ReactElement {
  const running = useWorldUi((s) => s.running);
  const speed = useWorldUi((s) => s.speed);
  const follow = useWorldUi((s) => s.follow);
  const snap = useWorldUi((s) => s.snapshot);
  const emotes = useWorldUi((s) => s.emotes);
  const documentary = useWorldUi((s) => s.documentary);
  const sound = useWorldUi((s) => s.sound);
  // (dev: ?tree=1 opens it, for inspection screenshots)
  const [showTree, setShowTree] = useState(() => import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('tree') === '1');
  const narration = useWorldUi((s) => s.narration);
  const panel = useWorldUi((s) => s.panel);
  const { setRunning, setSpeed, setFollow, setEmotes, setDocumentary, setNarration, setSound, select, pick, setPanel, reset, open, releaseGenome, refresh, fastForward, stopFastForward, dismissChronicle, takeHome, clone, boost, setPlacing, godAct } = useWorldUi.getState();
  const god = snap?.god ?? null;
  // a god-mode act on the selected creature
  const onSel = (act: (w: World, c: Creature) => boolean) => {
    const id = useWorldUi.getState().selected;
    godAct((w) => {
      const c = w.creatures.find((x) => x.id === id);
      return !!c && act(w, c);
    });
  };
  const placing = useWorldUi((s) => s.placing);
  // the release card: how many of the creature being bred to let go, and where
  const [releasing, setReleasing] = useState(false);
  const [releaseN, setReleaseN] = useState(6);
  // (the species the breeder's line was bred from, if its first creature was taken home from here: read again
  // on every snapshot, the world being the store's)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const bredFrom = useMemo(() => (lineageRoot ? bredFromHere(getWorld(), lineageRoot) : null), [lineageRoot, snap?.time]);
  // (the guided game's release made: its card has done its work)
  const guideStep = useGuide((s) => s.run?.step);
  useEffect(() => {
    if (guideStep === 'hunter') setReleasing(false);
  }, [guideStep]);
  // (a count changed while placing applies to the next click; leaving the valley ends the placing)
  useEffect(() => {
    const p = useWorldUi.getState().placing;
    if (p && p.kind === 'release' && p.count !== releaseN) setPlacing({ ...p, count: releaseN });
  }, [releaseN, setPlacing]);
  useEffect(() => () => setPlacing(null), [setPlacing]);
  const ff = useWorldUi((s) => s.ff);
  const chron = useWorldUi((s) => s.chronicle);
  // passing time: the card that asks how much, and its amount
  const [passOpen, setPassOpen] = useState(false);
  const [passN, setPassN] = useState(1);
  const [passUnit, setPassUnit] = useState<PassUnit>('years');
  const passSeconds = Math.max(1, Math.min(PASS_MAX[passUnit], Math.floor(passN) || 1)) * UNIT_DAYS[passUnit] * DAY_LENGTH;
  // …at full detail, or (for a year and more) fast: four times as coarse a step (sim/fastForward.ts FAST_STEP)
  const [passFast, setPassFast] = useState(false);
  const fastOffered = passSeconds >= FAST_FROM;
  const fast = fastOffered && passFast;
  const fullRate = passOpen ? simRate(false) : null;
  const fastRate = passOpen && fastOffered ? simRate(true) : null;
  const pass = () => {
    setPassOpen(false);
    fastForward(passSeconds, spanWords(passSeconds).toLowerCase(), fast);
  };
  const fileRef = useRef<HTMLInputElement>(null);
  const quality = useQuality();
  // (the scene holds still while the game menu is over it — nothing steps — and is drawn again only
  // when something asks: the window changing size, an option changed in the menu's own Settings.
  // Switched off outright it kept nothing: resizing a canvas clears it, and the valley behind the
  // menu went blank on entering full screen or changing the resolution.)
  const menuOpen = useStore((s) => s.menuOpen);
  const hints = useSettings((s) => s.gameplay.hints);
  // the camera hint, taken off once it has faded, so that a goal stood over it settles back down (shown
  // afresh when the hints are switched back on)
  const [hintGone, setHintGone] = useState(false);
  useEffect(() => setHintGone(false), [hints]);
  const autosaveMinutes = useSettings((s) => s.gameplay.autosaveMinutes);
  const [warm, setWarm] = useState(false);
  // For the loading screen: a frame drawn whole (no draw held back for a shader still building), then
  // the frame rate measured — and, where it is under WORLD_SMOOTH_MS, the graphics lowered once, if the
  // game may, and the frame rate measured again at the new ones.
  const [whole, setWhole] = useState(false);
  const [rate, setRate] = useState<{ tries: number; ms: number | null }>({ tries: 0, ms: null });
  const [lowered, setLowered] = useState(false);
  const onRate = (ms: number) => {
    if (rate.tries === 0 && ms > WORLD_SMOOTH_MS && useSettings.getState().autoLower('slow')) {
      setLowered(true);
      setRate({ tries: 1, ms: null });
    } else setRate({ tries: rate.tries + 1, ms });
  };
  const step: StageStatus['step'] = !warm || !whole ? 'shaders' : rate.ms === null ? 'measuring' : 'ready';
  const slow = rate.ms !== null && rate.ms > WORLD_SMOOTH_MS;
  const status = useMemo<StageStatus>(() => ({ step, still: false, lowered, slow }), [step, lowered, slow]);
  const told = useRef(onStatus);
  told.current = onStatus;
  useEffect(() => {
    told.current?.(status);
  }, [status]);
  // the species card open beside the census (null: none)
  const [card, setCard] = useState<number | null>(null);
  // the share card: the world as a link, a postcard, a clip
  const [sharing, setSharing] = useState(false);
  // (a new or loaded world numbers its species afresh: an open card would show a stranger)
  const epoch = useWorldUi((s) => s.epoch);
  useEffect(() => setCard(null), [epoch]);
  useEffect(() => setSharing(false), [epoch]);
  // a valley or a planet (each world put in place remounts this screen, with its epoch)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const planet = useMemo(() => isPlanet(getWorld()), [epoch]);
  // (what the words on the bar call it)
  const home = planet ? 'world' : 'valley';
  // on a planet: where each species lives, drawn on the globe (planet/Ranges.tsx), and its spread replayed
  const ranges = useWorldUi((s) => s.ranges);
  const rangeOf = useWorldUi((s) => s.rangeOf);
  const replay = useWorldUi((s) => s.replay);
  /**
   * Replay a species' spread (or, `id` null, every species' over the last century) on the globe.
   *
   * @param id - The species' id, or null for every species.
   */
  const replaySpread = (id: number | null) => {
    const w = getWorld();
    const sp = id !== null ? speciesById(w, id) : undefined;
    const first = id !== null ? sp?.spread?.[0]?.t ?? null : spreadFrom(w);
    const to = sp?.extinctAt ?? w.time;
    const from = first === null ? to : Math.max(first, to - 100 * YEAR_DAYS * DAY_LENGTH);
    if (to - from < DAY_LENGTH * 2) {
      setNotice(`No spread to replay yet: ${id !== null ? 'its' : 'each species’'} range is kept twice a year`);
      return;
    }
    const ui = useWorldUi.getState();
    ui.setRangeOf(id);
    ui.setReplay({ from, to, species: id });
    seeFromAbove(id);
  };
  /**
   * The camera let go and up to orbit (over where a species lives, if one is given): ranges are seen from
   * above.
   *
   * @param id - The species' id, or null.
   */
  const seeFromAbove = (id: number | null) => {
    const ui = useWorldUi.getState();
    if (ui.follow) ui.setFollow(false);
    const at = id !== null ? speciesById(getWorld(), id)?.range : undefined;
    const r = at ? Math.hypot(at.x, at.y ?? 0, at.z) : 0;
    askView('orbit', at && r > 0 ? [at.x / r, (at.y ?? 0) / r, at.z / r] : null);
  };
  const followOne = (id: number) => {
    const c = getWorld().creatures.find((x) => x.species === id && x.alive);
    if (c) {
      pick(c.id);
      setFollow(true);
    }
  };
  // The selected creature's living kin, in a fixed order: ‹ and › (or the , and . keys) step through
  // them. Stepping by hand is browsing, so the documentary's director stands aside.
  const kinOf = (speciesId: number) => getWorld().creatures.filter((x) => x.alive && x.species === speciesId).sort((a, b) => a.id - b.id);
  const stepKin = (d: number) => {
    const cur = useWorldUi.getState().selected;
    const me = cur === null ? undefined : getWorld().creatures.find((x) => x.id === cur);
    if (!me) return;
    const kin = kinOf(me.species);
    if (kin.length === 0) return;
    const i = kin.findIndex((x) => x.id === me.id);
    const at = i < 0 ? (d > 0 ? -1 : 0) : i; // (it died: step on from where it stood)
    const next = kin[(at + d + kin.length) % kin.length];
    if (next.id === me.id) return;
    if (useWorldUi.getState().documentary) setDocumentary(false);
    pick(next.id);
  };
  // the bar's height, for the panels under it: on a narrow window its groups wrap onto a second row,
  // and a panel pinned 60 px down sat over it
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const r = root.current, h = bar.current;
    if (!r || !h || typeof ResizeObserver === 'undefined') return;
    const fit = () => r.style.setProperty('--bar-h', `${Math.ceil(h.getBoundingClientRect().height)}px`);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(h);
    return () => ro.disconnect();
  }, []);
  const [ownNotice, setNotice] = useState<string | null>(null);
  const storeNotice = useWorldUi((s) => s.notice);
  const notice = ownNotice ?? storeNotice;
  useEffect(() => {
    if (!storeNotice) return;
    const t = setTimeout(() => useWorldUi.getState().notify(null), 4000);
    return () => clearTimeout(t);
  }, [storeNotice]);
  const photo = useWorldUi((s) => s.photo);
  // the overlays: all shown or none (H), and the census and the creature's panel each moved and folded at will
  const hud = useWorldUi((s) => s.hud);
  const censusP = usePanel('census');
  const critterP = usePanel('critter');
  // news of an adopted line: a split, a renaming, an extinction — each said for a while, with a way to it
  const [lineNews, setLineNews] = useState<{ key: string; text: string; id: number }[]>([]);
  const seenNews = useRef<string | null>(null);
  useEffect(() => {
    const evs = snap?.events;
    if (!evs || evs.length === 0) return;
    const keyOf = (e: { t: number; text: string }) => `${e.t}:${e.text}`;
    const lastKey = keyOf(evs[evs.length - 1]);
    if (seenNews.current === null) {
      seenNews.current = lastKey; // (what was already in the journal when the valley opened is old news)
      return;
    }
    if (lastKey === seenNews.current) return;
    let from = evs.length - 1;
    while (from >= 0 && keyOf(evs[from]) !== seenNews.current) from--;
    seenNews.current = lastKey;
    const w = getWorld();
    const fresh = evs.slice(from + 1).filter((e) => (e.kind === 'speciation' || e.kind === 'extinction') && e.species !== undefined && inAdoptedLine(w, e.species));
    if (fresh.length === 0) return;
    setLineNews((l) => [...l, ...fresh.map((e) => ({ key: keyOf(e), text: e.text, id: e.species! }))].slice(-3));
  }, [snap?.events]);
  useEffect(() => {
    if (lineNews.length === 0) return;
    const t = setTimeout(() => setLineNews((l) => l.slice(1)), 12000);
    return () => clearTimeout(t);
  }, [lineNews]);
  // moments (Moments.tsx): a split, a new name, a discovery or the end of a line, each stopped for as it comes
  const { moment, next: nextMoment, holds: holdsMoment } = useLiveMoments(snap?.time, epoch);
  // (what a discovery shown as a moment earned the codex, by the moment's key)
  const momentGains = useRef(new Map<string, string>());
  // discoveries: each the world makes is counted into the player's codex (once: see ui/profile.ts) and said
  // for a while — those made in the last day or two one by one (as moments, where they are shown), any older
  // (a pass of time, a save opened that this browser never saw) in one line together
  const [foundNews, setFoundNews] = useState<{ key: string; title: string; text: string; gained: number; first: boolean; id?: number }[]>([]);
  const foundSeen = useRef(-1);
  useEffect(() => {
    const found = snap?.found;
    if (!found || found.length === foundSeen.current) return;
    foundSeen.current = found.length;
    const w = getWorld();
    const setup = worldSetup();
    const made = useProfile.getState().earnFrom(found, { seed: w.seed, doubled: !!setup.scenario || !!setup.challenge, god: w.god.on });
    if (made.length === 0) return;
    const gainWords = (m: (typeof made)[number]) => `${m.gained > 0 ? `+${m.gained} insight` : ''}${m.first ? `${m.gained > 0 ? ' · ' : ''}new to your codex` : ''}`;
    const asMoment = (m: (typeof made)[number]) => {
      const key = `discovery:${m.found.id}:${m.found.t}`;
      if (!holdsMoment(key)) return false;
      momentGains.current.set(key, gainWords(m));
      return true;
    };
    const recent = made.filter((m) => m.found.t >= w.time - 2 * DAY_LENGTH && !asMoment(m));
    const older = made.filter((m) => m.found.t < w.time - 2 * DAY_LENGTH);
    const news = recent.map((m) => ({ key: `${m.found.id}:${m.found.t}`, title: discoveryById(m.found.id)?.title ?? m.found.id, text: m.found.text, gained: m.gained, first: m.first, id: m.found.species }));
    if (older.length) news.unshift({ key: `older:${w.time}`, title: older.length === 1 ? discoveryById(older[0].found.id)?.title ?? 'A discovery' : `${older.length} discoveries`, text: older.length === 1 ? older[0].found.text : someOf(older.map((m) => discoveryById(m.found.id)?.title ?? m.found.id)), gained: older.reduce((n, m) => n + m.gained, 0), first: older.some((m) => m.first), id: undefined });
    setFoundNews((l) => [...l, ...news].slice(-3));
  }, [snap?.found, holdsMoment]);
  useEffect(() => {
    if (foundNews.length === 0) return;
    const t = setTimeout(() => setFoundNews((l) => l.slice(1)), 15000);
    return () => clearTimeout(t);
  }, [foundNews]);
  // a weekly challenge's result, once its goal is won or lost: a code to compare, kept in the profile
  // (read from the store again when the world is replaced)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const challenge = useMemo(() => worldSetup().challenge ?? null, [epoch]);
  const result = useMemo(() => {
    const sc = snap?.scenario;
    if (!challenge || !sc || sc.status === 'going') return null;
    const w = getWorld();
    // (the day it was decided: the journal says when, while it still holds the line)
    const told = [...w.events].reverse().find((e) => e.kind === 'goal');
    return resultCode({ week: challenge, scenario: w.scenario!.id, won: sc.status === 'won', day: dayNumber(told?.t ?? w.time), found: snap.found.length });
    // (made once, when the goal is decided: the discoveries counted are those made by then, and a later one
    // must not change a code already recorded)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challenge, snap?.scenario?.status]);
  useEffect(() => {
    if (result) useProfile.getState().record(result);
  }, [result]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);
  const openFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const text = await f.text();
      await readyWorld(worldSetup(), text); // (a planet's ground, baked off the page first)
      open(text);
      setNotice(`Opened ${f.name}`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'That file is not a saved world.');
    }
  };

  // the world is kept in the browser: every so often (a setting), and whenever the page is hidden or left
  useEffect(() => {
    const t = autosaveMinutes > 0 ? setInterval(autosave, autosaveMinutes * 60_000) : undefined;
    const hide = () => document.visibilityState === 'hidden' && autosave();
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', autosave);
    return () => {
      if (t !== undefined) clearInterval(t);
      autosave();
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', autosave);
    };
  }, [autosaveMinutes]);

  // Space stops and starts time (not while typing, nor while a button has the focus — Space presses it);
  // I shows or hides the creature panel; , and . step to the previous or next one of its species
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (useStore.getState().menuOpen) return; // (the menu is up: time is stopped, and stays stopped)
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.code === 'Space') {
        if (e.repeat || t?.tagName === 'BUTTON') return;
        e.preventDefault();
        setRunning(!useWorldUi.getState().running);
      } else if (e.code === 'KeyI' && !e.repeat) {
        const ui = useWorldUi.getState();
        if (ui.selected === null) setNotice('Click a creature to open its panel');
        else setPanel(!ui.panel);
      } else if (e.code === 'Comma' || e.code === 'Period') {
        stepKin(e.code === 'Comma' ? -1 : 1);
      } else if (e.code === 'KeyH' && !e.repeat) {
        useWorldUi.getState().setHud(!useWorldUi.getState().hud);
      } else if (e.code === 'KeyP' && !e.repeat) {
        useWorldUi.getState().setPhoto(!useWorldUi.getState().photo);
      } else if (e.code === 'KeyS' && !e.repeat && useWorldUi.getState().photo) {
        e.preventDefault();
        saveStill();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // first visit: populate the starter ecosystem (+ the breeder's creature)
  useEffect(() => {
    // Dev/headless: ?crowd=N opens a valley with room for N, filled to the brim with the starter cast's
    // kinds (to measure what a crowded valley costs to draw)
    const crowd = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('crowd') ?? 0) : 0;
    if (crowd > 0 && !DEV_CROWDED) {
      DEV_CROWDED = true;
      reset(1, null, crowd);
      const cw = getWorld();
      const kinds = starterCast('standard');
      for (let i = 0; liveCount(cw) < crowd && i < 400; i++) release(cw, genomeOfMorphotype((cw.seed * 97 + (i % kinds.length) * 13) >>> 0, kinds[i % kinds.length][0]), 6, undefined, kinds[i % kinds.length][0]);
      bumpVersion();
    }
    const w = getWorld();
    if (w.creatures.length === 0 && w.species.length === 0) {
      // (in the guided game the player lets their creature in: it is a step of the guide's)
      populate(w, holdsRelease(useGuide.getState().run, worldSetup().worldSeed) ? null : founder);
    }
    // Dev/headless: ?warm=SECONDS fast-forwards the sim; ?follow=KIND selects + follows the first
    // creature whose species name contains KIND (or any, with follow=1; one in flight, with
    // follow=aloft) — for inspection screenshots.
    if (import.meta.env.DEV) {
      const q = new URLSearchParams(location.search);
      // (once per page: StrictMode runs this effect twice in dev, which doubled the warm-up)
      const warm = DEV_WARMED ? 0 : Number(q.get('warm') ?? 0);
      DEV_WARMED = true;
      for (let i = 0; i < warm * 20; i++) stepWorld(w);
      const f = q.get('follow');
      // follow=aloft: the first creature on the wing; follow=courting / stalking / nesting / young: run
      // on (up to ten minutes) until a pair is mid-display, a hunter is creeping up on something, a
      // clutch is laid, or a youngster is out with its parent
      const wanted: Record<string, (x: (typeof w.creatures)[number]) => boolean> = {
        aloft: (x) => x.alt > 1,
        courting: (x) => x.action === 'mate' && x.courtT > 1.2,
        stalking: (x) => x.action === 'hunt' && x.chaseT <= 0 && x.alt <= 0.1,
        nesting: (x) => w.eggs.some((e) => e.mother === x.id && !e.water),
        // a youngster still in its baby proportions, on land, near a parent
        young: (x) => x.age < x.traits.maturity * 0.4 && x.alt <= 0.1 && x.traits.habitat !== 'water' && w.creatures.some((m) => m.id === x.parent && m.alive),
      };
      const special = f ? wanted[f] : undefined;
      if (special && f !== 'aloft') for (let i = 0; i < 12000 && !w.creatures.some(special); i++) stepWorld(w);
      if (f) {
        const sp = special ? undefined : w.species.find((x) => f === '1' || x.name.includes(f) || x.kind.includes(f));
        const c = w.creatures.find((x) => (special ? special(x) : sp ? x.species === sp.id : true));
        if (c) {
          select(c.id);
          setFollow(true);
        }
      }
      // wx=rain|snow: jump the clock to the middle of the next such spell (to inspect the weather)
      const wx = q.get('wx');
      if (wx === 'rain' || wx === 'snow') {
        for (let k = Math.floor(w.time / spell()); k < 2000; k++) {
          const sky = weatherAt(w.seed, (k + 0.5) * spell());
          if (k % 2 === 0 && sky.rain > 0.5 && sky.snow === (wx === 'snow')) { // (an even spell is centred on noon)
            w.time = (k + 0.5) * spell();
            break;
          }
        }
      }
      // dry=1: jump the clock to the middle of the valley's first dry year (to inspect a drought)
      if (q.get('dry') === '1') {
        const year = DAY_LENGTH * YEAR_DAYS;
        for (let y = 1; y < 64; y++) {
          if (droughtOf(w.seed, (y + 0.5) * year) > 0) {
            w.time = (y + 0.45) * year;
            break;
          }
        }
      }
      if (q.get('paused') === '1') setRunning(false);
      if (q.get('doc') === '1') setDocumentary(true);
      changed(); // (the valley was run on, or its clock moved, here: whoever steps it goes on from this)
      bumpVersion();
    }
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sel = snap?.selected ?? null;
  const kin = sel ? kinOf(sel.speciesId) : [];
  const kinAt = sel ? kin.findIndex((x) => x.id === sel.id) : -1;
  return (
    <div className={`world${planet ? ' on-planet' : ''}${placing ? ' placing' : ''}${photo ? ' photo' : ''}${ff ? ' passing' : ''}${hud ? '' : ' bare'}`} ref={root}>
      {/* the scene mounts paused while its shaders compile (in parallel, where the browser can), then runs */}
      <Canvas className="world-canvas" frameloop={!warm ? 'never' : menuOpen ? 'demand' : 'always'} shadows={quality.shadows && !planet} dpr={dprOf(quality, 1.75)} camera={planet ? { position: [0, 0, 1000], fov: 45, near: 0.1, far: 20000 } : { position: [40, 38, 70], fov: 45, near: 0.2, far: 1200 }} gl={{ preserveDrawingBuffer: import.meta.env.DEV }}>
        <KeepPrograms />
        <DrawnWhole onChange={setWhole} />
        {!warm && <WarmShaders onReady={() => setWarm(true)} />}
        {/* (a measurement of its own for each try: the one after a lowering starts from nothing) */}
        <MeasureFrames key={rate.tries} run={warm && whole && rate.ms === null && !menuOpen} onDone={onRate} />
        {planet ? <PlanetScene /> : <WorldScene />}
      </Canvas>
      {!warm && <div className="world-loading">Waking the world…</div>}

      <header className="world-bar" ref={bar}>
        <h1>Cambrian</h1>
        <nav className="tabs">
          <button onClick={onExit} data-guide="breed-tab">Breed</button>
          <button className="active">World</button>
          {onMenu && (
            <button className="menu-btn" onClick={onMenu} title="menu: save, load, settings, exit (Esc)" aria-label="Menu">
              <Icon name="menu" />
            </button>
          )}
          <button className="menu-btn hud-btn" onClick={() => useWorldUi.getState().setHud(false)} title="hide every panel and this bar: the world alone (H brings them back)" aria-label="Hide the panels">
            <Icon name="frame" />
          </button>
        </nav>
        {snap && (
          <div className="clock">
            <b title={`a year ${snap.hemispheres ? 'on the planet' : 'in the valley'} is ${YEAR_DAYS} days, three to a season`}>Year {snap.year}</b> <span className="day">day {snap.day}</span> <span className="season">{snap.hemispheres ? <span className="hemi" title="the seasons are half a year apart north and south of the equator">{capital(snap.hemispheres.north)} in the north, {snap.hemispheres.south} in the south</span> : snap.season}{snap.dry > 0 && <span className="dry" title="a dry year: fewer showers, and the grass and the fruit come back slower"> · {snap.dry > 0.8 ? 'drought' : 'dry year'}</span>}</span>{snap.weather && <span className="weather"><Icon name={snap.weather === 'overcast' ? 'cloud' : snap.weather.includes('snow') ? 'snow' : 'rain'} /> {snap.weather}</span>} <span>{clock(snap.phase)}</span> <span className="sky"><Icon name={snap.night ? 'moon' : 'sun'} /> {snap.night ? 'night' : 'day'}</span>
          </div>
        )}
        <div className="transport">
          <button className="menu-btn" onClick={() => setRunning(!running)} title={running ? 'hold time still (Space)' : 'let time run (Space)'} aria-label={running ? 'Pause' : 'Run'}>
            <Icon name={running ? 'pause' : 'play'} />
          </button>
          <div className="seg" role="radiogroup" aria-label="Speed">
            {SPEEDS.map((s) => (
              <button key={s} role="radio" aria-checked={speed === s} className={speed === s ? 'active' : ''} onClick={() => setSpeed(s)}>
                {s}×
              </button>
            ))}
          </div>
        </div>
        <div className="skip">
          <button className={passOpen ? 'active' : ''} disabled={!!ff} onClick={() => setPassOpen(!passOpen)} data-guide="pass" title="pass time: the world runs on at full speed for as long as you choose — a day, a year, a century — and then you see what happened">
            <Icon name="hourglass" /> pass time
          </button>
        </div>
        <div className="releases">
          <button className={`menu-btn${sound ? ' active' : ''}`} aria-pressed={sound} aria-label="Sound" onClick={() => setSound(!sound)} title={`sound ${sound ? 'on' : 'off'}: the sound of the place you look at (wind, water, birds, insects, frogs), a few notes of music, and the creatures' own calls`}>
            <Icon name={sound ? 'sound' : 'mute'} />
          </button>
          <button className={`menu-btn${documentary ? ' active' : ''}`} aria-pressed={documentary} aria-label="Documentary" onClick={() => setDocumentary(!documentary)} title="documentary mode: the camera finds the most interesting things happening and follows them">
            <Icon name="film" />
          </button>
          {documentary && NARRATOR.available && (
            <button className={`menu-btn${narration ? ' active' : ''}`} aria-pressed={narration} aria-label="Voice" onClick={() => setNarration(!narration)} title="voice: read the documentary's captions aloud">
              <Icon name="voice" />
            </button>
          )}
          <button className={`menu-btn${emotes ? ' active' : ''}`} aria-pressed={emotes} aria-label="Moods" onClick={() => setEmotes(!emotes)} title="moods: icons over the creatures when they are asleep, courting, alarmed or hunting">
            <Icon name="moods" />
          </button>
          {planet && (
            <button className={`menu-btn${ranges ? ' active' : ''}`} aria-pressed={ranges} aria-label="Ranges" onClick={() => useWorldUi.getState().setRanges(!ranges)} title="ranges: where each species lives, in its colour on the globe (seen from above), and how it spread over the years">
              <Icon name="globe" />
            </button>
          )}
          <Menu icon="plus" label="release" title={`release new animals into the ${home}`} guide="release">
            <button onClick={() => setReleasing(true)} data-guide="release" title="release the creature you're breeding: as many as you like, where you click">{bredFrom ? `your line, bred from ${bredFrom.name}…` : 'your creature…'}</button>
            <button onClick={() => releaseGenome(strangerGenome((Date.now() * 2654435761) >>> 0), 6)} title="release six of a random new species">six strangers</button>
          </Menu>
          {snap && (
            <Menu icon="cloud" label="climate" title={planet ? 'levers on the environment: a colder or warmer age, a drier or wetter world, a lower or higher sea, and what may befall it (told in the journal)' : 'levers on the environment: a colder or warmer age, a drier or wetter valley, and what may befall it (told in the journal)'}>
              <span className="menu-sub">the age</span>
              <span className="menu-dial">
                {[-1, -0.5, 0, 0.5, 1].map((x) => (
                  <button key={x} className={snap.levers.warmth === x ? 'active' : ''} onClick={() => godAct((w) => setWarmth(w, x))} title={x === 0 ? `the ${home}’s own climate` : x === -1 ? 'a much colder age: hard winters, and less grass and fruit' : x < 0 ? 'a colder age: the winters bite' : x === 1 ? 'a much warmer age: mild winters, and more grass and fruit' : 'a warmer age: the winters soften'}>
                    {x === -1 ? (<><Icon name="snow" /><Icon name="snow" /></>) : x === -0.5 ? <Icon name="snow" /> : x === 0 ? '·' : x === 0.5 ? <Icon name="sun" /> : (<><Icon name="sun" /><Icon name="sun" /></>)}
                  </button>
                ))}
              </span>
              <span className="menu-sub">the rains</span>
              <span className="menu-dial">
                {[0.5, 0.75, 1, 1.25, 1.5].map((x) => (
                  <button key={x} className={snap.levers.rain === x ? 'active' : ''} onClick={() => godAct((w) => setRain(w, x))} title={x === 1 ? `the ${home}’s own rains` : `${x < 1 ? 'a drier' : 'a wetter'} ${home}: the grass comes back ${x === 0.5 ? 'at half the pace' : x === 0.75 ? 'a quarter slower' : x === 1.25 ? 'a quarter faster' : 'half as fast again'}`}>
                    {x}×
                  </button>
                ))}
              </span>
              {planet && (
                <>
                  <span className="menu-sub">the sea</span>
                  <span className="menu-dial">
                    {[-1, -0.5, 0, 0.5, 1].map((x) => (
                      <button key={x} className={(snap.levers.sea ?? 0) === x ? 'active' : ''} onClick={() => godAct((w) => setSea(w, x))} title={x === 0 ? 'the sea at its own level' : x < 0 ? `a ${x === -1 ? 'much ' : ''}lower sea: the shallows dry out, and straits close into land bridges (it falls a little each day)` : `a ${x === 1 ? 'much ' : ''}higher sea: the low coasts drown, and lands are parted (it rises a little each day)`}>
                        {x === -1 ? '↓↓' : x === -0.5 ? '↓' : x === 0 ? '·' : x === 0.5 ? '↑' : '↑↑'}
                      </button>
                    ))}
                  </span>
                </>
              )}
              <span className="menu-sub">events</span>
              <button onClick={() => godAct((w) => startEvent(w, 'ice-age'))} title={planet ? 'four years of hard cold, snow that does not melt, and the sea falling as the ice holds its water' : 'four years of hard cold, and snow that does not melt'}>an ice age</button>
              <button onClick={() => godAct((w) => startEvent(w, 'ash-winter'))} title="a volcano far off: three days of cold and dark, little growing">an ash winter</button>
              <button onClick={() => godAct((w) => startEvent(w, 'meteor'))} title="most of the big animals killed at a stroke, and dust after">a meteor</button>
            </Menu>
          )}
          {god?.on && (
            <Menu icon="bolt" label="god" title={`god mode: the ${home} is yours to change (every act is told in the journal)`}>
              <button onClick={() => godAct(bloom)} title="the lake as rich as it can be">algae bloom</button>
              <button onClick={() => godAct(glut)} title="every bush and tree in full fruit">fruit glut</button>
              <button onClick={() => godAct((w) => forceWeather(w, 'rain'))} title="a shower, now, for half a day">rain now</button>
              <button onClick={() => godAct((w) => forceWeather(w, 'drought'))} title="a dry spell, now, for three days">drought now</button>
              <button onClick={() => godAct((w) => setImmigration(w, !w.god.immigration))} title={`whether founding stocks lost from the ${home} wander back in`}>
                {god.immigration ? `close the ${home}` : `open the ${home}`}
              </button>
              <span className="menu-sub">births mutated</span>
              <span className="menu-dial">
                {MUTATION_DIAL.map((x) => (
                  <button key={x} className={god.mutation === x ? 'active' : ''} onClick={() => godAct((w) => setMutation(w, x))} title={x === 1 ? `the ${home}’s own rate` : `${x}× the ${home}’s own rate`}>
                    {x === 0.5 ? '½' : x}×
                  </button>
                ))}
              </span>
            </Menu>
          )}
          <Menu icon="drawer" label="world" title="new, save and open worlds">
            <button onClick={() => reset((Date.now() >>> 0) % 100000, founder)} title="a fresh world">new world</button>
            <button onClick={downloadWorld} title="save this world to a file (it is also kept in your browser between visits)">save to a file</button>
            {!snap?.scenario && (
              <button onClick={() => godAct((w) => (setGodMode(w, !w.god.on), true))} title="a sandbox: strike creatures down, heal them, carry them, call down rain or drought (every act is told in the journal)">
                {god?.on ? 'god mode: on' : 'god mode'}
              </button>
            )}
            <button onClick={() => fileRef.current?.click()} title="open a saved world file">open a file…</button>
          </Menu>
          <button className={`menu-btn${sharing ? ' active' : ''}`} aria-pressed={sharing} aria-label="Share" onClick={() => setSharing(!sharing)} title={`share: this ${home} as a link, a postcard of a species, a clip of its line changing`}>
            <Icon name="share" />
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { void openFile(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        {notice && <div className="world-notice">{notice}</div>}
      </header>

      {/* the foot of the view, from the bottom up: on a planet the ranges card, at the right, then the camera
          hint over it, then a scenario's goal over both (a hint wrapped onto two or three lines ran under the
          card and the goal) */}
      <div className="world-foot">
        <div className="foot-under">
          {planet && ranges && snap && (
            <div className="ranges-pill">
              {replay ? (
                <>
                  <b>{replay.species !== null ? `The spread of ${speciesById(getWorld(), replay.species)?.name ?? 'a species'}` : 'How life spread'}</b>
                  <ReplayClock />
                  <button onClick={() => useWorldUi.getState().setReplay(null)}>stop</button>
                </>
              ) : (
                <>
                  <b>{rangeOf !== null ? `Where ${speciesById(getWorld(), rangeOf)?.name ?? 'it'} lives` : 'Where each species lives'}</b>
                  <small>seen from above · F: the whole planet</small>
                  {rangeOf !== null && <button onClick={() => useWorldUi.getState().setRangeOf(null)}>every species</button>}
                  <button onClick={() => replaySpread(rangeOf)} title={rangeOf !== null ? 'its range over the years, replayed in a few seconds' : 'every species’ range over the last century, replayed in a few seconds'}>
                    <Icon name="play" /> {rangeOf !== null ? 'its spread' : 'the last century'}
                  </button>
                  <button onClick={() => useWorldUi.getState().setRanges(false)} className="round close" title="hide the ranges" aria-label="Hide the ranges"><Icon name="close" /></button>
                </>
              )}
            </div>
          )}
          {warm && hints && !hintGone && <div className="cam-hint" onAnimationEnd={() => setHintGone(true)}>{planet ? 'drag to spin the globe, or to look round close by · right-drag to pan · scroll to zoom · double-click to fly there · 1–4: orbit, region, ground, low · F: the whole planet · I: the creature panel' : 'drag to orbit · scroll to zoom · WASD or arrows to pan (Shift: faster) · I: the creature panel'}</div>}
        </div>
        {snap?.scenario && (
          <div className={`goal goal-${snap.scenario.status}`} title={snap.scenario.goal}>
            <b>{snap.scenario.status === 'won' ? 'Won' : snap.scenario.status === 'lost' ? 'Lost' : challenge ? `Challenge ${challenge.replace(/^\d{4}-/, '')}` : 'Goal'}</b> {snap.scenario.title} — {snap.scenario.progress}
            {result && (
              <span className="goal-code">
                {' '}· your result <code>{result}</code>
                <button
                  className="plain"
                  onClick={() => {
                    void navigator.clipboard?.writeText(result).then(() => setNotice('Result code copied'), () => setNotice(result));
                  }}
                  title="copy the code, to compare with someone else's in the codex"
                >
                  copy
                </button>
              </span>
            )}
          </div>
        )}
      </div>
      {foundNews.length > 0 && (
        <div className={`found-news${moment ? ' lifted' : ''}`}>
          {foundNews.map((n) => (
            <div key={n.key} className="found-news-item">
              <b>Discovery</b> <span className="found-title">{n.title}</span> — {n.text}
              <small>
                {n.gained > 0 ? ` +${n.gained} insight` : ''}
                {n.first ? ' · new to your codex' : ''}
              </small>
              {n.id !== undefined && (
                <button
                  onClick={() => {
                    setCard(n.id!);
                    setFoundNews((l) => l.filter((x) => x.key !== n.key));
                  }}
                >
                  see
                </button>
              )}
              <button onClick={() => setFoundNews((l) => l.filter((x) => x.key !== n.key))} className="round close" title="dismiss" aria-label="Dismiss"><Icon name="close" /></button>
            </div>
          ))}
        </div>
      )}
      {moment && <MomentCard m={moment} extra={momentGains.current.get(moment.key)} onSee={() => setCard(moment.species)} onClose={nextMoment} />}
      {lineNews.length > 0 && (
        <div className="line-news">
          {lineNews.map((n) => (
            <div key={n.key} className="line-news-item">
              <b>Your line</b> {n.text}
              <button
                onClick={() => {
                  setCard(n.id);
                  setLineNews((l) => l.filter((x) => x.key !== n.key));
                }}
              >
                see
              </button>
              <button onClick={() => setLineNews((l) => l.filter((x) => x.key !== n.key))} className="round close" title="dismiss" aria-label="Dismiss"><Icon name="close" /></button>
            </div>
          ))}
        </div>
      )}
      {!hud && !photo && (
        <button className="hud-show" onClick={() => useWorldUi.getState().setHud(true)} title="bring back the bar and the panels (H)">
          show the panels <kbd>H</kbd>
        </button>
      )}
      {photo && (
        <div className="photo-bar">
          <span>Photo mode — drag and scroll to frame the shot</span>
          <button onClick={saveStill} title="save the picture as it is now (S)">save a still</button>
          <button onClick={() => useWorldUi.getState().setPhoto(false)} title="bring back the bar and the panels (P)">done</button>
        </div>
      )}
      {placing && (
        <div className="placing-hint">
          {placing.kind === 'release' ? `Click the ground to release ${placing.count} there` : 'Click the ground to set it down there'}{' '}
          <button onClick={() => setPlacing(null)}>{placing.kind === 'release' ? 'done' : 'cancel'}</button>
        </div>
      )}
      {releasing && (
        <div className="release-card">
          <div className="critter-head">
            <h3>Release {bredFrom ? <>your line <small>bred from {bredFrom.name}</small></> : 'your creature'}</h3>
            <button onClick={() => { setReleasing(false); setPlacing(null); }} className="round close" title="close" aria-label="Close"><Icon name="close" /></button>
          </div>
          <p className="doing">
            {bredFrom ? `It joins the ${home} as a species of its own, a branch of the one it was bred from.` : `It joins the ${home} as a species of its own.`}
          </p>
          <div className="release-row">
            <span className="cast-n">
              <button className="mini" onClick={() => setReleaseN(Math.max(1, releaseN - 1))} aria-label="fewer">−</button>
              <b>{releaseN}</b>
              <button className="mini" onClick={() => setReleaseN(Math.min(30, releaseN + 1))} aria-label="more">+</button>
            </span>
            <button className={placing?.kind === 'release' ? 'active' : ''} onClick={() => setPlacing(placing?.kind === 'release' ? null : { kind: 'release', genome: founder, count: releaseN, root: lineageRoot })} data-guide="release" title="each click on the ground releases them there">
              {placing?.kind === 'release' ? 'placing: click the ground' : 'where I click'}
            </button>
            <button onClick={() => releaseGenome(founder, releaseN, null, lineageRoot)} data-guide="release" title="where its kind can live">anywhere</button>
          </div>
        </div>
      )}


      {passOpen && !ff && (
        <div className="pass-card">
          <div className="critter-head">
            <h3>Pass time</h3>
            <button onClick={() => setPassOpen(false)} className="round close" title="close" aria-label="Close"><Icon name="close" /></button>
          </div>
          <p className="doing">The world runs on at full speed, and then you see what happened. Stop it on the way and it is left where it had got to.</p>
          <div className="pass-picks">
            {PASS_PICKS.map((p) => (
              <button key={p.label} className={passN === p.n && passUnit === p.unit ? 'active' : ''} onClick={() => (setPassN(p.n), setPassUnit(p.unit))}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="pass-row">
            <input type="number" min={1} max={PASS_MAX[passUnit]} value={passN} aria-label="How much time" onChange={(e) => setPassN(Math.max(1, Math.min(PASS_MAX[passUnit], Math.floor(Number(e.target.value)) || 1)))} />
            <select value={passUnit} aria-label="Of what" onChange={(e) => {
              const u = e.target.value as PassUnit;
              setPassUnit(u);
              setPassN((n) => Math.min(PASS_MAX[u], n));
            }}>
              <option value="days">days</option>
              <option value="seasons">seasons</option>
              <option value="years">years</option>
            </select>
            <button className="primary" onClick={pass} data-guide="pass">pass {spanWords(passSeconds).toLowerCase()}{fast ? ', fast' : ''}</button>
          </div>
          {fastOffered && (
            <div className="pass-detail" role="radiogroup" aria-label="Detail">
              <span>detail</span>
              <button role="radio" aria-checked={!passFast} className={!passFast ? 'active' : ''} onClick={() => setPassFast(false)} title="every step the world takes when you watch it">full</button>
              <button role="radio" aria-checked={passFast} className={passFast ? 'active' : ''} onClick={() => setPassFast(true)} title="steps four times as coarse: about 2½× as quick, and less exact">fast</button>
            </div>
          )}
          {fast && (
            <p className="pass-trade">
              Fast steps the world four times as coarsely: about 2½× as quick, and less exact. Measured over years of valleys and planets, about as many are born and live, and hunters kill about as many; but a quarter fewer starve, more live to old age, and the lines run a little shallower. And the years will not match the same pass at full detail.
            </p>
          )}
          <small className="pass-eta">
            {fullRate === null
              ? 'How long it takes here depends on how many live in it: it says as it goes.'
              : fastOffered && fastRate !== null
                ? `About ${realWords(passSeconds / fullRate)} here at full detail, ${realWords(passSeconds / fastRate)} fast, at the pace the world runs now (it slows as it fills).`
                : `About ${realWords(passSeconds / fullRate)} here, at the pace the world runs now (it slows as it fills).`}
          </small>
        </div>
      )}

      {ff && (
        <div className="ff-pill">
          <b>Passing {spanWords(ff.seconds).toLowerCase()}{ff.fast ? ', fast' : ''}…</b>
          <div className="ff-bar">
            <i style={{ width: `${Math.round(ff.f * 100)}%` }} />
          </div>
          <span>
            {ff.label || 'starting'}
            {ff.left !== null && ff.left > 1 ? ` · about ${realWords(ff.left)} left` : ''}
          </span>
          <button onClick={stopFastForward} title="stop the run: the world is left where it had got to">stop here</button>
        </div>
      )}
      {chron && !ff && (
        <div className="chronicle" data-guide="chronicle">
          <button className="round close" onClick={dismissChronicle} title="dismiss" aria-label="Dismiss">
            <Icon name="close" />
          </button>
          <h3>
            {spanWords(chron.seconds)} went by{chron.fast && <small title="passed at the fast step: less exact"> · passed fast</small>}
          </h3>
          <p>
            <b>{chron.born}</b> born · <b>{chron.died}</b> died ({chron.killed} to hunters, {chron.starved} starved, {chron.aged} of old age)
          </p>
          <p>
            population {chron.population[0]} → <b>{chron.population[1]}</b>
          </p>
          {chron.arose.length > 0 && <p className="arose">New species: {someOf(chron.arose)}</p>}
          {chron.aroseIds.length > 0 && (
            <div className="chron-portraits">
              {chron.aroseIds.slice(0, 4).map((id) => (
                <SpeciesPortrait key={id} speciesId={id} />
              ))}
            </div>
          )}
          {chron.became.length > 0 && <p className="arose">Lines that changed: {someOf(chron.became)}</p>}
          {chron.lost.length > 0 && <p className="lost">Died out: {someOf(chron.lost)}</p>}
          {chron.found.length > 0 && <p className="found">Discoveries: {someOf(chron.found)}</p>}
          {chron.arose.length === 0 && chron.lost.length === 0 && <p className="quiet">No species arose or died out.</p>}
          {chron.stillborn > 0 && <p className="quiet">{chron.stillborn} young too misshapen to live were never born.</p>}
          {chron.moments.length > 0 && (
            <ChronicleMoments
              key={`${chron.seconds}:${chron.moments[0].key}:${chron.moments.length}`}
              moments={chron.moments}
              onSee={(id) => {
                setCard(id);
                followOne(id);
              }}
            />
          )}
        </div>
      )}

      {snap && (
        <aside className={`census${censusP.folded ? ' folded' : ''}`} ref={censusP.ref}>
          <h3 {...censusP.head} title="drag to move it; double-click to put it back">
            <button className="fold" onClick={() => censusP.fold()} title={censusP.folded ? 'open the census' : 'fold the census away'} aria-label={censusP.folded ? 'Open the census' : 'Fold the census'}>
              <Icon name={censusP.folded ? 'unfold' : 'fold'} />
            </button>
            Census <span>{snap.pop} alive{snap.aloft > 0 && <em className="aloft" title="in the air now"> · {snap.aloft} aloft</em>}</span>
            <button className={`tol-toggle${showTree ? ' active' : ''}`} onClick={() => setShowTree(!showTree)} title="every species the world has known, as a branching tree through time">tree of life</button>
          </h3>
          <PopulationChart history={snap.history} species={snap.species} />
          <ul>
            {snap.species.slice(0, 14).map((s) => (
              <li
                key={s.id}
                onClick={() => {
                  // its card (a second click closes it), and the camera on a living member
                  setCard(card === s.id ? null : s.id);
                  followOne(s.id);
                }}
                className={`${s.extinct ? 'extinct' : ''}${card === s.id ? ' open' : ''}`}
                title={s.extinct ? 'extinct: its record' : 'its record, and follow one'}
              >
                <CensusIcon speciesId={s.id} hue={s.hue} />
                <span className="sp-name">{s.name}</span>
                <span className="sp-diet">
                  {s.diet}
                  {s.aloft > 0 && <em className="aloft" title={`${s.aloft} in the air now`}> ↑{s.aloft}</em>}
                </span>
                <span className="sp-n" title={s.became ? `became ${s.became}` : undefined}>{s.became ? '→' : s.extinct ? '†' : s.alive}</span>
              </li>
            ))}
          </ul>
          <div className="tally">
            <span>{snap.tally.births} born</span>
            <span>{snap.tally.kills} killed</span>
            <span>{snap.tally.starvation} starved</span>
            <span>{snap.tally.oldAge} old age</span>
            <span>{snap.tally.speciations} new species</span>
          </div>
        </aside>
      )}

      {sel && panel && (
        <aside className={`critter${critterP.folded ? ' folded' : ''}`} ref={critterP.ref}>
          <div className={`critter-head ${critterP.head.className}`} onPointerDown={critterP.head.onPointerDown} onDoubleClick={critterP.head.onDoubleClick} title="drag to move it; double-click to put it back">
            <h3>
              <button className="link" onClick={() => setCard(sel.speciesId)} title="its species' record">
                {sel.species}
              </button>
            </h3>
            <div className="critter-nav">
              <button className="mini" onClick={() => stepKin(-1)} disabled={kin.length < 2} title="the previous one of its species (,)" aria-label="the previous one of its species">
                <Icon name="prev" />
              </button>
              <span className="kin-n" title="which of its species' living members this is">{kinAt >= 0 ? `${kinAt + 1} of ${kin.length}` : `of ${kin.length}`}</span>
              <button className="mini" onClick={() => stepKin(1)} disabled={kin.length < 2} title="the next one of its species (.)" aria-label="the next one of its species">
                <Icon name="next" />
              </button>
              <button className="fold" onClick={() => critterP.fold()} title={critterP.folded ? 'open the panel' : 'fold the panel away'} aria-label={critterP.folded ? 'Open the panel' : 'Fold the panel'}>
                <Icon name={critterP.folded ? 'unfold' : 'fold'} />
              </button>
              <button className="round close" onClick={() => setPanel(false)} title="close the panel (I opens it again)" aria-label="close the panel">
                <Icon name="close" />
              </button>
            </div>
          </div>
          <p className="doing">
            {sel.adult ? 'adult' : 'juvenile'} · gen {sel.generation} · <b>{sel.raiding ? 'raiding a nest' : sel.nesting && sel.action === 'wander' ? 'minding its nest' : ACTION_LABEL[sel.action] ?? sel.action}{sel.flying ? ' · on the wing' : ''}</b>
          </p>
          <Bar label="energy" v={sel.energy} color="#ffd04a" />
          <Bar label="health" v={sel.health} color="#ff7a63" />
          <Bar label="rested" v={1 - sel.fatigue} color="#7fb6ff" />
          <Bar label="age" v={sel.age} color="#9fb3c8" />
          <dl className="kv">
            <dt>diet</dt><dd>{sel.traits.diet}, {MOUTH_WORD[sel.traits.mouth]}</dd>
            <dt>moves</dt><dd>{sel.traits.locomotion}{sel.traits.flies ? ' + flight' : ''}, {sel.traits.habitat}</dd>
            <dt>speed</dt><dd>{sel.traits.speed.toFixed(1)} / {sel.traits.sprint.toFixed(1)} bu/s</dd>
            <dt>vision</dt><dd>{sel.traits.vision.toFixed(0)} bu{sel.traits.nocturnal ? ', nocturnal' : ''}</dd>
            <dt>bite</dt><dd>{sel.traits.attack.toFixed(1)}</dd>
            <dt>armour</dt><dd>{Math.round(sel.traits.defense * 100)}%</dd>
            <dt>mass</dt><dd>{sel.traits.mass.toFixed(2)}</dd>
            <dt title="how well its body is made, against its line's first founder: a poorer one burns more and is passed over by mates">build</dt><dd>{Math.round(sel.fit * 100)}%</dd>
            <dt title="its temperament: how it tends to behave, its parents' mean and a little of its own; it is inherited and selected as its body is">temper</dt><dd>{temperWords(temperOf(sel.genome), sel.traits.diet === 'carnivore' || sel.traits.diet === 'omnivore').join(', ') || 'even'}</dd>
            <dt>offspring</dt><dd>{sel.children}{sel.kills ? ` · ${sel.kills} kills` : ''}</dd>
          </dl>
          <Lineage genome={sel.genome} speciesId={sel.speciesId} />
          <div className="critter-actions">
            <button className={follow ? 'active' : ''} onClick={() => setFollow(!follow)}>{follow ? 'following' : 'follow'}</button>
            <button
              onClick={() => {
                takeHome(sel.id);
                onAdopt(sel.genome);
              }}
              title="make this creature the parent in the breeder (released again, its line is a branch of its species)"
            >
              take home
            </button>
            <span className="clone">
              <button onClick={() => clone(sel.id, 1)} disabled={!sel.alive} title="a grown copy of it, beside it">clone</button>
              <button onClick={() => clone(sel.id, 5)} disabled={!sel.alive} title="five grown copies of it">×5</button>
            </span>
          </div>
          {god?.on && sel.alive && (
            <div className="critter-actions god-actions">
              <button onClick={() => onSel(heal)} title="healed, fed and rested">heal &amp; feed</button>
              <button onClick={() => setPlacing({ kind: 'carry', id: sel.id })} className={placing?.kind === 'carry' ? 'active' : ''} title="pick it up: click the ground to set it down">carry</button>
              <button onClick={() => onSel(makeBreed)} title="breed now, with the nearest grown one of its kind">breed</button>
              <button onClick={() => onSel(smite)} title="struck dead where it stands">smite</button>
              <button onClick={() => onSel(cull)} title="taken out of the world, no carcass">cull</button>
            </div>
          )}
        </aside>
      )}

      {documentary && sel && !moment && (
        <div className="doc-caption">
          <b>{sel.adult ? capital(sel.species) : `A young ${sel.species}`}</b>
          <span>{narrate(sel)}</span>
          <Narration subject={sel.adult ? `the ${sel.species}` : `a young ${sel.species}`} doing={narrate(sel)} id={sel.id} />
        </div>
      )}

      {snap && showTree && (
        <TreeOfLife
          tree={snap.tree}
          now={snap.time}
          onClose={() => setShowTree(false)}
          onPick={(id) => {
            setCard(id);
            followOne(id);
          }}
        />
      )}

      {sharing && snap && <ShareCard preferred={card ?? snap.selected?.speciesId ?? null} onFollow={followOne} onClose={() => setSharing(false)} />}

      {snap && card !== null && <SpeciesCard id={card} at={snap.time} onClose={() => setCard(null)} onPick={setCard} onFollow={followOne} onBoost={boost} onAdopt={(id, on) => useWorldUi.getState().adoptLine(id, on)} onPlague={(id) => godAct((w) => startEvent(w, 'plague', id))} {...(planet ? { onRange: (id: number) => (useWorldUi.getState().setRanges(true), useWorldUi.getState().setRangeOf(id), seeFromAbove(id)), onSpread: replaySpread } : {})} />}

      {snap && (
        <footer className="journal">
          {snap.events.slice(-6).reverse().map((e, i) => (
            <span key={`${e.t}-${i}`} className={`ev ev-${e.kind}`}>
              <b>D{Math.floor(e.t / 240) + 1}</b> {e.text}
            </span>
          ))}
        </footer>
      )}
    </div>
  );
}

/** The scene as it is now, saved as a picture (photo mode's S). */
function saveStill(): void {
  const url = captureStill();
  if (!url) return;
  const w = getWorld();
  const a = document.createElement('a');
  a.href = url;
  a.download = `cambrian-${isPlanet(w) ? 'planet' : 'valley'}-${w.seed}-day${dayNumber(w.time)}.png`;
  a.click();
  useWorldUi.getState().notify('Still saved');
}

/**
 * "A day", "3 days", "A season", "2 years", "A century"… for the chronicle's heading and the pass
 *
 * @param seconds - The length, in sim seconds.
 */
function spanWords(seconds: number): string {
  const days = Math.round(seconds / DAY_LENGTH);
  if (days <= 0) return 'A few hours';
  if (days === 1) return 'A day';
  if (days === 3) return 'A season';
  if (days % YEAR_DAYS === 0) {
    const years = days / YEAR_DAYS;
    return years === 1 ? 'A year' : years === 100 ? 'A century' : `${years} years`;
  }
  if (days > YEAR_DAYS) return `${(days / YEAR_DAYS).toFixed(1)} years`;
  if (days % 3 === 0) return `${days / 3} seasons`;
  return `${days} days`;
}

/**
 * A long list said short: the first dozen, and how many more.
 *
 * @param names - The names.
 * @param most - How many to list.
 */
function someOf(names: string[], most = 12): string {
  return names.length <= most ? names.join(', ') : `${names.slice(0, most).join(', ')} and ${names.length - most} more`;
}

/** A small dropdown: a button that opens a column of actions (closing on a pick or a click away). */
function Menu({ icon, label, title, guide, children }: { icon?: IconName; label: string; title?: string; guide?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <div className="menu" ref={box}>
      <button className={open ? 'active' : ''} onClick={() => setOpen(!open)} title={title} data-guide={guide} aria-expanded={open}>
        {icon && <Icon name={icon} />} {label}
      </button>
      {open && (
        <div className="menu-list" onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * Where this animal's species came from, and how it differs from the species' founder — two
 * portraits side by side when they differ (evolution you can see), in words underneath.
 */
function Lineage({ genome, speciesId }: { genome: Genome; speciesId: number }) {
  const w = getWorld();
  const sp = speciesById(w, speciesId);
  const parent = sp && sp.parent !== null ? speciesById(w, sp.parent) : undefined;
  const founder = sp?.founder;
  const diffs = useMemo(() => (founder ? howItDiffers(founder, genome) : []), [founder, genome]);
  // (the card being looked at: drawn ahead of any row of icons still waiting)
  const mine = usePortrait(genome, true);
  const theirs = usePortrait(diffs.length > 0 ? founder : null, true);
  if (!sp) return null;
  return (
    <div className="critter-lineage">
      <div className="portraits">
        {diffs.length > 0 && (
          <figure>
            {theirs ? <img src={theirs} alt="" /> : <div className="ph" />}
            <figcaption>its species' founder</figcaption>
          </figure>
        )}
        <figure>
          {mine ? <img src={mine} alt="" /> : <div className="ph" />}
          <figcaption>{diffs.length > 0 ? 'this one' : sp.name}</figcaption>
        </figure>
      </div>
      {diffs.length > 0 && <p>Since the founder: {diffs.join(', ')}.</p>}
      <AncestryStrip speciesId={sp.id} />
      {parent && (
        <p className="from">
          Branched off {parent.name} on day {dayNumber(sp.firstSeen)}
          {(() => {
            const d = howItDiffers(parent.founder, sp.founder, 3);
            return d.length ? ` — ${d.join(', ')}` : '';
          })()}
          .
        </p>
      )}
    </div>
  );
}

/** A species' founder, drawn small, with its name. */
function SpeciesPortrait({ speciesId }: { speciesId: number }) {
  const sp = speciesById(getWorld(), speciesId);
  const url = usePortrait(sp?.founder);
  if (!sp) return null;
  return (
    <figure>
      {url ? <img src={url} alt="" /> : <div className="ph" />}
      <figcaption>{sp.name}</figcaption>
    </figure>
  );
}

/** A census row's face: the species' founder, tiny, edged in its chart colour. */
function CensusIcon({ speciesId, hue }: { speciesId: number; hue: number }) {
  const sp = speciesById(getWorld(), speciesId);
  const url = usePortrait(sp?.founder);
  return (
    <span className="sp-icon" style={{ borderColor: hueCss(hue) }}>
      {url && <img src={url} alt="" />}
    </span>
  );
}

/** Speaks the caption when the story changes (the narrator drops repeats and never talks over itself). */
function Narration({ subject, doing, id }: { subject: string; doing: string; id: number }) {
  // (re-run when the voice is switched on, so it reads the caption already showing)
  const narration = useWorldUi((s) => s.narration);
  useEffect(() => {
    NARRATOR.say(sentence(subject, doing, id + doing.length));
  }, [subject, doing, id, narration]);
  return null;
}

/**
 * The line of descent as a strip of founders: the original released stock, each species it branched
 * into on the way, down to this one's (only drawn when there is a line to draw).
 */
function AncestryStrip({ speciesId }: { speciesId: number }) {
  const w = getWorld();
  const chain: { id: number; name: string }[] = [];
  for (let sp = speciesById(w, speciesId); sp && chain.length < 8; sp = sp.parent !== null ? speciesById(w, sp.parent) : undefined) {
    chain.unshift({ id: sp.id, name: sp.name });
  }
  if (chain.length < 2) return null;
  const shown = chain.length > 5 ? [chain[0], ...chain.slice(-4)] : chain;
  return (
    <div className="ancestry">
      <span className="lbl">line of descent</span>
      <div className="strip">
        {shown.map((c, i) => (
          <Fragment key={c.id}>
            {i > 0 && <span className="arrow">{i === 1 && chain.length > 5 ? '⋯›' : '›'}</span>}
            <SpeciesPortrait speciesId={c.id} />
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** The replay's clock, as it runs (planet/Ranges.tsx keeps it): the year it shows, and a bar of how far. */
function ReplayClock() {
  const [, tick] = useState(0);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      tick((n) => n + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <span className="replay-clock">
      year {Math.floor(REPLAY.t / (DAY_LENGTH * YEAR_DAYS)) + 1}
      <span className="ff-bar">
        <i style={{ width: `${Math.round(REPLAY.f * 100)}%` }} />
      </span>
    </span>
  );
}
