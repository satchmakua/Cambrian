/**
 * Settings — the player's options, kept in the browser between visits.
 *
 * Three groups: GRAPHICS (how much is drawn, and how finely), AUDIO and GAMEPLAY. The graphics options
 * are what a player sees; what the renderers read is the `RenderQuality` derived from them by
 * `qualityOf` — one object of concrete budgets (pixel-ratio cap, shadow-map size, how many grass tufts
 * and raindrops, how far creatures keep their detail). Every renderer asks that object and nothing
 * else, so a new optimisation is one more field there and one reader; the three presets are just
 * rows of the same table.
 *
 * The game may also lower the graphics itself, once, on a machine that cannot draw them (`autoLower`:
 * no graphics card, or frames measured slow) — it says so (`notice`), and never again overrides an
 * option the player has set by hand, nor raises one that was lower. And a page opened with ?safe=1 is
 * in SAFE MODE: the lowest graphics for that visit only, and nothing changed during it is written to
 * the browser.
 *
 * Everything here but the store itself is pure (sanitising a stored blob, naming the preset a set of
 * options matches, deriving the budgets), and tested headlessly.
 */
import { create, type StoreApi, type UseBoundStore } from 'zustand';

export const SETTINGS_KEY = 'cambrian.settings.v1';

/** A named level of graphics options. */
export type QualityPreset = 'low' | 'medium' | 'high';
/** How much detail a creature is drawn with. */
export type CreatureDetail = 'low' | 'medium' | 'high';

/** The graphics options: the preset they came from, and each option. */
export interface GraphicsSettings {
  /** the named level these options came from — 'custom' once one of them was changed by hand */
  preset: QualityPreset | 'custom';
  /** the cap on the device pixel ratio: 0.75 (fastest) … 2 (sharpest) */
  renderScale: number;
  shadows: boolean;
  /** how much of the grass and the flowers is drawn: 0.25 … 1 */
  vegetation: number;
  /** how much of the rain, the snow and the insects is drawn: 0.25 … 1 (over 0.5, a planet's air is summed finely) */
  weather: number;
  creatureDetail: CreatureDetail;
  /**
   * the game may lower the quality itself on a machine that draws slowly — until the player sets a
   * graphics option by hand, which it then leaves alone
   */
  auto: boolean;
}

/** The graphics options a level sets (everything but its name and the `auto` switch). */
export type GraphicsOptions = Omit<GraphicsSettings, 'preset' | 'auto'>;

/** The sound options. */
export interface AudioSettings {
  /** the World's ambience and calls (starts on a click — browsers require one) */
  sound: boolean;
  /** master volume, 0 … 1 */
  volume: number;
  /** the score's volume within the World's sound, 0 … 1 (0: no music) */
  music: number;
  /** the documentary's captions read aloud */
  narration: boolean;
}

/** The gameplay options. */
export interface GameplaySettings {
  /** how often the running world is kept, in minutes (0: only when leaving) */
  autosaveMinutes: number;
  /** mood icons over the World's creatures */
  moods: boolean;
  /** on-screen hints (the World's camera controls) */
  hints: boolean;
  /** the breeder's turntable turns on its own */
  spin: boolean;
  /** a split, a new name, a discovery or the end of a line slows the World's time and turns its camera to it */
  moments: boolean;
}

/**
 * Why the game lowered the graphics itself: the browser draws without a graphics card, or the first
 * frames were measured slow.
 */
export type LoweredReason = 'software' | 'slow';

/** What the game did to the graphics on its own, and whether the player has been told. */
export interface GraphicsNotice {
  lowered: LoweredReason | null;
  seen: boolean;
}

/** Every option: graphics, sound and gameplay, and the notice about lowered graphics. */
export interface Settings {
  graphics: GraphicsSettings;
  audio: AudioSettings;
  gameplay: GameplaySettings;
  notice: GraphicsNotice;
}

export const RENDER_SCALES = [0.75, 1, 1.5, 2] as const;
export const DENSITIES = [0.25, 0.5, 0.75, 1] as const;
export const AUTOSAVE_MINUTES = [0, 1, 5, 10] as const;

/** The three named levels. `high` is the game as it was before there were settings. */
export const PRESETS: Record<QualityPreset, GraphicsOptions> = {
  low: { renderScale: 1, shadows: false, vegetation: 0.25, weather: 0.5, creatureDetail: 'low' },
  medium: { renderScale: 1.5, shadows: true, vegetation: 0.75, weather: 0.75, creatureDetail: 'medium' },
  high: { renderScale: 2, shadows: true, vegetation: 1, weather: 1, creatureDetail: 'high' },
};

