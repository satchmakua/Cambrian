/**
 * The share card: what can be taken out of a world and sent to someone.
 *
 *   The world     a link that starts anyone in this same valley or planet, as it was on its first day
 *   A postcard    the view as it stands, with a species' card laid over it, saved as a picture
 *   A clip        the species' line changing, from its founder to what it is now
 *
 * The postcard shown is the one that is saved: taken as the card opens, again when another species is chosen,
 * and whenever the view is taken afresh. The clip plays in its tile as it is recorded, and stands there after.
 */
import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { speciesProfile } from '../sim/evolution';
import { lineFilm, thinned } from '../sim/moments';
import { dayNumber, seasonOf, speciesById, yearNumber, type FilmFrame } from '../sim/world';
import { Icon } from '../ui/menu/icons';
import { onlyHere, worldFacts, worldLink } from '../ui/worldLink';
import { portraitOf, usePortrait } from '../viewer/portrait';
import { CLIP_BODIES, CLIP_H, CLIP_W, clipTimeline, type ClipParts } from './clip';
import { POSTCARD_H, POSTCARD_W, coverRect, drawPostcard, loadPicture, postcardFonts } from './postcard';
import { recordClip, type ClipFile } from './recordClip';
import { cardWords } from './speciesWords';
import { usePanel } from './usePanel';
import { withStill } from './WorldScene';
import { getWorld, isPlanet, useWorldUi, worldSetup } from './worldStore';

/** how many of a line's bodies the clip's strip shows, before it is recorded */
const STRIP = 4;

/**
 * A species' name as part of a file's: its letters and digits, the rest as hyphens.
 *
 * @param name - The species' name.
 * @returns The name for a file.
 */
function fileName(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'species';
}

/** The view as it was taken, cut to a postcard's shape, and when. */
interface Still {
  view: HTMLCanvasElement;
  /** the world's clock when it was taken (sim s) */
  t: number;
}

/** A postcard as drawn: the picture, and the name its file is saved under. */
interface Shot {
  url: string;
  file: string;
}

/** A clip as recorded: the video, the name its file is saved under, its kind and how long it runs. */
interface Reel {
  url: string;
  file: string;
  kind: 'mp4' | 'webm';
  seconds: number;
}

/**
 * The view as it stands, cut to a postcard's shape.
 *
 * @returns The still, or null until the world is up.
 */
function takeStill(): Still | null {
  const view = document.createElement('canvas');
  view.width = POSTCARD_W;
  view.height = POSTCARD_H;
  const ctx = view.getContext('2d');
  if (!ctx) return null;
  const ok = withStill((scene) => {
    const c = coverRect(scene.width, scene.height, POSTCARD_W, POSTCARD_H);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(scene, c.x, c.y, c.w, c.h, 0, 0, POSTCARD_W, POSTCARD_H);
  });
  return ok ? { view, t: getWorld().time } : null;
}

/** One body of a line, small, with the day it was that. */
function StripFrame({ f }: { f: FilmFrame }) {
  // (drawn next, as the card being looked at: a picture that waits its turn waits for the page to be idle,
  // and a world that is running seldom is)
  const url = usePortrait(f.genome, true);
  return (
    <figure>
      {url ? <img src={url} alt="" /> : <div className="ph" />}
      <figcaption>day {dayNumber(f.t)}</figcaption>
    </figure>
  );
}

/** Props for {@link ShareCard}. */
export interface ShareCardProps {
  /** The species to show first: the one whose card is open, or the selected creature's (null: the most numerous). */
  preferred: number | null;
  /** Called to put the camera on a living member of a species, and follow it. */
  onFollow: (species: number) => void;
  /** Called when the card is closed. */
  onClose: () => void;
}

