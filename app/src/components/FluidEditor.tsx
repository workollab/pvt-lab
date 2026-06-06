/** Fluid input: sample fluids, EOS toggle, and an editable composition with proportion bars. */
import { listComponents, getComponent, type EosName } from '@workollab/pvt-engine';
import { SAMPLE_FLUIDS } from '../lib/fluids.js';

const ALL = listComponents();

interface Props {
  eos: EosName;
  comps: Record<string, number>;
  onEos: (e: EosName) => void;
  onComps: (c: Record<string, number>) => void;
  onSample: (eos: EosName, comps: Record<string, number>) => void;
}

/** Colour a composition bar by component family: inert → violet, light HC → blue, heavy HC → green. */
function barColor(name: string): string {
  const c = getComponent(name);
  if (c.type !== 'HC') return '#a78bfa';
  return c.Mw < 50 ? '#6cb6ff' : '#6dd3a3';
}

export default function FluidEditor({ eos, comps, onEos, onComps, onSample }: Props) {
  const names = Object.keys(comps);
  const total = names.reduce((s, n) => s + (comps[n] || 0), 0) || 1;
  const maxFrac = Math.max(...names.map((n) => comps[n] / total), 0.01);
  const available = ALL.filter((c) => !(c.name in comps));

  const setVal = (name: string, v: number) => onComps({ ...comps, [name]: v });
  const remove = (name: string) => {
    const next = { ...comps };
    delete next[name];
    onComps(next);
  };
  const add = (name: string) => {
    if (name) onComps({ ...comps, [name]: 0.05 });
  };

  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-ink-600 font-mono text-[10px] text-muted">1</span>
          <h3 className="text-[14px] font-semibold tracking-tight text-fg">Fluid</h3>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-oil/10 px-2.5 py-0.5 text-[10px] text-oil">
          <span className="h-1 w-1 rounded-full bg-oil" /> stays in your browser
        </span>
      </div>

      <div className="stat-label mb-2">Sample fluids</div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {SAMPLE_FLUIDS.map((s) => (
          <button
            key={s.name}
            onClick={() => onSample(s.eos, s.comps)}
            className="rounded-full border border-line2 bg-ink-700 px-3 py-1 text-[11px] text-muted transition-colors hover:border-accent/40 hover:text-fg"
          >
            {s.name}
          </button>
        ))}
      </div>

      <div className="mb-4 flex items-center justify-between">
        <span className="stat-label">Equation of state</span>
        <div className="seg">
          {(['srk', 'pr'] as const).map((e) => (
            <button key={e} data-active={eos === e} onClick={() => onEos(e)}>
              {e.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="stat-label mb-2">Composition · mol %</div>
      <div className="space-y-2">
        {names.map((n) => {
          const c = ALL.find((x) => x.name === n);
          const pct = (comps[n] / total) * 100;
          return (
            <div key={n} className="group flex items-center gap-2.5">
              <span className="w-11 shrink-0 font-mono text-[12px] text-fg">{c?.label ?? n}</span>
              <input
                type="number"
                min={0}
                step="any"
                value={comps[n]}
                onChange={(e) => setVal(n, e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-16 shrink-0 rounded-lg border border-line2 bg-ink-850 px-2 py-1 font-mono text-[12px] text-fg outline-none focus:border-accent"
              />
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-600">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${(comps[n] / total / maxFrac) * 100}%`, background: barColor(n) }}
                />
              </div>
              <span className="w-12 shrink-0 text-right font-mono text-[11px] text-muted">{pct.toFixed(1)}</span>
              <button
                className="shrink-0 text-dim opacity-0 transition hover:text-danger group-hover:opacity-100"
                title="remove"
                onClick={() => remove(n)}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>

      <select
        value=""
        onChange={(e) => add(e.target.value)}
        className="mt-4 w-full rounded-xl border border-dashed border-line2 bg-ink-800/50 px-3 py-2 text-[12px] text-dim outline-none transition-colors hover:text-muted focus:border-accent"
      >
        <option value="">＋ add component…</option>
        {available.map((c) => (
          <option key={c.name} value={c.name}>
            {c.label} — {c.name}
          </option>
        ))}
      </select>
      <p className="mt-2 text-[11px] text-dim">Fractions auto-normalize (total {total.toFixed(3)}).</p>
    </div>
  );
}