export const DEFAULT_SETTINGS: Settings = {
  graphics: { preset: 'high', ...PRESETS.high, auto: true },
  audio: { sound: false, volume: 0.7, music: 0.5, narration: false },
  gameplay: { autosaveMinutes: 1, moods: true, hints: true, spin: true, moments: true },
  notice: { lowered: null, seen: false },
};

/** Safe mode's graphics: the least of everything. */
export const SAFE_GRAPHICS: GraphicsOptions = { ...PRESETS.low, renderScale: 0.75, weather: 0.25 };

/**
 * Does this page address (its query string) ask for safe mode?
 *
 * @param search - The query string.
 * @returns True when it does.
 */
export function isSafeUrl(search: string): boolean {
  return new URLSearchParams(search).get('safe') === '1';
}

/** Safe mode, for this visit: asked for by the address alone, and never kept. */
export const SAFE = typeof location !== 'undefined' && isSafeUrl(location.search);

/**
 * Dev/headless: does this address ask for an exact creature or screen (the capture harness: see
 * scripts/shoot.mjs)? Such a page is drawn at the kept quality as it is — the game lowers nothing
 * itself — or every capture taken without a graphics card would be of the Low creature: no fur pile,
 * no shadow.
 *
 * @param search - The query string.
 * @returns True when it does.
 */
export function isHarnessUrl(search: string): boolean {
  const q = new URLSearchParams(search);
  return ['seed', 'morph', 'g', 'studio', 'bestiary', 'world', 'bare'].some((k) => q.has(k));
}

/** A capture harness's page (dev only). */
export const HARNESS = import.meta.env.DEV && typeof location !== 'undefined' && isHarnessUrl(location.search);

/**
 * The lower of two sets of options, option by option.
 *
 * @param a - One set.
 * @param b - The other.
 * @returns The lower set.
 */
export function lowerOf(a: GraphicsOptions, b: GraphicsOptions): GraphicsOptions {
  const detail: CreatureDetail[] = ['low', 'medium', 'high'];
  return {
    renderScale: Math.min(a.renderScale, b.renderScale),
    shadows: a.shadows && b.shadows,
    vegetation: Math.min(a.vegetation, b.vegetation),
    weather: Math.min(a.weather, b.weather),
    creatureDetail: detail[Math.min(detail.indexOf(a.creatureDetail), detail.indexOf(b.creatureDetail))],
  };
}

/**
 * Which named level these options are, or 'custom'.
 *
 * @param g - The options.
 * @returns The level.
 */
export function presetOf(g: GraphicsOptions): QualityPreset | 'custom' {
  for (const name of ['low', 'medium', 'high'] as const) {
    const p = PRESETS[name];
    if (p.renderScale === g.renderScale && p.shadows === g.shadows && p.vegetation === g.vegetation && p.weather === g.weather && p.creatureDetail === g.creatureDetail) return name;
  }
  return 'custom';
}

const num = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const nearest = (v: number, choices: readonly number[]): number => choices.reduce((b, c) => (Math.abs(c - v) < Math.abs(b - v) ? c : b), choices[0]);

/**
 * Settings from whatever was stored: every field checked and clamped, anything missing or malformed
 * taking its default — an old or a hand-edited blob can never put the game in a state the options
 * screen can't show.
 *
 * @param raw - What was stored.
 * @returns The settings.
 */
