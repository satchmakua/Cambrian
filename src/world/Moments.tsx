/**
 * Moments on the World screen (sim/moments.ts): a split, a new name, a discovery or the end of a line, seen
 * as it happens. The screen marks the world as it watches it; each moment since the last mark is queued and
 * shown in turn: time slowed to its own pace for the while, the camera turned to one of the species it is of
 * (the documentary's director holds its cut meanwhile), and a card with the ancestor's body turning into the
 * descendant's — the line's film, frame dissolving into frame. A pass of time's moments are its chronicle's
 * (ChronicleMoments), replayed in a few seconds as it ends.
 */
import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DAY_LENGTH, YEAR_DAYS, dayNumber, yearNumber, type FilmFrame, type World } from '../sim/world';
import { momentsSince, replayOf, type Mark, type Moment } from '../sim/moments';
import { usePortrait } from '../viewer/portrait';
import { useSettings } from '../ui/settings';
import { getWorld, useWorldUi } from './worldStore';
import { Icon } from '../ui/menu/icons';

/** how long a moment is shown (ms), and the most waiting to be */
const MOMENT_MS = 7500;
const QUEUE_MOST = 4;

const markOf = (w: World): Mark => ({ time: w.time, species: w.species.map((s) => ({ id: s.id, extinctAt: s.extinctAt })) });

/**
 * "year 3, day 7"
 *
 * @param t - The time, in sim seconds.
 */
export function whenWords(t: number): string {
  return `year ${yearNumber(t)}, day ${((dayNumber(t) - 1) % YEAR_DAYS) + 1}`;
}

/**
 * The moments as they come, one at a time: the one showing (null: none), how to wave it on, and whether a
 * moment (by its key) is showing or waiting to be.
 *
 * @param time - The world's time, in sim seconds.
 * @param epoch - The world's epoch, changed when the world is replaced.
 */
