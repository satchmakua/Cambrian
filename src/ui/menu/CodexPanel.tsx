/**
 * The codex, on the main menu: what the player's worlds have discovered across every game (ui/profile.ts),
 * the insight it earned and what it buys, the sandbox, and this week's challenge with a place to compare
 * result codes. The profile is kept in this browser; it can be written to a file and read back from one.
 */
import { type ReactElement, useMemo, useRef, useState } from 'react';
import { DISCOVERIES } from '../../sim/discoveries';
import { PLANET_PRESETS } from '../../sim/planetDesign';
import { scenarioById, SCENARIOS } from '../../sim/scenarios';
import { better, readResult, thisWeek, type Challenge, type Result } from '../challenge';
import { codexCount, insightOf, parseProfile, serializeProfile, UNLOCKS, useProfile, type Unlock, type UnlockKind } from '../profile';
import { useStore } from '../store';
import { Row, Toggle } from './panels';

const GROUPS: { kind: UnlockKind; title: string }[] = [
  { kind: 'kind', title: 'Kinds of animal' },
  { kind: 'planet', title: 'Planets' },
  { kind: 'extremes', title: 'Planet design' },
  { kind: 'scenario', title: 'Scenarios' },
];

function unlockName(u: Unlock): string {
  if (u.kind === 'planet') return PLANET_PRESETS.find((p) => p.id === u.ref)?.title ?? u.ref;
  if (u.kind === 'scenario') return SCENARIOS.find((s) => s.id === u.ref)?.title ?? u.ref;
  if (u.kind === 'extremes') return 'The sliders’ far ends';
  return u.ref;
}

const resultWords = (r: Result) => `${r.won ? 'won' : 'lost'} on day ${r.day}, with ${r.found} discover${r.found === 1 ? 'y' : 'ies'}`;

/**
 * The Codex screen: the discoveries made, the insight earned and what it unlocks, and the weekly challenge.
 */
export function CodexPanel({ onPlay }: { onPlay: (c: Challenge) => void }): ReactElement {
  const profile = useProfile();
  const hasGame = useStore((s) => s.hasGame);
  const current = useStore((s) => s.game);
  const insight = insightOf(profile);
  const { made, of } = codexCount(profile);
  const week = useMemo(() => thisWeek(), []);
  const sc = scenarioById(week.scenario);
  const mine = profile.results[week.week] ? readResult(profile.results[week.week]) : null;
  const [theirs, setTheirs] = useState('');
  const read = theirs.trim() ? readResult(theirs) : null;
  const [confirm, setConfirm] = useState(false);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const exportProfile = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([serializeProfile(profile)], { type: 'application/json' }));
    a.download = 'cambrian-profile.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const importProfile = async (f: File | undefined) => {
    if (!f) return;
    try {
      useProfile.getState().replace(parseProfile(await f.text()));
      setFileErr(null);
    } catch (e) {
      setFileErr(e instanceof Error ? e.message : 'That file is not a profile.');
    }
  };
  return (
    <div className="codex">
      <p className="codex-sum">
        <b>{insight}</b> insight to spend · <b>{made}</b> of {of} discoveries made
        {profile.earned > 0 && <small> · {profile.earned} earned in all</small>}
      </p>

      <section>
        <h3>This week’s challenge</h3>
        <p className="codex-week">
          <b>{week.week}</b> · {sc?.title} {week.planet ? 'on a planet' : 'in a valley'}, seed {week.seed}
          <br />
          <small>{sc?.goal} The same world for everyone this week; its discoveries earn double.</small>
        </p>
        <div className="codex-play">
          {confirm ? (
            <>
              <span className="warn">This replaces the game in progress (“{current.name}”). Save it first if you want to keep it.</span>
              <button className="primary" onClick={() => onPlay(week)}>Start anyway</button>
              <button className="plain" onClick={() => setConfirm(false)}>Cancel</button>
            </>
          ) : (
            <button className="primary" onClick={() => (hasGame ? setConfirm(true) : onPlay(week))}>Play the challenge</button>
          )}
        </div>
        {mine && (
          <p className="codex-mine">
            Your best this week: {resultWords(mine)} · <code>{profile.results[week.week]}</code>
          </p>
        )}
        <Row label="Compare" hint="Paste someone’s result code to see how theirs went against yours.">
          <input value={theirs} placeholder="2026-W48.three-levels.W.1212.7.K3Q" aria-label="A result code" onChange={(e) => setTheirs(e.target.value)} />
        </Row>
        {theirs.trim() && (
          <p className="codex-theirs">
            {!read
              ? 'That is not a result code (or it was mistyped).'
              : `Theirs: ${resultWords(read)}${read.week !== week.week ? ` (the challenge of ${read.week})` : ''}.` +
                (mine && read.week === mine.week ? ` ${['Yours did worse.', 'A draw.', 'Yours did better.'][better(mine, read) + 1]}` : '')}
          </p>
        )}
      </section>

      <section>
        <h3>Discoveries</h3>
        <ul className="codex-list">
          {DISCOVERIES.map((d) => {
            const e = profile.codex[d.id];
            return (
              <li key={d.id} className={e ? 'made' : 'unmade'}>
                <span className="codex-title">
                  {d.title}
                  {d.planet && <small> · a planet’s</small>}
                </span>
                <span className="codex-text">{e ? `${e.text.charAt(0).toUpperCase()}${e.text.slice(1)}.` : d.hint}</span>
                <span className="codex-meta">
                  {e ? `${new Date(e.first).toLocaleDateString()}${e.times > 1 ? ` · ×${e.times}` : ''}` : `${d.insight} insight`}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3>Unlocks</h3>
        <Row label="Sandbox" hint="Everything open, whatever has been unlocked. Discoveries still count.">
          <Toggle on={profile.sandbox} onChange={(v) => useProfile.getState().setSandbox(v)} label="Sandbox" />
        </Row>
        {GROUPS.map((g) => (
          <div key={g.kind} className="codex-group">
            <h4>{g.title}</h4>
            <div className="codex-unlocks">
              {UNLOCKS.filter((u) => u.kind === g.kind).map((u) => {
                const open = profile.unlocked.includes(u.id);
                return (
                  <button
                    key={u.id}
                    className={open ? 'open' : ''}
                    disabled={open || insight < u.cost}
                    title={open ? 'unlocked' : insight < u.cost ? `${u.cost} insight: discoveries earn it` : `unlock for ${u.cost} insight`}
                    onClick={() => useProfile.getState().buy(u.id)}
                  >
                    {unlockName(u)} <small>{open ? '✓' : `${u.cost}`}</small>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {profile.sandbox && <p className="codex-note">The sandbox is on: everything is open meanwhile.</p>}
        {!profile.sandbox && profile.earned === 0 && <p className="codex-note">Discoveries earn insight: evolve something no founder could do.</p>}
      </section>

      <section>
        <h3>Your profile</h3>
        <p className="codex-note">The codex and the unlocks are kept in this browser, apart from any game. Save them to a file to keep them safe, or to carry them to another browser.</p>
        <div className="codex-play">
          <button className="plain" onClick={exportProfile}>Save to a file</button>
          <button className="plain" onClick={() => fileRef.current?.click()}>Open a file…</button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { void importProfile(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        {fileErr && <small className="warn">{fileErr}</small>}
      </section>
    </div>
  );
}
