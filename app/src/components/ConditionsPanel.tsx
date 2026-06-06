/** Operating conditions: explicit T/P inputs (kept in sync with dragging the chart point). */
import { getComponent } from '@workollab/pvt-engine';
import { fmt } from '../lib/format.js';
import type { Units } from '../lib/units.js';

interface Props {
  T: number; // K
  P: number; // Pa
  onT: (K: number) => void;
  onP: (Pa: number) => void;
  comps: Record<string, number>;
  phase: 'gas' | 'oil' | 'two' | null;
  beta: number | null; // gas vapor fraction when two-phase
  u: Units;
}

export default function ConditionsPanel({ T, P, onT, onP, comps, phase, beta, u }: Props) {
  const names = Object.keys(comps);
  const tot = names.reduce((s, n) => s + (comps[n] || 0), 0) || 1;
  const feedMw = names.reduce((s, n) => s + (comps[n] / tot) * getComponent(n).Mw, 0);

  const badge =
    phase === 'two'
      ? { text: 'Two-phase', cls: 'bg-amber/15 text-amber' }
      : phase === 'gas'
        ? { text: 'Single phase · gas', cls: 'bg-accent/15 text-accent' }
        : phase === 'oil'
          ? { text: 'Single phase · liquid', cls: 'bg-oil/15 text-oil' }
          : { text: '—', cls: 'bg-ink-600 text-muted' };

  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-ink-600 font-mono text-[10px] text-muted">2</span>
          <h3 className="text-[14px] font-semibold tracking-tight text-fg">Conditions</h3>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>{badge.text}</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="stat-label">Temperature</span>
          <div className="mt-1.5 flex items-center rounded-xl border border-line2 bg-ink-850 px-3 transition-colors focus-within:border-accent">
            <input
              type="number"
              step="any"
              value={Number(u.T.fromK(T).toFixed(2))}
              onChange={(e) => onT(u.T.toK(Number(e.target.value)))}
              className="w-full bg-transparent py-2.5 font-mono text-[15px] text-fg outline-none"
            />
            <span className="text-[11px] text-dim">{u.T.label}</span>
          </div>
        </label>
        <label className="block">
          <span className="stat-label">Pressure</span>
          <div className="mt-1.5 flex items-center rounded-xl border border-line2 bg-ink-850 px-3 transition-colors focus-within:border-accent">
            <input
              type="number"
              step="any"
              min={0}
              value={Number(u.P.fromPa(P).toFixed(2))}
              onChange={(e) => onP(u.P.toPa(Math.max(0, Number(e.target.value))))}
              className="w-full bg-transparent py-2.5 font-mono text-[15px] text-fg outline-none"
            />
            <span className="text-[11px] text-dim">{u.P.label}</span>
          </div>
        </label>
      </div>

      {phase === 'two' && beta != null ? (
        <div className="mt-4 rounded-xl bg-ink-850 p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-dim">vapor fraction β</span>
            <span className="font-mono text-amber">{fmt(beta, 3)}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-600">
            <div className="h-full rounded-full bg-amber transition-all" style={{ width: `${beta * 100}%` }} />
          </div>
        </div>
      ) : (
        <div className="mt-3 text-[11px] text-dim">or drag the operating point on the chart →</div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11px]">
        <span className="text-dim">feed molecular weight</span>
        <span className="font-mono text-muted">{fmt(feedMw, 4)} g/mol</span>
      </div>
    </div>
  );
}
