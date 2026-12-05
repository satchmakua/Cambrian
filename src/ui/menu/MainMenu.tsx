/**
 * The main menu — the game's front door.
 *
 * A creature turns on the stage behind it: the one being bred in the game the browser holds (what
 * Continue returns to), or, while a new game is being set up, the founder it would start from.
 *
 *   Continue      back into the game in progress, on the screen it was left on
 *   New game      set-up: a name, the first creature, the valley (or a world sent as a link, set up as sent)
 *   Load game     the save slots (and importing a save file)
 *   Codex         the discoveries kept across games, what they unlock, and this week's challenge
 *   Settings      graphics, sound, game
 *   Controls      what the mouse and the keys do
 *   Quit          keeps the game and closes the window where a page may; else says it is safe to
 *
 * The buttons work before the stage does, and whatever it does. Nothing of WebGL is touched until the
 * menu has been painted; the stage's code (the 3D library, the creature renderer) is fetched after
 * that, and the stage itself is mounted only once the menu has been up for a moment on a screen that
 * shows a creature — so a first click is never behind the stage's first frame. It is not mounted at
 * all where the browser draws without a graphics card or the page was opened in safe mode (?safe=1),
 * and it is taken down again if its frames are measured slow — for good, if the game lowered the
 * graphics for it (until the options are reset): the dark panel is the menu then. It holds still
 * under every panel that does not show a creature on it.
 */
