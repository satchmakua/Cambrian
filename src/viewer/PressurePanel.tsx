/**
 * Directed-evolution controls (DESIGN §7, M4): set a target with the sliders, choose a
 * number of generations, and Run — the engine fast-forwards toward the target and the
 * result (plus its path) lands in the lineage. 0 on a slider = "don't care".
 */
import { type ReactElement, useState } from 'react';
import { steers, type Pressure } from '../engine/pressures';
import type { CoveringType } from '../engine/genome';
import { Icon } from '../ui/menu/icons';

// only the numeric [-1,1] axes render as sliders (coveringTarget is a separate categorical control)
type NumAxis = Exclude<keyof Pressure, 'coveringTarget'>;
const AXES: { key: NumAxis; label: string; lo: string; hi: string }[] = [
  { key: 'size', label: 'Size', lo: 'small', hi: 'big' },
  { key: 'limbCount', label: 'Limbs', lo: 'fewer', hi: 'more' },
  { key: 'bodyLength', label: 'Body', lo: 'stubby', hi: 'long' },
  { key: 'neck', label: 'Neck', lo: 'short', hi: 'long' },
  { key: 'wings', label: 'Wings', lo: 'none', hi: 'winged' },
  { key: 'aquatic', label: 'Locomotion', lo: 'legs', hi: 'fins' },
  { key: 'predator', label: 'Demeanor', lo: 'prey', hi: 'predator' },
  { key: 'novelty', label: 'Novelty', lo: 'familiar', hi: 'weird' },
];

const COVERINGS: CoveringType[] = ['skin', 'scales', 'fur', 'feathers', 'chitin', 'slime', 'plates', 'crystal'];

/**
 * The directed-evolution panel: a pressure to select by, how far to run it, and the current creature's
 * coherence.
 */
export function PressurePanel({
  pressure,
  onChange,
  onRun,
  coherence,
  onCoherence,
}: {
  pressure: Pressure;
  onChange: (patch: Partial<Pressure>) => void;
  onRun: (generations: number) => number;
  coherence: number;
  onCoherence: (coherence: number) => void;
}): ReactElement {
  const [gens, setGens] = useState(30);
  const [running, setRunning] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const aimed = steers(pressure);

  const run = () => {
    setRunning(true);
    setSaid(null);
    // let "Running…" paint before the synchronous fast-forward
    setTimeout(() => {
      const changed = onRun(gens);
      setRunning(false);
      setSaid(
        changed === 0
          ? `None of ${gens} generations bred anything closer. Push harder, or run longer.`
          : `${changed} of ${gens} generations bred something closer; each is in the lineage.`,
      );
    }, 16);
  };
  const change = (patch: Partial<Pressure>) => {
    setSaid(null);
    onChange(patch);
  };

  return (
    <div className="pressures">
      <div className="pressures-head">Directed evolution</div>
      {/* live structural-coherence dial (M24): 1 = a clean canonical body plan, 0 = let it wander */}
      <label className="axis coherence-steer">
        <span className="axis-label">
          Coherence<em>{coherence.toFixed(2)}</em>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={coherence}
          onChange={(e) => onCoherence(parseFloat(e.target.value))}
        />
        <span className="axis-ends">
          <i>wild</i>
          <i>canonical</i>
        </span>
      </label>
      {AXES.map((a) => {
        const v = pressure[a.key];
        return (
          <label key={a.key} className="axis">
            <span className="axis-label">
              {a.label}
              {v !== 0 && (
                <em>
                  {v > 0 ? '+' : ''}
                  {v.toFixed(1)}
                </em>
              )}
            </span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.1}
              value={v}
              onChange={(e) => change({ [a.key]: parseFloat(e.target.value) } as Partial<Pressure>)}
            />
            <span className="axis-ends">
              <i>{a.lo}</i>
              <i>{a.hi}</i>
            </span>
          </label>
        );
      })}
      <label className="axis covering-steer">
        <span className="axis-label">Covering{pressure.coveringTarget && <em>{pressure.coveringTarget}</em>}</span>
        <select
          value={pressure.coveringTarget ?? ''}
          onChange={(e) => change({ coveringTarget: (e.target.value || null) as CoveringType | null })}
        >
          <option value="">any</option>
          {COVERINGS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <div className="pressures-run">
        <label>
          gens
          <input
            type="number"
            min={1}
            max={120}
            value={gens}
            onChange={(e) => setGens(Math.max(1, Math.min(120, parseInt(e.target.value, 10) || 1)))}
          />
        </label>
        <button
          className="go"
          onClick={run}
          disabled={running || !aimed}
          title={aimed ? `breed ${gens} generations, keeping each time the young that comes closest` : 'move a slider or choose a covering first: with nothing to aim for, nothing would change'}
        >
          {running ? (
            'Running…'
          ) : (
            <>
              <Icon name="play" /> Run
            </>
          )}
        </button>
      </div>
      <p className="pressures-said">{said ?? (aimed ? '' : 'Move a slider to say what to breed toward.')}</p>
    </div>
  );
}