export function sanitize(raw: unknown): Settings {
  const D = DEFAULT_SETTINGS;
  const r = (raw && typeof raw === 'object' ? raw : {}) as { graphics?: Record<string, unknown>; audio?: Record<string, unknown>; gameplay?: Record<string, unknown>; notice?: Record<string, unknown> };
  const g = r.graphics ?? {};
  const a = r.audio ?? {};
  const p = r.gameplay ?? {};
  const n = r.notice ?? {};
  const detail = g.creatureDetail === 'low' || g.creatureDetail === 'medium' || g.creatureDetail === 'high' ? g.creatureDetail : D.graphics.creatureDetail;
  const graphics = {
    renderScale: nearest(num(g.renderScale, 0.5, 3, D.graphics.renderScale), RENDER_SCALES),
    shadows: bool(g.shadows, D.graphics.shadows),
    vegetation: nearest(num(g.vegetation, 0, 1, D.graphics.vegetation), DENSITIES),
    weather: nearest(num(g.weather, 0, 1, D.graphics.weather), DENSITIES),
    creatureDetail: detail,
  };
  const preset = presetOf(graphics);
  return {
    // (options kept before there was an `auto`: the game may adjust them only if they are still the
    // defaults — anything else is a choice the player made, and stays as it is)
    graphics: { preset, ...graphics, auto: bool(g.auto, preset === D.graphics.preset) },
    audio: { sound: bool(a.sound, D.audio.sound), volume: num(a.volume, 0, 1, D.audio.volume), music: num(a.music, 0, 1, D.audio.music), narration: bool(a.narration, D.audio.narration) },
    gameplay: {
      autosaveMinutes: nearest(num(p.autosaveMinutes, 0, 60, D.gameplay.autosaveMinutes), AUTOSAVE_MINUTES),
      moods: bool(p.moods, D.gameplay.moods),
      hints: bool(p.hints, D.gameplay.hints),
      spin: bool(p.spin, D.gameplay.spin),
      moments: bool(p.moments, D.gameplay.moments),
    },
    notice: { lowered: n.lowered === 'software' || n.lowered === 'slow' ? n.lowered : null, seen: bool(n.seen, D.notice.seen) },
  };
}

// --- what the renderers read ---------------------------------------------------------------------

/**
 * Concrete budgets, derived from the graphics options. Add a field here to give a renderer a new
 * dial; `qualityOf` decides what each level sets it to.
 */
export interface RenderQuality {
  /** canvases cap their pixel ratio here (and at their own ceiling) */
  dprMax: number;
  shadows: boolean;
  /** the World sun's shadow map, px a side */
  shadowMap: number;
  /** grass tufts and flowers scattered over the valley */
  grass: number;
  flowers: number;
  /** rain streaks / snowflakes */
  precipitation: number;
  /** midges and butterflies, as a fraction of the full swarm */
  ambient: number;
  stars: number;
  /** × the distances at which a World creature keeps its full and its simplified detail */
  lod: number;
  /** World creatures near the camera wear their fine skin */
  fineSkins: boolean;
  /** the breeder's hero creature's skin */
  heroSkin: 'high' | 'low';
  /** the hero's soft ground shadow, px a side (0: none) */
  contactShadow: number;
  /**
   * a coat's relief (scales, plates, feathers) is lit from its slope measured at every pixel — clean
   * edges, at three times the relief's cost — rather than once per 2x2 block of pixels
   */
  fineRelief: boolean;
  /**
   * layers of shell fur over a furred coat in the close-up views (0: none — the painted coat alone).
   * Each is one more pass of the whole body: on a slow machine, most of a frame
   */
  furShells: number;
  /**
   * a planet's sky and the haze it lays over the ground are summed at every point along each ray (false:
   * at half — a plainer sky, for a slow machine)
   */
  airFine: boolean;
}

const FULL = { grass: 17000, flowers: 900, precipitation: 9000, stars: 2500 };

/**
 * The render budgets the graphics options call for.
 *
 * @param g - The options.
 * @returns The budgets.
 */
export function qualityOf(g: GraphicsOptions): RenderQuality {
  const detail = g.creatureDetail;
  return {
    dprMax: g.renderScale,
    shadows: g.shadows,
    shadowMap: g.shadows ? (g.renderScale >= 1.5 ? 2048 : 1024) : 0,
    grass: Math.round(FULL.grass * g.vegetation),
    flowers: Math.round(FULL.flowers * g.vegetation),
    precipitation: Math.round(FULL.precipitation * g.weather),
    ambient: g.weather,
    stars: Math.round(FULL.stars * (0.4 + 0.6 * g.weather)),
    lod: detail === 'high' ? 1 : detail === 'medium' ? 0.75 : 0.55,
    fineSkins: detail === 'high',
    heroSkin: detail === 'low' ? 'low' : 'high',
    contactShadow: g.shadows ? (g.renderScale >= 1.5 ? 512 : 256) : 0,
    fineRelief: detail !== 'low',
    furShells: detail === 'low' ? 0 : 12,
    airFine: g.weather > 0.5,
  };
}

/**
 * A canvas's pixel-ratio prop: the display's own ratio, between 1 and the cap (a cap under 1 is a
 * fixed, coarser buffer). `ceiling` is the canvas's own limit — a litter of nine needs less than a hero.
 *
 * @param q - The render budgets.
 * @param ceiling - The canvas's own limit.
 * @returns The prop.
 */
export function dprOf(q: RenderQuality, ceiling = 2): number | [number, number] {
  const cap = Math.min(q.dprMax, ceiling);
  return cap < 1 ? cap : [1, cap];
}

