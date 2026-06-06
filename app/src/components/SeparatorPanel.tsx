/** Separator test: an editable multi-stage surface train → Bo, total GOR (Rs), stock-tank °API,
 *  with a cascade replay that reveals the stages one at a time (gas peeling off down to stock tank). */
import { useEffect, useMemo, useState } from 'react';
import {
  createFluid, saturationPressure, separatorTest,
  type EosName, type SeparatorStageSpec,
} from '@workollab/pvt-engine';
import { fmt } from '../lib/format.js';
import type { Units } from '../lib/units.js';
import { useReplay } from '../lib/useReplay.js';
import ReplayButton from './ReplayButton.js';

interface Props {
  eos: EosName;
  comps: Record<string, number>;
  T: number; // K
  u: Units;
}

function defaultStages(eos: EosName, comps: Record<string, number>, T: number): SeparatorStageSpec[] {
  let satP = 1.5e7;
  try {
    satP = saturationPressure(createFluid(eos, comps), T, 'bubble') ?? satP;
  } catch {
    /* keep fallback */
  }
  return [
    { T, P: satP },
    { T: 303.15, P: 15e5 },
    { T: 288.15, P: 101325 },
  ];
}

export default function SeparatorPanel({ eos, comps, T, u }: Props) {
  const [stages, setStages] = useState<SeparatorStageSpec[]>(() => defaultStages(eos, comps, T));

  // Reset the stage ladder to the sensible default when the fluid or reservoir T changes.
  const fluidKey = `${eos}|${JSON.stringify(comps)}|${T}`;
  useEffect(() => {
    setStages(defaultStages(eos, comps, T));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fluidKey]);

  const { data, error } = useMemo(() => {
    try {
      return { data: separatorTest(createFluid(eos, comps), T, { stages }), error: null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'failed' };
    }
  }, [eos, comps, T, stages]);

  const replay = useReplay(stages.length, 1100, [data]);

  const setStage = (i: number, patch: Partial<SeparatorStageSpec>) =>
    setStages((s) => s.map((st, j) => (j === i ? { ...st, ...patch } : st)));
  const removeStage = (i: number) => setStages((s) => (s.length > 2 ? s.filter((_, j) => j !== i) : s));
  const addStage = () =>
    setStages((s) => {
      const next = s.slice();
      const prev = s[s.length - 2] ?? s[0];
      next.splice(s.length - 1, 0, { T: 303.15, P: Math.max(2e5, prev.P / 3) });
      return next;
    });

  const label = (i: number, n: number) =>
    i === 0 ? 'Reservoir' : i === n - 1 ? 'Stock tank' : `Sep ${i}`;

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-fg">Separator test</h3>
        <div className="flex items-center gap-2">
          {stages.length > 1 && <ReplayButton playing={replay.playing} onClick={replay.play} />}
          <span className="font-mono text-xs text-muted">
            at {u.T.fromK(T).toFixed(1)} {u.T.label}
            {data?.satP ? ` · sat ${u.P.fromPa(data.satP).toFixed(1)} ${u.P.label}` : ''}
          </span>
        </div>
      </div>

      {/* Stage editor */}
      <div className="mb-3 rounded-lg border border-line p-2">
        <div className="mb-1 flex items-center justify-between">
          <span className="stat-label">Separator stages (editable)</span>
          <button onClick={addStage} className="rounded border border-line px-2 py-0.5 text-[11px] text-muted hover:text-fg">
            + add stage
          </button>
        </div>
        <div className="space-y-1">
          {stages.map((s, i) => (
            <div key={i} className="flex items-center gap-2 text-[11px]">
              <span className="w-20 shrink-0 text-muted">{label(i, stages.length)}</span>
              <label className="flex items-center gap-1">
                <span className="text-dim">T</span>
                <input
                  type="number"
                  step="any"
                  value={Number(u.T.fromK(s.T).toFixed(2))}
                  onChange={(e) => setStage(i, { T: u.T.toK(Number(e.target.value)) })}
                  className="w-20 rounded border border-line bg-ink-800 px-2 py-1 font-mono text-fg outline-none focus:border-accent"
                />
                <span className="text-dim">{u.T.label}</span>
              </label>
              <label className="flex items-center gap-1">
                <span className="text-dim">P</span>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={Number(u.P.fromPa(s.P).toFixed(2))}
                  onChange={(e) => setStage(i, { P: u.P.toPa(Math.max(0, Number(e.target.value))) })}
                  className="w-24 rounded border border-line bg-ink-800 px-2 py-1 font-mono text-fg outline-none focus:border-accent"
                />
                <span className="text-dim">{u.P.label}</span>
              </label>
              <button
                onClick={() => removeStage(i)}
                disabled={stages.length <= 2}
                className="ml-auto rounded px-1.5 text-muted hover:text-danger disabled:opacity-30"
                title="Remove stage"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>

      {error && <div className="text-sm text-danger">{error}</div>}

      {data && (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 rounded-lg border border-line bg-ink-800/40 p-3 sm:grid-cols-4">
            <Stat label="Bo" value={fmt(u.Bo.from(data.Bo), 4)} unit={u.Bo.label} />
            <Stat label="Rs (total GOR)" value={fmt(u.Rs.from(data.Rs), 4)} unit={u.Rs.label} />
            {data.stoDensity != null && (
              <Stat label="Stock-tank ρ" value={fmt(u.rho.from(data.stoDensity), 4)} unit={u.rho.label} />
            )}
            {data.api != null && <Stat label="Stock-tank" value={fmt(data.api, 4)} unit="°API" />}
          </div>

          <div className="overflow-auto rounded-lg border border-line">
            <table className="w-full whitespace-nowrap text-[11px]">
              <thead className="bg-ink-700 text-left tracking-wide text-muted">
                <tr>
                  <th className="px-2 py-1.5 font-medium">stage</th>
                  <th className="px-2 py-1.5 font-medium">T {u.T.label}</th>
                  <th className="px-2 py-1.5 font-medium">P {u.P.label}</th>
                  <th className="px-2 py-1.5 font-medium">GOR</th>
                  <th className="px-2 py-1.5 font-medium">Bo</th>
                  <th className="px-2 py-1.5 font-medium">γ gas</th>
                </tr>
              </thead>
              <tbody className="font-mono text-muted">
                {data.stages.slice(0, replay.count).map((s, i) => (
                  <tr key={i} className="border-t border-line/50">
                    <td className="px-2 py-1 font-sans text-fg">{label(i, data.stages.length)}</td>
                    <td className="px-2 py-1">{u.T.fromK(s.T).toFixed(1)}</td>
                    <td className="px-2 py-1">{u.P.fromPa(s.P).toFixed(2)}</td>
                    <td className="px-2 py-1">{s.gor > 0.01 ? fmt(u.Rs.from(s.gor), 4) : '—'}</td>
                    <td className="px-2 py-1">{fmt(u.Bo.from(s.Bo), 4)}</td>
                    <td className="px-2 py-1">{s.gasGravity != null ? fmt(s.gasGravity, 3) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-dim">
            Saturated reservoir oil flashed through the separator train to stock-tank conditions. GOR
            [{u.Rs.label}] is per-stage gas; Bo [{u.Bo.label}] is oil volume at that stage per stock-tank
            oil; Rs is the total solution GOR. Edit the stages above to test different separator setups.
            Bo/Rs follow NeqSim's separator convention (no volume translation).
          </p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div>
      <div className="stat-label">{label}</div>
      <div className="font-mono text-base text-fg">{value}</div>
      <div className="text-[10px] text-dim">{unit}</div>
    </div>
  );
}