import { type ReactElement, lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { Genome } from '../../engine/genome';
import { grow } from '../../engine/grow';
import { coherence } from '../../engine/morphospace';
import { PartBoundary, fetching } from '../ScreenBoundary';
import { beginNewGame, continueGame, founderFor, quitGame } from '../game';
import { codexCount, insightOf, useProfile } from '../profile';
import type { Challenge } from '../challenge';
import { PLANET_CAP } from '../../sim/planetDesign';
import { CodexPanel } from './CodexPanel';
import { settleGraphics } from '../gpu';
import { SAFE, useSettings } from '../settings';
import { useStore } from '../store';
import { useInvite } from '../invite';
import { ControlsPanel, LoweredNotice, NewGamePanel, SavesPanel, SettingsPanel } from './panels';
import { Icon } from './icons';
import pkg from '../../../package.json';

type Screen = 'home' | 'new' | 'load' | 'codex' | 'settings' | 'controls' | 'bye';

const TITLES: Record<Exclude<Screen, 'home' | 'bye'>, string> = { new: 'New game', load: 'Load game', codex: 'Codex', settings: 'Settings', controls: 'Controls' };

/**
 * This week's challenge, begun: its seed, scenario and world, a random first creature, in the world.
 *
 * @param c - The challenge.
 */
function playChallenge(c: Challenge): Promise<void> {
  const seed = (Date.now() >>> 0) % 1000000;
  return beginNewGame({ name: `Challenge ${c.week}`, founder: founderFor(seed, null, 'auto'), symmetry: 'auto', worldSeed: c.seed, ecosystem: 'standard', scenario: c.scenario, challenge: c.week, ...(c.planet ? { planet: c.planet, capacity: PLANET_CAP } : {}), startIn: 'world' });
}

/** The menu's backdrop: one creature on the turntable — fetched once the menu is up. */
const Stage = lazy(fetching(() => import('./MenuStage')));

/** How long the menu is up, on a screen that shows a creature, before the stage is mounted (ms). */
const STAGE_AFTER_MS = 1000;

// Dev/headless: ?menu=1&forcestage=1 mounts the backdrop even where the browser draws in software, to
// see what the stage's own frame pacing makes of it.
const DEV_STAGE = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('forcestage') === '1';

/**
 * How many of the worlds sent to this page the menu has opened on. One still waiting does not take the menu
 * to its page again each time the menu is shown: the home screen says it is there.
 */
let SHOWN = 0;

/** The main menu and its screens: new game, load, codex, settings, controls. */
export function MainMenu(): ReactElement {
  const [screen, setScreen] = useState<Screen>(() => {
    // (dev: ?menu=1&screen=settings opens a sub-screen, for inspection captures)
    const q = import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('screen') : null;
    if (q === 'new' || q === 'load' || q === 'codex' || q === 'settings' || q === 'controls' || q === 'bye') return q;
    // (a world sent as a link has just arrived: the page that sets it up is the one to open on)
    return useInvite.getState().arrivals > SHOWN ? 'new' : 'home';
  });
  // one that arrives while the menu is up (a link pasted over the page's address) opens that page too
  const arrivals = useInvite((s) => s.arrivals);
  const waiting = useInvite((s) => s.setup !== null);
  useEffect(() => {
    if (arrivals <= SHOWN) return;
    SHOWN = arrivals;
    setScreen('new');
  }, [arrivals]);
  const hasGame = useStore((s) => s.hasGame);
  const game = useStore((s) => s.game);
  const profile = useProfile();
  const codexLine = `${codexCount(profile).made} of ${codexCount(profile).of} discoveries · ${insightOf(profile)} insight`;
  const current = useStore((s) => s.nodes[s.currentId]);
  const skinMode = useStore((s) => s.skinMode);
  const [preview, setPreview] = useState<Genome | null>(null);
  // What draws this browser's 3D is asked once the menu has been painted (null: not yet) — asking
  // makes a WebGL context, and the buttons do not wait for that. In safe mode it is never asked.
  const [noGpu, setNoGpu] = useState<boolean | null>(SAFE ? true : null);
  useEffect(() => {
    if (SAFE) return;
    let timer = 0;
    const raf = requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        const none = settleGraphics();
        setNoGpu(none);
        // (the stage's code, meanwhile; a fetch that fails is tried again when the stage is mounted)
        if (!none || DEV_STAGE) void import('./MenuStage').catch(() => undefined);
      }, 0);
    });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, []);
  // (a stage drawn by the processor would hold the page for seconds a frame: the menu goes without —
  // as it does once a stage has been measured slow, and on later visits to a machine whose graphics
  // the game lowered for that: finding it out again would hold the page again, each time)
  const [dropped, setDropped] = useState(false);
  const foundSlow = useSettings((s) => s.notice.lowered === 'slow');
  const backdrop = !SAFE && !dropped && ((noGpu === false && !foundSlow) || (DEV_STAGE && noGpu !== null));
  const showsCreature = screen === 'home' || screen === 'new';
  const [staged, setStaged] = useState(false);
  useEffect(() => {
    if (staged || !backdrop || !showsCreature) return;
    const t = setTimeout(() => setStaged(true), STAGE_AFTER_MS);
    return () => clearTimeout(t);
  }, [staged, backdrop, showsCreature]);
  const onSlow = useCallback(() => setDropped(true), []);
  const onPreview = useCallback((g: Genome) => setPreview(g), []);
  // the stage: the founder being chosen, else the creature of the game in progress
  const shown = screen === 'new' && preview ? preview : current.genome;
  // (what the game's creature is, for the Continue line — left unsaid if it cannot be worked out: the
  // menu must come up whatever that creature does. It is where a player lands when a screen has
  // failed, and the failure may be this very creature's)
  const kind = useMemo(() => {
    try {
      return coherence(grow(current.genome)).nearest;
    } catch {
      return '';
    }
  }, [current.genome]);

  // Esc backs out of a sub-screen
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && screen !== 'home') setScreen('home');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [screen]);

  if (screen === 'bye') {
    return (
      <div className="mainmenu bye">
        <div className="bye-card glass">
          <h1>Cambrian</h1>
          <p>Your game is saved in this browser.</p>
          <p className="muted">You can close this tab now.</p>
          <button className="plain" onClick={() => setScreen('home')}>Back to the menu</button>
        </div>
      </div>
    );
  }

  const home = screen === 'home';
  // On the home screen the first thing to do is lit in gold; on a sub-screen the menu stays beside it
  // as a list of tabs, with the open one lit.
  const lit = (s: Screen, first = false): string => (home ? (first ? 'primary' : '') : screen === s ? 'active' : '');
  return (
    <div className={`mainmenu${home ? '' : ' sub'}`}>
      <div className="mm-stage">
        {/* (a stage that cannot be fetched, grown or drawn is left empty; another creature — a founder
            being chosen, a game loaded — is tried afresh. It holds still under the panels that show
            no creature on it: they have the machine to themselves) */}
        {backdrop && staged && (
          <PartBoundary resetKey={shown}>
            <Suspense fallback={null}>
              <Stage genome={shown} skinMode={skinMode} paused={!showsCreature} onSlow={onSlow} />
            </Suspense>
          </PartBoundary>
        )}
      </div>
      <div className={`mm-panel${home ? '' : ' wide'}`}>
        <div className="mm-card glass">
          <header className="mm-title">
            <h1>Cambrian</h1>
            <p>Breed creatures. Release them. Watch what becomes of them.</p>
          </header>
          <nav className="mm-list" aria-label="Main menu">
            {hasGame && (
              <button className={home ? 'primary' : ''} autoFocus={home} onClick={continueGame} title={home ? undefined : 'Continue'}>
                <Icon name="go" />
                <b>Continue</b>
                {home && <small>{game.name} · generation {current.generation} {kind}</small>}
              </button>
            )}
            <button className={lit('new', !hasGame)} autoFocus={home && !hasGame} onClick={() => setScreen('new')} title={home ? undefined : 'New game'}>
              <Icon name="egg" />
              <b>New game</b>
              {home && waiting && <small>a world sent to you is waiting</small>}
            </button>
            <button className={lit('load')} onClick={() => setScreen('load')} title={home ? undefined : 'Load game'}>
              <Icon name="drawer" />
              <b>Load game</b>
            </button>
            <button className={lit('codex')} onClick={() => setScreen('codex')} title={home ? undefined : 'Codex'}>
              <Icon name="book" />
              <b>Codex</b>
              {home && <small>{codexLine}</small>}
            </button>
            <button className={lit('settings')} onClick={() => setScreen('settings')} title={home ? undefined : 'Settings'}>
              <Icon name="gear" />
              <b>Settings</b>
            </button>
            <button className={lit('controls')} onClick={() => setScreen('controls')} title={home ? undefined : 'Controls'}>
              <Icon name="mouse" />
              <b>Controls</b>
            </button>
            <button onClick={() => !quitGame() && setScreen('bye')} title={home ? undefined : 'Quit'}>
              <Icon name="quit" />
              <b>Quit</b>
            </button>
          </nav>
          {/* (the game lowered the graphics itself: said once, under the buttons so none of them moves
              when it is dismissed) */}
          {home && <LoweredNotice onSettings={() => setScreen('settings')} />}
          <footer className="mm-foot">
            v{pkg.version} · your game is kept in this browser as you play ·{' '}
            {SAFE ? (
              <>
                safe mode: the lowest graphics and no backdrop, for this visit · <a href={location.pathname}>leave safe mode</a>
              </>
            ) : (
              <a href="?safe=1" title="opens the game with the lowest graphics and no 3D backdrop, for one visit">safe mode</a>
            )}
          </footer>
        </div>
        {!home && (
          <section className="mm-sub glass" aria-label={TITLES[screen]}>
            <div className="mm-sub-head">
              <h2>{TITLES[screen]}</h2>
              <button className="round close" onClick={() => setScreen('home')} aria-label="Back to the menu" title="Back to the menu (Esc)">
                <Icon name="close" />
              </button>
            </div>
            <div className="mm-sub-body">
              {screen === 'new' && <NewGamePanel onPreview={onPreview} onStart={beginNewGame} staged={backdrop} slow={noGpu === true || dropped} />}
              {screen === 'load' && <SavesPanel mode="load" />}
              {screen === 'codex' && <CodexPanel onPlay={(c) => void playChallenge(c)} />}
              {screen === 'settings' && <SettingsPanel />}
              {screen === 'controls' && <ControlsPanel />}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
