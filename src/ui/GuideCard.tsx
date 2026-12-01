/**
 * The guided first game's card (the steps are guide.ts'): over whichever screen is up, it says what to do
 * next and marks where (each control it points at carries a `data-guide` naming its spot). Most steps move
 * on by themselves, as the player does what they ask. The hunter is the guide's to find: it runs time on
 * at 16× until a hunter goes after the player's line (or the line goes hunting), then slows to 1× and
 * follows the hunt to its end.
 */
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { advance, lineOf, lineSpecies, moveOn, useGuide, watchHunt, GUIDE_GENERATIONS, GUIDE_YEAR, HUNT_PATIENCE, LOOK_SPEED, WATCH_LONG, type GuideRun, type Watch } from './guide';
import { useProfile } from './profile';
import { useStore } from './store';
import { getWorld, useWorldUi } from '../world/worldStore';
import { DAY_LENGTH, speciesById, type World } from '../sim/world';

/** The guide's card, while a guided game is being played (hidden: under the menu or a loading screen). */
export function Guide({ hidden }: { hidden: boolean }): ReactElement | null {
  const run = useGuide((s) => s.run);
  const view = useStore((s) => s.view);
  const generation = useStore((s) => s.nodes[s.currentId].generation);
  const genome = useStore((s) => s.nodes[s.currentId].genome);
  const seed = useStore((s) => s.game.setup.worldSeed);
  const time = useWorldUi((s) => s.snapshot?.time);
  const chron = useWorldUi((s) => s.chronicle);
  const ff = useWorldUi((s) => s.ff);
  const ours = !!run && run.seed === seed >>> 0;
  const inWorld = view === 'world' && time !== undefined;

  // each step moved on as what it asks is done
  useEffect(() => {
    if (!run || !ours) return;
    const line = run.step === 'release' && inWorld ? lineOf(getWorld(), genome) : null;
    const next = advance(run, { view, generation, line, chronicle: chron ? chron.seconds : null });
    if (next === run) return;
    // (let in: no more are let in at the next click on the ground)
    if (run.step === 'release') useWorldUi.getState().setPlacing(null);
    useGuide.getState().set(next);
  }, [run, ours, view, generation, genome, inWorld, time, chron]);

  const watch = useHunterWatch(run, ours && inWorld && !hidden && run?.step === 'hunter', time);

  // the controls it points at, marked
  const spot = ours && run ? spotOf(run, view) : null;
  useEffect(() => {
    if (!spot || hidden) return;
    let marked: Element[] = [];
    const mark = () => {
      const now = Array.from(document.querySelectorAll(`[data-guide~="${spot}"]`));
      for (const el of marked) if (!now.includes(el)) el.removeAttribute('data-spot');
      for (const el of now) el.setAttribute('data-spot', '');
      marked = now;
    };
    mark();
    // (a menu opened, a card shown: what it points at comes and goes)
    const t = setInterval(mark, 250);
    return () => {
      clearInterval(t);
      for (const el of marked) el.removeAttribute('data-spot');
    };
  }, [spot, hidden]);

  if (!run || !ours || hidden || view === 'menu') return null;
  const leave = () => {
    useProfile.getState().setGuide('done');
    useGuide.getState().clear();
  };
  const on = () => {
    const ui = useWorldUi.getState();
    // (time back to its own pace, if the guide left it running fast)
    if (run.step === 'hunter' && ui.speed === LOOK_SPEED) ui.setSpeed(1);
    useGuide.getState().set(moveOn(run));
  };
  const card = cardOf(run, view, generation - run.gen0, watch, chron ? { seconds: chron.seconds, moments: chron.moments.length } : null, !!ff);
  return (
    <div className={`guide at-${view}`} role="dialog" aria-label="The guide">
      <div className="guide-head">
        <b>{card.title}</b>
        <span className="guide-dots" aria-label={`step ${stepIndex(run)} of 6`}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <i key={i} className={i < stepIndex(run) ? 'done' : i === stepIndex(run) ? 'now' : ''} />
          ))}
        </span>
      </div>
      <p>{card.text}</p>
      {card.more && <p className="guide-more">{card.more}</p>}
      <div className="guide-foot">
        {run.step === 'end' ? (
          <button className="primary" onClick={leave}>Play on</button>
        ) : (
          <>
            <button className="plain guide-leave" onClick={leave} title="the guide is not shown again (Settings can offer it on a later new game)">leave the guide</button>
            {card.next && (
              <button className="primary" onClick={on}>
                {card.next}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * the six steps as numbered for the player (the last card is the sixth's end)
 *
 * @param run - The guided run.
 */
function stepIndex(run: GuideRun): number {
  return { breed: 1, world: 2, release: 2, hunter: 3, pass: 4, chronicle: 5, end: 6 }[run.step];
}

/**
 * Which controls the step points at, on this screen.
 *
 * @param run - The guided run.
 * @param view - The screen showing.
 */
function spotOf(run: GuideRun, view: string): string | null {
  const away = view !== 'world';
  switch (run.step) {
    case 'breed':
      return view === 'breed' ? 'litter' : 'breed-tab';
    case 'world':
      return view === 'breed' ? 'world-tab' : 'breed-tab';
    case 'release':
      return away ? (view === 'breed' ? 'world-tab' : 'breed-tab') : 'release';
    case 'hunter':
      return away ? (view === 'breed' ? 'world-tab' : 'breed-tab') : null;
    case 'pass':
      return away ? (view === 'breed' ? 'world-tab' : 'breed-tab') : 'pass';
    case 'chronicle':
      return away ? null : 'chronicle';
    default:
      return null;
  }
}

interface Card {
  title: string;
  text: string;
  more?: string;
  /** the button that moves on (absent: the step moves on by itself) */
  next?: string;
}

/**
 * What the card says.
 *
 * @param run - The guided run.
 * @param view - The screen showing.
 * @param bred - How many generations have been bred.
 * @param watch - The hunter step's watch.
 * @param chronicle - The last pass's length and moments, or null.
 * @param passing - Whether time is passing fast.
 */
function cardOf(run: GuideRun, view: string, bred: number, watch: WatchState, chronicle: { seconds: number; moments: number } | null, passing: boolean): Card {
  const w = view === 'world' ? getWorld() : null;
  const lineName = w && run.line !== null ? speciesById(w, run.line)?.name ?? 'line' : 'line';
  const toWorld = view === 'studio' ? 'Go back to breeding, then open the World.' : 'Open the World, at the top.';
  switch (run.step) {
    case 'breed':
      if (view !== 'breed') return { title: 'Breed it', text: `Your creature is in the breeder: go back to breeding to finish its ${GUIDE_GENERATIONS} generations.` };
      return bred === 0
        ? { title: 'Breed it', text: 'This is your first creature. On the right are nine of its young, each a little different from it. Click the one you like best: it becomes the parent, and has nine young of its own.', more: `Generation 0 of ${GUIDE_GENERATIONS}.` }
        : { title: 'Breed it', text: 'Again: pick one of its young. Each pick is a generation, and the line drifts toward what you choose. The lineage along the bottom keeps every one, to go back to.', more: `Generation ${Math.min(bred, GUIDE_GENERATIONS)} of ${GUIDE_GENERATIONS}.` };
    case 'world':
      return { title: 'Let it go', text: `${capital(NUMBER_WORDS[GUIDE_GENERATIONS] ?? String(GUIDE_GENERATIONS))} generations on. Now take it to the valley, where it lives or dies by its body. ${toWorld}` };
    case 'release':
      if (view !== 'world') return { title: 'Let it go', text: toWorld };
      return {
        title: 'Let it go',
        text: 'This is the valley: a lake, a river, meadows and woods, and the animals living in them (the census on the left counts them). Let your line in: + release, then your creature, then anywhere — or where I click, and click the ground.',
        more: 'Drag to look round, scroll to zoom.',
      };
    case 'hunter': {
      if (view !== 'world') return { title: 'Watch', text: `Your ${lineName} are in the valley. ${toWorld}` };
      const t = watch.watch;
      if (!t || t.kind === 'looking') {
        return {
          title: 'Watch',
          text: `Your ${lineName} are in the valley, finding food and keeping to their kind. Hunters live here too. Time runs at ${LOOK_SPEED}× until one finds them.`,
          more: watch.patient ? 'No hunter has found them yet. Wait on, or go on without one.' : 'Click any animal to see what it is doing.',
          ...(watch.patient ? { next: 'go on' } : {}),
        };
      }
      if (t.kind === 'gone') return { title: 'Gone', text: `Your ${lineName} are gone from the valley: hunted, starved, or born too badly made to live. Selection is not kind. You can breed another line and let it in.`, next: 'go on' };
      const hunter = w ? nameOf(w, t.e.hunter) : 'hunter';
      const prey = w ? nameOf(w, t.e.prey) : 'animal';
      if (t.kind === 'watching') {
        const chasing = !!w && (w.creatures.find((c) => c.id === t.e.hunter)?.chaseT ?? 0) > 0;
        return {
          title: 'A hunter',
          text: t.e.ours === 'prey' ? `${capital(an(hunter))} is ${chasing ? 'after' : 'stalking'} one of your ${lineName}. Watch.` : `One of your ${lineName} is ${chasing ? 'running down' : 'stalking'} ${an(prey)}. Watch.`,
          more: 'Time is back at its own pace.',
          ...(watch.long ? { next: 'go on' } : {}),
        };
      }
      const caught = t.how === 'caught';
      return {
        title: caught ? 'Caught' : 'Got away',
        text:
          t.e.ours === 'prey'
            ? caught
              ? `The ${hunter} caught it. Hunters take the slow, the careless and the badly made first, and the rest of your line breeds: over the generations it changes under them. That is selection.`
              : 'It got away. The ones that get away are the ones that breed: over the generations a hunted line grows faster, warier or harder to catch.'
            : caught
              ? `It made its kill. Its line lives by how well its body hunts.`
              : `Its ${prey} got away. A hunter that misses too often goes hungry.`,
        next: 'next',
      };
    }
    case 'pass':
      if (view !== 'world') return { title: 'Pass a year', text: `Back to the valley: ${toWorld}` };
      if (passing) return { title: 'Pass a year', text: 'The year runs at full speed. Its news comes when it is done.' };
      return {
        title: 'Pass a year',
        text: 'Evolution takes generations. Let a year go by: ⏩ pass time, then pass a year. The valley runs on at full speed while you wait, and then you see what happened.',
        ...(chronicle !== null && chronicle.seconds < GUIDE_YEAR * 0.99 ? { more: `That was ${days(chronicle.seconds)}: pass a whole year to see what a year does.` } : {}),
      };
    case 'chronicle': {
      // (what became of the player's own line, in the year)
      const kin = w && run.line !== null ? [...lineSpecies(w, run.line)].map((id) => speciesById(w, id)?.alive ?? 0).filter((n) => n > 0) : [];
      const alive = kin.reduce((a, b) => a + b, 0);
      return {
        title: 'What the year did',
        text: `Who was born and who died, and of what, and any species that arose or died out${chronicle && chronicle.moments > 0 ? '; then the year’s moments, replayed (click one to see its species)' : ''}.`,
        more:
          !w || run.line === null
            ? undefined
            : alive === 0
              ? `Your ${lineName} died out in it. Breed another line and let it in, or take one of the valley’s own home and breed from that.`
              : `Your ${lineName} number ${alive} now${kin.length > 1 ? `, in ${kin.length} species: it has split` : ''}.`,
        next: 'next',
      };
    }
    default:
      return {
        title: 'That is the game',
        text: 'Breed, release, watch, pass time. Take a creature home from the valley to breed it on, and let its line back in. The codex keeps what your worlds discover, in every game, and each discovery earns insight, which opens new kinds of animal, planets and scenarios.',
        more: 'Esc opens the menu: save, load, settings.',
      };
  }
}

interface WatchState {
  watch: Watch | null;
  /** it has looked for a hunter long enough to offer to go on without one */
  patient: boolean;
  /** the hunt has been watched long enough to offer to go on before it ends */
  long: boolean;
}

/**
 * The hunter step's watch (guide.ts watchHunt), a look taken on each new frame of the world while `on`,
 * and what it asks of the clock and the camera done (unless a moment has them, or photo mode).
 *
 * @param run - The guided run, or null.
 * @param on - Whether to watch.
 * @param time - The world's time, in sim seconds.
 */
function useHunterWatch(run: GuideRun | null, on: boolean, time: number | undefined): WatchState {
  const [watch, setWatch] = useState<Watch | null>(null);
  const cur = useRef<Watch | null>(null);
  // (a new step, or a run begun afresh: start looking again)
  const stepKey = run ? `${run.seed}:${run.step}:${run.line}` : '';
  useEffect(() => {
    cur.current = null;
    setWatch(null);
  }, [stepKey]);
  useEffect(() => {
    if (!on || !run || run.line === null || time === undefined) return;
    const w = getWorld();
    const ui = useWorldUi.getState();
    const r = watchHunt(cur.current, w, lineSpecies(w, run.line));
    if (!ui.moment && !ui.photo) {
      // (back to looking after a hunter lost interest: fast again, unless the player set the pace meanwhile)
      if (r.speed !== undefined && (r.speed === 1 || cur.current === null || ui.speed === 1)) ui.setSpeed(r.speed);
      const sel = ui.selected === null ? undefined : w.creatures.find((c) => c.id === ui.selected);
      const follow = r.follow ?? (r.refollow !== undefined && ui.follow && (!sel || !sel.alive) ? r.refollow : undefined);
      if (follow !== undefined) {
        ui.pick(follow);
        ui.setFollow(true);
      }
    }
    if (r.watch !== cur.current) {
      cur.current = r.watch;
      setWatch(r.watch);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, time]);
  const t = time ?? 0;
  return {
    watch,
    patient: watch?.kind === 'looking' && t - watch.since > HUNT_PATIENCE,
    long: watch?.kind === 'watching' && t - watch.since > WATCH_LONG,
  };
}

function nameOf(w: World, id: number): string {
  const c = w.creatures.find((x) => x.id === id);
  return (c && speciesById(w, c.species)?.name) || 'animal';
}

const NUMBER_WORDS: Record<number, string> = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five' };

function an(name: string): string {
  return (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + name;
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * "half a day", "3 days"
 *
 * @param seconds - The length, in sim seconds.
 */
function days(seconds: number): string {
  const d = seconds / DAY_LENGTH;
  if (d < 0.75) return 'less than a day';
  const n = Math.round(d);
  return n === 1 ? 'a day' : `${n} days`;
}