// --- the store ---------------------------------------------------------------------------------

function load(): Settings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SETTINGS_KEY) : null;
    if (raw) return sanitize(JSON.parse(raw));
  } catch {
    /* unreadable: start from the defaults */
  }
  return sanitize(null);
}

function keep(s: Settings): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(SETTINGS_KEY, JSON.stringify({ graphics: s.graphics, audio: s.audio, gameplay: s.gameplay, notice: s.notice }));
  } catch {
    /* storage full or blocked: the options last until the page closes */
  }
}

interface SettingsStore extends Settings {
  quality: RenderQuality;
  /** apply a named level (all the graphics options at once) */
  setPreset: (p: QualityPreset) => void;
  /** change some graphics options by hand (the preset becomes whatever they now match) */
  setGraphics: (patch: Partial<GraphicsOptions>) => void;
  /** let the game adjust the quality itself on a slow machine, or not */
  setAuto: (on: boolean) => void;
  /**
   * The game lowers the quality itself: to the Low level — or below it, where an option already was —
   * with a notice saying why. Only while `auto` is on and something is above Low: so it happens once,
   * never over a player's own choice, and never raises an option. Returns whether anything changed.
   */
  autoLower: (reason: LoweredReason) => boolean;
  /** the player has read the notice */
  dismissNotice: () => void;
  setAudio: (patch: Partial<AudioSettings>) => void;
  setGameplay: (patch: Partial<GameplaySettings>) => void;
  resetDefaults: () => void;
}

/**
 * The settings store. In safe mode it starts from the lowest graphics whatever is kept, the game
 * adjusts nothing itself, and nothing is written: the visit leaves the kept options as it found them.
 * `adjusts: false` (a capture harness's page) only stops the game lowering the quality itself.
 *
 * @param safe - Whether the visit is in safe mode.
 * @param adjusts - Whether the game may lower the quality itself.
 * @returns The store.
 */
export function createSettingsStore(safe = false, adjusts = true): UseBoundStore<StoreApi<SettingsStore>> {
  return create<SettingsStore>((set, get) => {
    const apply = (next: Settings) => {
      const clean = sanitize(next);
      if (!safe) keep(clean);
      set({ ...clean, quality: qualityOf(clean.graphics) });
    };
    const current = (): Settings => ({ graphics: get().graphics, audio: get().audio, gameplay: get().gameplay, notice: get().notice });
    const kept = load();
    const initial: Settings = safe ? { ...kept, graphics: { preset: presetOf(SAFE_GRAPHICS), ...SAFE_GRAPHICS, auto: false } } : kept;
    return {
      ...initial,
      quality: qualityOf(initial.graphics),
      // (a level or an option set by hand is the player's choice: the game stops adjusting — and
      // its notice of what it had set is out of date, so it is not shown after)
      setPreset: (p) => apply({ ...current(), graphics: { preset: p, ...PRESETS[p], auto: false }, notice: { ...get().notice, seen: true } }),
      setGraphics: (patch) => apply({ ...current(), graphics: { ...get().graphics, ...patch, auto: false }, notice: { ...get().notice, seen: true } }),
      setAuto: (on) => apply({ ...current(), graphics: { ...get().graphics, auto: on } }),
      autoLower: (reason) => {
        const g = get().graphics;
        if (safe || !adjusts || !g.auto) return false;
        const low = lowerOf(g, PRESETS.low);
        if ((Object.keys(low) as (keyof GraphicsOptions)[]).every((k) => low[k] === g[k])) return false;
        apply({ ...current(), graphics: { preset: presetOf(low), ...low, auto: true }, notice: { lowered: reason, seen: false } });
        return true;
      },
      dismissNotice: () => apply({ ...current(), notice: { ...get().notice, seen: true } }),
      setAudio: (patch) => apply({ ...current(), audio: { ...get().audio, ...patch } }),
      setGameplay: (patch) => apply({ ...current(), gameplay: { ...get().gameplay, ...patch } }),
      resetDefaults: () => apply(DEFAULT_SETTINGS),
    };
  });
}

export const useSettings = createSettingsStore(SAFE, !HARNESS);

/**
 * The render budgets, for a component (re-renders when an option changes).
 *
 * @returns The budgets.
 */
export function useQuality(): RenderQuality {
  return useSettings((s) => s.quality);
}

/**
 * The render budgets, read once (a frame loop, a module outside React).
 *
 * @returns The budgets.
 */
export function getQuality(): RenderQuality {
  return useSettings.getState().quality;
}