/** The share card: the world as a link, a postcard of a species, and a clip of its line. */
export function ShareCard({ preferred, onFollow, onClose }: ShareCardProps): ReactElement {
  const panel = usePanel('share-card');
  const w = getWorld();
  const planet = isPlanet(w);
  const place = planet ? 'planet' : 'valley';
  // (the game's set-up is replaced whenever its world is: a new seed, a file opened)
  const setup = worldSetup();
  const link = useMemo(() => worldLink(setup, location.href), [setup]);
  const facts = useMemo(() => worldFacts(setup), [setup]);
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');
  const field = useRef<HTMLInputElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied('yes');
    } catch {
      // (a browser that will not copy: the link is selected, to copy by hand)
      field.current?.select();
      setCopied('failed');
    }
  };

  // the species the postcard and the clip are of: the living, most numerous first (and the one asked for,
  // living or not)
  const living = w.species.filter((s) => s.alive > 0).sort((a, b) => b.alive - a.alive || a.id - b.id);
  const [species, setSpecies] = useState<number | null>(() => (preferred !== null && speciesById(w, preferred) ? preferred : living[0]?.id ?? null));
  const chosen = species !== null ? speciesById(w, species) : undefined;
  const listed = chosen && !living.includes(chosen) ? [chosen, ...living] : living;

  // the postcard: the still is kept, so another species' card is laid over the same view
  const still = useRef<Still | null>(null);
  const [shot, setShot] = useState<Shot | null>(null);
  const [busy, setBusy] = useState(false);
  const job = useRef(0);
  const compose = useCallback(
    async (retake: boolean) => {
      const mine = ++job.current;
      setBusy(true);
      try {
        await postcardFonts();
        const world = getWorld();
        const p = species !== null ? speciesProfile(world, species) : null;
        if (!p) return;
        if (retake || !still.current) still.current = takeStill() ?? still.current;
        const view = still.current;
        if (!view) return;
        const say = cardWords(p);
        const [now, founder] = await Promise.all([portraitOf(p.now, true).then(loadPicture), say.captions[0] !== null ? portraitOf(p.founder, true).then(loadPicture) : null]);
        if (mine !== job.current) return;
        const canvas = document.createElement('canvas');
        canvas.width = POSTCARD_W;
        canvas.height = POSTCARD_H;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const where = worldFacts(worldSetup());
        const season = isPlanet(world) ? '' : ` · ${seasonOf(view.t)}`;
        drawPostcard(ctx, { still: view.view, name: p.name, hue: p.hue, words: say, founder, now, place: `${where[0]} · ${where[1]}`, when: `Year ${yearNumber(view.t)} · day ${dayNumber(view.t)}${season}` });
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
        if (!blob || mine !== job.current) return;
        const next = { url: URL.createObjectURL(blob), file: `cambrian-postcard-${fileName(p.name)}-day${dayNumber(view.t)}.png` };
        setShot((old) => {
          if (old) URL.revokeObjectURL(old.url);
          return next;
        });
      } finally {
        if (mine === job.current) setBusy(false);
      }
    },
    [species],
  );
  useEffect(() => {
    void compose(false);
  }, [compose]);
  // (the last picture is let go with the card)
  const last = useRef<Shot | null>(null);
  last.current = shot;
  useEffect(
    () => () => {
      job.current++;
      if (last.current) URL.revokeObjectURL(last.current.url);
    },
    [],
  );
  const save = () => {
    if (!shot) return;
    const a = document.createElement('a');
    a.href = shot.url;
    a.download = shot.file;
    a.click();
    useWorldUi.getState().notify('Postcard saved');
  };

  // the clip: the line down to this species, a few of its bodies in order
  const film = chosen ? lineFilm(w, chosen) : [];
  const strip = thinned(film, STRIP);
  const bodies = Math.min(film.length, CLIP_BODIES);
  const runs = Math.round(clipTimeline(bodies).total / 1000);
  // it is drawn on this canvas as it is recorded, so it is watched as it is made; then the video stands there
  const paper = useRef<HTMLCanvasElement>(null);
  const [reel, setReel] = useState<Reel | null>(null);
  // (no: none is being made · ready: its bodies are being got ready · yes: it is being recorded · failed: the
  // browser would not record it · unseen: the game went out of view while it was being made)
  const [rolling, setRolling] = useState<'no' | 'ready' | 'yes' | 'failed' | 'unseen'>('no');
  const making = rolling === 'ready' || rolling === 'yes';
  // (the recording wanted now: one under way is dropped when another is asked for, or the species changes)
  const take = useRef(0);
  const record = async () => {
    const canvas = paper.current;
    const world = getWorld();
    const sp = species !== null ? speciesById(world, species) : undefined;
    const p = species !== null ? speciesProfile(world, species) : null;
    if (!canvas || !sp || !p) return;
    const mine = ++take.current;
    setRolling('ready');
    const line = thinned(lineFilm(world, sp), CLIP_BODIES);
    const say = cardWords(p);
    const where = worldFacts(worldSetup());
    // (the world runs on while the clip is made: the clip and its file say the day it was asked for)
    const at = world.time;
    const season = isPlanet(world) ? '' : ` · ${seasonOf(at)}`;
    const parts: ClipParts = {
      name: p.name,
      hue: p.hue,
      // (the first and the last are called what its card calls them)
      stops: line.map((f, k) => ({ day: dayNumber(f.t), gen: f.gen, note: line.length < 2 ? say.captions[1] : k === 0 ? 'its founder' : k === line.length - 1 ? (p.extinctAt !== null ? 'its last' : 'now') : undefined })),
      closing: say.since ?? say.life,
      place: `${where[0]} · ${where[1]}`,
      when: `Year ${yearNumber(at)} · day ${dayNumber(at)}${season}`,
    };
    // (a page out of view draws nothing, so what was recorded there would stand still: the recording is
    // dropped instead, and the card says why)
    const hidden = (): void => {
      if (document.visibilityState !== 'hidden' || mine !== take.current) return;
      take.current++;
      setRolling('unseen');
    };
    document.addEventListener('visibilitychange', hidden);
    let made: ClipFile | null = null;
    try {
      made = await recordClip(canvas, parts, line.map((f) => f.genome), () => mine === take.current, () => mine === take.current && setRolling('yes'));
    } catch {
      made = null;
    } finally {
      document.removeEventListener('visibilitychange', hidden);
    }
    if (mine !== take.current) return;
    if (!made) {
      setRolling('failed');
      return;
    }
    const next: Reel = { url: URL.createObjectURL(made.blob), file: `cambrian-clip-${fileName(p.name)}-day${dayNumber(at)}.${made.format.ext}`, kind: made.format.ext, seconds: Math.round(made.ms / 1000) };
    setReel((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return next;
    });
    setRolling('no');
  };
  // (another species chosen: the clip of the last one goes, and a recording of it stops)
  useEffect(() => {
    take.current++;
    setRolling('no');
    setReel((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return null;
    });
  }, [species]);
  // (and with the card)
  const lastReel = useRef<Reel | null>(null);
  lastReel.current = reel;
  useEffect(
    () => () => {
      take.current++;
      if (lastReel.current) URL.revokeObjectURL(lastReel.current.url);
    },
    [],
  );
  const saveClip = () => {
    if (!reel) return;
    const a = document.createElement('a');
    a.href = reel.url;
    a.download = reel.file;
    a.click();
    useWorldUi.getState().notify('Clip saved');
  };
  const stripShown = !making && !reel;

  return (
    <aside className={`share-card${panel.folded ? ' folded' : ''}`} ref={panel.ref} aria-label="Share">
      <div className={`critter-head ${panel.head.className}`} onPointerDown={panel.head.onPointerDown} onDoubleClick={panel.head.onDoubleClick} title="drag to move it; double-click to put it back">
        <h3>Share</h3>
        <button className="fold" onClick={() => panel.fold()} title={panel.folded ? 'open the card' : 'fold the card away'} aria-label={panel.folded ? 'Open the card' : 'Fold the card'}>
          <Icon name={panel.folded ? 'unfold' : 'fold'} />
        </button>
        <button onClick={onClose} className="round close" title="close" aria-label="Close">
          <Icon name="close" />
        </button>
      </div>

      <h4>
        <Icon name="link" /> This {place}, as a link
      </h4>
      <p className="share-facts">{facts.join(' · ')}</p>
      <div className="share-link">
        <input ref={field} readOnly value={link} aria-label={`A link to this ${place}`} spellCheck={false} onFocus={(e) => e.target.select()} />
        <button className="primary" onClick={() => void copy()}>
          <Icon name="copy" /> {copied === 'yes' ? 'Copied' : 'Copy link'}
        </button>
      </div>
      <p className="share-note" role="status">
        {copied === 'failed'
          ? 'The browser would not copy it: it is selected, to copy by hand.'
          : `It opens this ${place} as it began: the same ground, the same founders. What has happened here since stays yours.${onlyHere(location.href) ? ' This copy of the game runs on this computer alone: anyone else pastes the link into New game.' : ''}`}
      </p>

      <div className="share-of">
        <h4>
          <Icon name="picture" /> A species, to send
        </h4>
        <div className="share-pick">
          <select value={species ?? ''} aria-label="Which species" onChange={(e) => setSpecies(Number(e.target.value))} disabled={listed.length === 0}>
            {listed.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.alive > 0 ? ` · ${s.alive}` : ' · gone'}
              </option>
            ))}
          </select>
          <button onClick={() => species !== null && onFollow(species)} disabled={!chosen || chosen.alive === 0} title="the camera goes to one of them: then take the postcard again">
            follow one
          </button>
        </div>
      </div>
      <div className="share-tiles">
        <section className="share-tile">
          <div className={`share-shot${busy ? ' taking' : ''}`}>{shot ? <img src={shot.url} alt={`A postcard of ${chosen?.name ?? 'the world'}`} /> : <span>{listed.length === 0 ? 'Nothing lives here yet.' : 'Taking the picture…'}</span>}</div>
          <b>A postcard</b>
          <small>The view as it stands, with its card. Frame it, then take it again.</small>
          <div className="share-do">
            <button onClick={() => void compose(true)} disabled={species === null} title="take the view again, as it is now">
              <Icon name="again" /> Retake
            </button>
            <button onClick={save} disabled={!shot} title="save the postcard as a picture">
              <Icon name="save" /> Save
            </button>
          </div>
        </section>
        <section className="share-tile">
          {stripShown && <div className="share-strip">{strip.length === 0 ? <span>No line to show yet.</span> : strip.map((f) => <StripFrame key={`${f.t}`} f={f} />)}</div>}
          <div className={`share-shot${stripShown ? ' away' : ''}`}>
            <canvas ref={paper} width={CLIP_W} height={CLIP_H} className={making ? '' : 'away'} role="img" aria-label={`A clip of ${chosen?.name ?? 'a species'}, being recorded`} />
            {reel && !making && (
              <video
                key={reel.url}
                src={reel.url}
                muted
                playsInline
                autoPlay
                aria-label={`A clip of ${chosen?.name ?? 'a species'}`}
                title="play it again"
                onClick={(e) => {
                  e.currentTarget.currentTime = 0;
                  void e.currentTarget.play();
                }}
              />
            )}
          </div>
          <b>A clip</b>
          <small role="status">
            {rolling === 'ready'
              ? 'Getting its bodies ready…'
              : rolling === 'yes'
                ? `Recording it as it plays: ${runs} seconds.`
                : rolling === 'failed'
                ? 'This browser would not record it: there is no clip to save here.'
                : rolling === 'unseen'
                ? 'It stopped when the game went out of view: a clip is recorded as it plays. Record it again.'
                : reel
                  ? `${reel.seconds} seconds, ${reel.kind === 'mp4' ? 'an MP4' : 'a WebM'}. Click it to play it again.`
                  : film.length > 1
                    ? `Its line changing, from its founder to now: ${bodies} bodies, ${runs} seconds.`
                    : `Its line has not changed since its founder: ${runs} seconds of it as it is.`}
          </small>
          <div className="share-do">
            <button onClick={() => void record()} disabled={strip.length === 0 || making} title={reel ? 'record the clip again, as its line stands now' : 'record the clip: it plays here as it is recorded'}>
              <Icon name={reel && !making ? 'again' : 'record'} /> {making ? 'Recording…' : reel ? 'Again' : 'Record'}
            </button>
            {reel && !making && (
              <button onClick={saveClip} title="save the clip as a video">
                <Icon name="save" /> Save
              </button>
            )}
          </div>
        </section>
      </div>
    </aside>
  );
}
