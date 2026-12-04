/**
 * Share / import (DESIGN §7): shows the current creature's `CAM2:` string. Copy it to
 * share; paste a different one and hit Load to regrow someone else's beast exactly.
 */
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { encodeGenome } from '../engine/share';
import type { Genome } from '../engine/genome';

/** The share bar: the creature's share string to copy, a field to paste one into, and the glTF export. */
export function ShareBar({
  genome,
  onImport,
  onExport,
}: {
  genome: Genome;
  onImport: (s: string) => void;
  onExport?: () => Promise<void> | void;
}): ReactElement {
  const current = encodeGenome(genome);
  const [text, setText] = useState(current);
  const [status, setStatus] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const exportGlb = async () => {
    if (!onExport) return;
    setExporting(true);
    setStatus('Baking .glb…');
    try {
      await onExport();
      setStatus('Exported .glb ✓');
    } catch (e) {
      setStatus((e as Error).message || 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  // resync when the creature changes (promote / select / new / import); a load's own "Loaded" outlives the
  // change it caused
  const loaded = useRef(false);
  useEffect(() => {
    setText(encodeGenome(genome));
    if (loaded.current) loaded.current = false;
    else setStatus(null);
  }, [genome]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied to clipboard');
    } catch {
      setStatus('Copy failed — select the text and copy manually');
    }
  };

  const load = () => {
    try {
      loaded.current = true;
      onImport(text);
      setStatus('Loaded ✓');
    } catch (e) {
      loaded.current = false;
      setStatus((e as Error).message);
    }
  };

  const changed = text.trim() !== current;

  return (
    <div className="share">
      <div className="share-row">
        <label>Genome string <small>CAM2</small></label>
        {status && <span className="share-status">{status}</span>}
      </div>
      <textarea
        className="share-text"
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.select()}
      />
      <div className="share-actions">
        <button onClick={copy}>Copy</button>
        <button onClick={load} disabled={!changed} title="regrow the pasted creature as a new lineage">
          Load
        </button>
        {onExport && (
          <button onClick={exportGlb} disabled={exporting} title="download this creature as a .glb 3D model">
            {exporting ? 'Baking…' : 'Export .glb'}
          </button>
        )}
      </div>
    </div>
  );
}
