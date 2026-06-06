/**
 * Depletion experiments (section 5): Differential Liberation (oils) and Constant Volume Depletion
 * (gas/condensates), computed at the operating temperature. Headline curve + full property table,
 * with a depletion replay — pressure sweeps down, the curve draws and the table fills in.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  createFluid, differentialLiberation, constantVolumeDepletion,
  type EosName,
} from '@workollab/pvt-engine';
import { fmt } from '../lib/format.js';
import type { Units } from '../lib/units.js';
import { useReplay } from '../lib/useReplay.js';
import ReplayButton from './ReplayButton.js';

type Mode = 'dl' | 'cvd';

interface Props {
  eos: EosName;
  comps: Record<string, number>;
  T: number; // K
  u: Units;
}

const W = 720;
const H = 180;
const M = { top: 14, right: 16, bottom: 30, left: 48 };
const innerW = W - M.left - M.right;
const innerH = H - M.top - M.bottom;

export default function DepletionPanel({ eos, comps, T, u }: Props) {
  const [mode, setMode] = useState<Mode>('dl');

  const dl = useMemo(() => {
    try {
      return { data: differentialLiberation(createFluid(eos, comps), T, { steps: 12 }), error: null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'failed' };
    }
  }, [eos, comps, T]);

  const cvd = useMemo(() => {
    try {
      return { data: constantVolumeDepletion(createFluid(eos, comps), T, { steps: 12 }), error: null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'failed' };
    }
  }, [eos, comps, T]);

  const isGassy = useMemo(() => {
    const rows = cvd.data?.rows.filter((r) => r.nPhases > 1) ?? [];
    if (!rows.length) return false;
    return Math.max(...rows.map((r) => r.liquidDropoutPct)) < 50;
  }, [cvd.data]);
  const fluidKey = `${eos}|${JSON.stringify(comps)}`;
  useEffect(() => {
    setMode(isGassy ? 'cvd' : 'dl');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fluidKey]);

  const cur = mode === 'dl' ? dl : cvd;
  const satP = cur.data?.satP ?? null;
  const nRows = cur.data?.rows.length ?? 0;
  const replay = useReplay(nRows, 1300, [cur.data, mode]);

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-fg">Depletion experiments</h3>
        <div className="flex items-center gap-2">
          {nRows > 1 && <ReplayButton playing={replay.playing} onClick={replay.play} />}
          <div className="inline-flex overflow-hidden rounded-md border border-line text-[11px]">
            {(['dl', 'cvd'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-2.5 py-1 font-medium transition ${
                  mode === m ? 'bg-accent/20 text-accent' : 'text-muted hover:text-fg'
                }`}
              >
                {m === 'dl' ? 'Differential liberation' : 'Constant volume depletion'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-[11px] text-dim">
          {mode === 'dl'
            ? 'Oil: gas fully removed at each pressure stage (referred to residual oil).'
            : 'Gas/condensate: gas removed to hold cell volume constant.'}
        </span>
        <span className="font-mono text-xs text-muted">
          at {u.T.fromK(T).toFixed(1)} {u.T.label}
          {satP ? ` · sat ${u.P.fromPa(satP).toFixed(1)} ${u.P.label}` : ''}
        </span>
      </div>

      {cur.error && <div className="text-sm text-danger">{cur.error}</div>}

      {mode === 'dl' && dl.data && <DlView data={dl.data} u={u} count={replay.count} playing={replay.playing} />}
      {mode === 'cvd' && cvd.data && <CvdView data={cvd.data} u={u} count={replay.count} playing={replay.playing} />}
    </div>
  );
}

/** Small headline line chart over pressure, drawn progressively (first `count` rows revealed). */
function Curve({
  rows, value, color, label, u, satP, count, playing,
}: {
  rows: { P: number }[];
  value: (r: any) => number | null;
  color: string;
  label: string;
  u: Units;
  satP: number | null;
  count: number;
  playing: boolean;
}) {
  const all = rows.map((r) => ({ P: r.P, v: value(r) })).filter((p) => p.v != null) as { P: number; v: number }[];
  if (all.length < 2) return null;
  const Ps = rows.map((r) => r.P);
  const Pmin = Math.min(...Ps);
  const Pmax = Math.max(...Ps);
  const vMax = Math.max(...all.map((p) => p.v));
  const vMin = Math.min(0, ...all.map((p) => p.v));
  const sx = (P: number) => M.left + ((P - Pmin) / (Pmax - Pmin)) * innerW;
  const sy = (v: number) => M.top + innerH - ((v - vMin) / (vMax - vMin || 1)) * innerH;
  const shownRows = rows.slice(0, count);
  const front = shownRows[shownRows.length - 1]?.P;
  const pts = shownRows.map((r) => ({ P: r.P, v: value(r) })).filter((p) => p.v != null) as { P: number; v: number }[];
  const path = [...pts]
    .sort((a, b) => a.P - b.P)
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.P).toFixed(1)},${sy(p.v).toFixed(1)}`)
    .join(' ');
  const yTicks = Array.from({ length: 4 }, (_, i) => vMin + ((vMax - vMin) * i) / 3);
  const xTicks = Array.from({ length: 5 }, (_, i) => Pmin + ((Pmax - Pmin) * i) / 4);
  return (
    <>
      <div className="stat-label mb-1">{label}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label}>
        {yTicks.map((v, i) => (
          <g key={i}>
            <line x1={M.left} x2={W - M.right} y1={sy(v)} y2={sy(v)} stroke="#1c212d" strokeWidth={1} />
            <text x={M.left - 6} y={sy(v) + 3} textAnchor="end" fontSize="9" fill="#9aa0ab">{fmt(v, 3)}</text>
          </g>
        ))}
        {xTicks.map((P, i) => (
          <text key={i} x={sx(P)} y={H - M.bottom + 14} textAnchor="middle" fontSize="9" fill="#9aa0ab">
            {u.P.fromPa(P).toFixed(0)}
          </text>
        ))}
        {satP && satP >= Pmin && satP <= Pmax && (
          <line x1={sx(satP)} x2={sx(satP)} y1={M.top} y2={M.top + innerH} stroke="#a78bfa" strokeWidth={1} strokeDasharray="2 3" />
        )}
        <path d={path} fill="none" stroke={color} strokeWidth={2} />
        {playing && front != null && (
          <line x1={sx(front)} x2={sx(front)} y1={M.top} y2={M.top + innerH} stroke={color} strokeWidth={1} opacity={0.55} />
        )}
        <text x={M.left + innerW / 2} y={H - 2} textAnchor="middle" fontSize="10" fill="#6b7280">pressure ({u.P.label})</text>
      </svg>
    </>
  );
}

function DlView({ data, u, count, playing }: { data: ReturnType<typeof differentialLiberation>; u: Units; count: number; playing: boolean }) {
  const shown = data.rows.slice(0, count);
  return (
    <>
      <Curve rows={data.rows} value={(r) => r.Bo} color="#6dd3a3" label="Oil FVF Bo" u={u} satP={data.satP} count={count} playing={playing} />
      <div className="mt-3 max-h-56 overflow-auto rounded-lg border border-line">
        <table className="w-full whitespace-nowrap text-[11px]">
          <thead className="sticky top-0 bg-ink-700 text-left tracking-wide text-muted">
            <tr>
              <th className="px-2 py-1.5 font-medium">P {u.P.label}</th>
              <th className="px-2 py-1.5 font-medium">Bo</th>
              <th className="px-2 py-1.5 font-medium">Rs</th>
              <th className="px-2 py-1.5 font-medium">Bg</th>
              <th className="px-2 py-1.5 font-medium">Z gas</th>
              <th className="px-2 py-1.5 font-medium">oil ρ</th>
              <th className="px-2 py-1.5 font-medium">γ gas</th>
            </tr>
          </thead>
          <tbody className="font-mono text-muted">
            {shown.map((r, i) => (
              <tr key={i} className="border-t border-line/50">
                <td className="px-2 py-1 text-fg">{u.P.fromPa(r.P).toFixed(1)}</td>
                <td className="px-2 py-1">{fmt(u.Bo.from(r.Bo), 4)}</td>
                <td className="px-2 py-1">{fmt(u.Rs.from(r.Rs), 4)}</td>
                <td className="px-2 py-1">{r.Bg != null ? fmt(u.Bg.from(r.Bg), 4) : '—'}</td>
                <td className="px-2 py-1">{r.Zgas != null ? fmt(r.Zgas, 4) : '—'}</td>
                <td className="px-2 py-1">{fmt(u.rho.from(r.oilDensity), 4)}</td>
                <td className="px-2 py-1">{r.gasGravity != null ? fmt(r.gasGravity, 3) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-dim">
        Bo [{u.Bo.label}] and Rs [{u.Rs.label}] referred to residual oil
        {data.residualOilDensity ? ` (ρ ${fmt(u.rho.from(data.residualOilDensity), 4)} ${u.rho.label})` : ''};
        Bg [{u.Bg.label}], ρ in {u.rho.label}, γ = gas gravity (air=1). Violet line = saturation pressure.
      </p>
    </>
  );
}

function CvdView({ data, u, count, playing }: { data: ReturnType<typeof constantVolumeDepletion>; u: Units; count: number; playing: boolean }) {
  const shown = data.rows.slice(0, count);
  return (
    <>
      <Curve rows={data.rows} value={(r) => r.liquidDropoutPct} color="#6dd3a3" label="Retrograde liquid dropout (vol % of cell)" u={u} satP={data.satP} count={count} playing={playing} />
      <div className="mt-3 max-h-56 overflow-auto rounded-lg border border-line">
        <table className="w-full whitespace-nowrap text-[11px]">
          <thead className="sticky top-0 bg-ink-700 text-left tracking-wide text-muted">
            <tr>
              <th className="px-2 py-1.5 font-medium">P {u.P.label}</th>
              <th className="px-2 py-1.5 font-medium">liq drop %</th>
              <th className="px-2 py-1.5 font-medium">Z gas</th>
              <th className="px-2 py-1.5 font-medium">Z 2-phase</th>
              <th className="px-2 py-1.5 font-medium">produced %</th>
            </tr>
          </thead>
          <tbody className="font-mono text-muted">
            {shown.map((r, i) => (
              <tr key={i} className="border-t border-line/50">
                <td className="px-2 py-1 text-fg">{u.P.fromPa(r.P).toFixed(1)}</td>
                <td className="px-2 py-1">{fmt(r.liquidDropoutPct, 4)}</td>
                <td className="px-2 py-1">{r.Zgas != null ? fmt(r.Zgas, 4) : '—'}</td>
                <td className="px-2 py-1">{fmt(r.Ztwophase, 4)}</td>
                <td className="px-2 py-1">{fmt(r.cumDepletedPct, 4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-dim">
        Retrograde liquid as % of saturation (cell) volume; Z gas is the produced-gas deviation factor;
        produced % is cumulative moles withdrawn. Violet line = saturation (dew) pressure.
      </p>
    </>
  );
}