export function useLiveMoments(time: number | undefined, epoch: number): { moment: Moment | null; next: () => void; holds: (key: string) => boolean } {
  const on = useSettings((s) => s.gameplay.moments);
  const marks = useRef<Mark | null>(null);
  const queue = useRef<Moment[]>([]);
  const showing = useRef<Moment | null>(null);
  const [moment, setMoment] = useState<Moment | null>(null);
  // the pace time was going at before a moment slowed it (null: it was not slowed)
  const slowedFrom = useRef<number | null>(null);
  const show = (m: Moment | null) => {
    showing.current = m;
    setMoment(m);
    const ui = useWorldUi.getState();
    ui.setMoment(m?.key ?? null);
    if (!m) {
      // (the last one over: time goes back to its pace, unless it was changed meanwhile)
      if (slowedFrom.current !== null && ui.speed === 1) ui.setSpeed(slowedFrom.current);
      slowedFrom.current = null;
      return;
    }
    if (ui.running && ui.speed > 1) {
      if (slowedFrom.current === null) slowedFrom.current = ui.speed;
      ui.setSpeed(1);
    }
    // the camera to one of its species (the end of a line has none left to turn to)
    const w = getWorld();
    const c = m.kind === 'lost' ? undefined : w.creatures.filter((x) => x.alive && x.species === m.species).sort((a, b) => a.id - b.id)[0];
    if (c && !ui.photo) {
      ui.select(c.id);
      ui.setFollow(true);
    }
  };
  const next = () => show(queue.current.shift() ?? null);
  // (a new world, or one opened: marked afresh, and nothing of the last one's shown)
  useEffect(() => {
    marks.current = null;
    queue.current = [];
    if (showing.current) show(null);
  }, [epoch]);
  useEffect(() => {
    if (time === undefined) return;
    const w = getWorld();
    const ui = useWorldUi.getState();
    const m = marks.current;
    marks.current = markOf(w);
    // (a pass of time under way or just over, or the clock moved by hand: marked afresh — a pass's moments are
    // its chronicle's)
    if (ui.ff || !m || w.time < m.time || w.time - m.time > 2 * DAY_LENGTH) return;
    const fresh = momentsSince(m, w);
    if (!on || ui.photo || fresh.length === 0) return;
    queue.current.push(...fresh);
    // (too many at once: the oldest splits and new names go first; a discovery is never dropped)
    while (queue.current.length > QUEUE_MOST) {
      const k = queue.current.findIndex((x) => x.kind !== 'discovery');
      queue.current.splice(k < 0 ? 0 : k, 1);
    }
    if (!showing.current) next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [time]);
  // each shown for a while, then the next
  useEffect(() => {
    if (!moment) return;
    const t = setTimeout(next, MOMENT_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moment]);
  // (switched off in the settings: whatever is showing and waiting goes)
  useEffect(() => {
    if (on) return;
    queue.current = [];
    if (showing.current) show(null);
  }, [on]);
  // (leaving the World: time's pace as it was)
  useEffect(
    () => () => {
      const ui = useWorldUi.getState();
      if (slowedFrom.current !== null && ui.speed === 1) ui.setSpeed(slowedFrom.current);
      ui.setMoment(null);
    },
    [],
  );
  // (it reads only refs, so one function serves every render)
  const holds = useCallback((key: string) => showing.current?.key === key || queue.current.some((m) => m.key === key), []);
  return { moment, next, holds };
}

/**
 * A body turning into another: the frames of a film, each dissolving into the next (`step` ms apart), once
 * through, resting on the last. A frame whose portrait is not drawn yet is waited for.
 */
export function Morph({ frames, step = 950, lost = false }: { frames: FilmFrame[]; step?: number; lost?: boolean }): ReactElement {
  const [at, setAt] = useState(0);
  const [ready, setReady] = useState<Set<number>>(() => new Set());
  useEffect(() => {
    setAt(0);
    setReady(new Set());
  }, [frames]);
  useEffect(() => {
    if (at >= frames.length - 1 || !ready.has(at + 1) || !ready.has(at)) return;
    const t = setTimeout(() => setAt(at + 1), step);
    return () => clearTimeout(t);
  }, [at, ready, frames, step]);
  const f = frames[at];
  return (
    <figure className={`morph${lost && at === frames.length - 1 ? ' lost' : ''}`}>
      <div className="morph-frames">
        {frames.map((fr, k) => (
          <MorphFrame key={k} f={fr} on={k === at} onReady={() => setReady((r) => (r.has(k) ? r : new Set(r).add(k)))} />
        ))}
      </div>
      {f && (
        <figcaption>
          day {dayNumber(f.t)}
          {f.gen > 0 ? ` · gen ${f.gen}` : ''}
        </figcaption>
      )}
    </figure>
  );
}

function MorphFrame({ f, on, onReady }: { f: FilmFrame; on: boolean; onReady: () => void }) {
  const url = usePortrait(f.genome, true);
  useEffect(() => {
    if (url) onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  return url ? <img src={url} alt="" className={on ? 'on' : ''} /> : null;
}

const KIND_WORD: Record<Moment['kind'], string> = { split: 'A split', renamed: 'A new name', discovery: 'Discovery', lost: 'Died out' };

/** The moment shown: what it was, when, and its bodies. `extra`: a line under it (a discovery's insight). */
export function MomentCard({ m, extra, onSee, onClose }: { m: Moment; extra?: string; onSee?: () => void; onClose: () => void }): ReactElement {
  return (
    <div className={`moment moment-${m.kind}`} key={m.key}>
      {m.frames.length > 0 && <Morph frames={m.frames} lost={m.kind === 'lost'} />}
      <div className="moment-text">
        <b>{KIND_WORD[m.kind]}</b> <span className="moment-when">{whenWords(m.t)}</span>
        <h4>{m.title}</h4>
        <p>{m.text.charAt(0).toUpperCase() + m.text.slice(1)}.</p>
        {extra && <small>{extra}</small>}
        <div className="moment-actions">
          {onSee && m.species >= 0 && <button onClick={onSee}>see</button>}
          <button onClick={onClose} className="round close" title="on to the next (or none)" aria-label="Close"><Icon name="close" /></button>
        </div>
      </div>
    </div>
  );
}

/** how long each is shown in the replay (ms) */
const REPLAY_EACH = 2600;

/**
 * The end of a pass's chronicle: its moments replayed, one after another, in a few seconds, then a row of
 * them to look at again.
 */
export function ChronicleMoments({ moments, onSee }: { moments: readonly Moment[]; onSee: (species: number) => void }): ReactElement | null {
  const shown = useMemo(() => replayOf(moments), [moments]);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing) return;
    if (at >= shown.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setAt(at + 1), REPLAY_EACH);
    return () => clearTimeout(t);
  }, [at, playing, shown.length]);
  if (shown.length === 0) return null;
  const m = shown[Math.min(at, shown.length - 1)];
  return (
    <div className="chron-moments">
      <h4>
        What happened{moments.length > shown.length ? <small> · {shown.length} of {moments.length} moments</small> : null}
        {!playing && shown.length > 1 && (
          <button className="plain" onClick={() => (setAt(0), setPlaying(true))} title="see them again">
            <Icon name="again" /> replay
          </button>
        )}
      </h4>
      <div className={`moment moment-${m.kind} in-chronicle`} key={m.key}>
        {m.frames.length > 0 && <Morph frames={m.frames} step={Math.max(260, Math.floor((REPLAY_EACH - 500) / Math.max(1, m.frames.length)))} lost={m.kind === 'lost'} />}
        <div className="moment-text">
          <b>{KIND_WORD[m.kind]}</b> <span className="moment-when">{whenWords(m.t)}</span>
          <h4>{m.title}</h4>
          <p>{m.text.charAt(0).toUpperCase() + m.text.slice(1)}.</p>
          {m.species >= 0 && m.kind !== 'lost' && <button className="link" onClick={() => onSee(m.species)}>its record</button>}
        </div>
      </div>
      {shown.length > 1 && (
        <div className="chron-dots">
          {shown.map((x, i) => (
            <button key={x.key} className={`dot dot-${x.kind}${i === at ? ' on' : ''}`} title={`${whenWords(x.t)}: ${x.title}`} onClick={() => (setAt(i), setPlaying(false))} aria-label={x.title} />
          ))}
        </div>
      )}
    </div>
  );
}
