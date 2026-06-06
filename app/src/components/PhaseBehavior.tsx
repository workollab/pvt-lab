/**
 * CCE phase-behaviour panel: liquid-dropout curve + a property-vs-pressure table
 * (the standard "EOS phase behaviour" output a reservoir engineer expects), with an
 * expansion replay — the curve draws as pressure falls and the table fills in.
 */
import type { CceResult } from '@workollab/pvt-engine';
import { fmt } from '../lib/format.js';
import type { Units } from '../lib/units.js';
import { useReplay } from '../lib/useReplay.js';
import ReplayButton from './ReplayButton.js';

interface Props {
  cce: CceResult | null;
  opP: number; // Pa — current operating pressure marker
  T: number; // K
  error: string | null;
  u: Units;
}

const W = 720;
const H = 190;
const M = { top: 14, right: 16, bottom: 30, left: 46 };
const innerW = W - M.left - M.right;
const innerH = H - M.top - M.bottom;

export default function PhaseBehavior({ cce, opP, T, error, u }: Props) {
  const rows = cce?.rows ?? [];
  const replay = useReplay(rows.length, 1300, [cce]);

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-fg">Phase behaviour — CCE</h3>
        <div className="flex items-center gap-2">
          {rows.length > 1 && <ReplayButton playing={replay.playing} onClick={replay.play} />}
          <span className="font-mono text-xs text-muted">
            at {u.T.fromK(T).toFixed(1)} {u.T.label}
            {cce?.satP ? ` · sat ${u.P.fromPa(cce.satP).toFixed(1)} ${u.P.label}` : ''}
          </span>
        </div>
      </div>

      {error && <div className="text-sm text-danger">{error}</div>}

      {!error && rows.length > 1 && (() => {
        const Ps = rows.map((r) => r.P);
        const Pmin = Math.min(...Ps);
        const Pmax = Math.max(...Ps);
        const maxLiq = Math.max(0.5, ...rows.map((r) => r.liquidVolPct));
        const sx = (P: number) => M.left + ((P - Pmin) / (Pmax - Pmin)) * innerW;
        const sy = (v: number) => M.top + innerH - (v / (maxLiq * 1.1)) * innerH;
        const shown = rows.slice(0, replay.count);
        const front = shown[shown.length - 1]?.P; // current depletion front during replay
        const curve = [...shown]
          .sort((a, b) => a.P - b.P)
          .map((r, i) => `${i === 0 ? 'M' : 'L'}${sx(r.P).toFixed(1)},${sy(r.liquidVolPct).toFixed(1)}`)
          .join(' ');
        const yTicks = Array.from({ length: 4 }, (_, i) => (maxLiq * 1.1 * i) / 3);
        const xTicks = Array.from({ length: 5 }, (_, i) => Pmin + ((Pmax - Pmin) * i) / 4);

        return (
          <>
            <div className="stat-label mb-1">Liquid dropout (vol % of cell)</div>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Liquid dropout curve">
              {yTicks.map((v, i) => (
                <g key={`y${i}`}>
                  <line x1={M.left} x2={W - M.right} y1={sy(v)} y2={sy(v)} stroke="#1c212d" strokeWidth={1} />
                  <text x={M.left - 6} y={sy(v) + 3} textAnchor="end" fontSize="9" fill="#9aa0ab">{v.toFixed(1)}</text>
                </g>
              ))}
              {xTicks.map((P, i) => (
                <text key={`x${i}`} x={sx(P)} y={H - M.bottom + 14} textAnchor="middle" fontSize="9" fill="#9aa0ab">
                  {u.P.fromPa(P).toFixed(0)}
                </text>
              ))}
              {cce?.satP && cce.satP >= Pmin && cce.satP <= Pmax && (
                <line x1={sx(cce.satP)} x2={sx(cce.satP)} y1={M.top} y2={M.top + innerH} stroke="#a78bfa" strokeWidth={1} strokeDasharray="2 3" />
              )}
              <line x1={sx(Math.min(Pmax, Math.max(Pmin, opP)))} x2={sx(Math.min(Pmax, Math.max(Pmin, opP)))} y1={M.top} y2={M.top + innerH} stroke="#f5b454" strokeWidth={1} strokeDasharray="3 4" />
              <path d={curve} fill="none" stroke="#6dd3a3" strokeWidth={2} />
              {replay.playing && front != null && (
                <line x1={sx(front)} x2={sx(front)} y1={M.top} y2={M.top + innerH} stroke="#6dd3a3" strokeWidth={1} opacity={0.6} />
              )}
              <text x={M.left + innerW / 2} y={H - 2} textAnchor="middle" fontSize="10" fill="#6b7280">pressure ({u.P.label})</text>
            </svg>

            <div className="mt-3 max-h-56 overflow-auto rounded-lg border border-line">
              <table className="w-full whitespace-nowrap text-[11px]">
                <thead className="sticky top-0 bg-ink-700 text-left tracking-wide text-muted">
                  <tr>
                    <th className="px-2 py-1.5 font-medium">P {u.P.label}</th>
                    <th className="px-2 py-1.5 font-medium">phase</th>
                    <th className="px-2 py-1.5 font-medium">liq %</th>
                    <th className="px-2 py-1.5 font-medium">Z gas</th>
                    <th className="px-2 py-1.5 font-medium">Z oil</th>
                    <th className="px-2 py-1.5 font-medium">ρ gas</th>
                    <th className="px-2 py-1.5 font-medium">ρ oil</th>
                    <th className="px-2 py-1.5 font-medium">μ gas</th>
                    <th className="px-2 py-1.5 font-medium">μ oil</th>
                    <th className="px-2 py-1.5 font-medium">Bo</th>
                    <th className="px-2 py-1.5 font-medium">Rs</th>
                    <th className="px-2 py-1.5 font-medium">Bg</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-muted">
                  {shown.map((r, i) => (
                    <tr key={i} className="border-t border-line/50">
                      <td className="px-2 py-1 text-fg">{u.P.fromPa(r.P).toFixed(1)}</td>
                      <td className="px-2 py-1">{r.nPhases === 2 ? '2φ' : r.gas ? 'gas' : 'liq'}</td>
                      <td className="px-2 py-1">{r.liquidVolPct.toFixed(2)}</td>
                      <td className="px-2 py-1">{r.gas ? fmt(r.gas.Z, 4) : '—'}</td>
                      <td className="px-2 py-1">{r.oil ? fmt(r.oil.Z, 4) : '—'}</td>
                      <td className="px-2 py-1">{r.gas ? fmt(u.rho.from(r.gas.density), 3) : '—'}</td>
                      <td className="px-2 py-1">{r.oil ? fmt(u.rho.from(r.oil.density), 3) : '—'}</td>
                      <td className="px-2 py-1">{r.gas ? fmt(r.gas.viscosity, 3) : '—'}</td>
                      <td className="px-2 py-1">{r.oil ? fmt(r.oil.viscosity, 3) : '—'}</td>
                      <td className="px-2 py-1">{r.Bo != null ? fmt(u.Bo.from(r.Bo), 3) : '—'}</td>
                      <td className="px-2 py-1">{r.Rs != null ? fmt(u.Rs.from(r.Rs), 3) : '—'}</td>
                      <td className="px-2 py-1">{r.Bg != null ? fmt(u.Bg.from(r.Bg), 3) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-dim">
              Constant-composition expansion at the operating temperature — ρ in {u.rho.label}, μ in cP (LBC),
              Bo [{u.Bo.label}] · Rs [{u.Rs.label}] · Bg [{u.Bg.label}]. Violet line = saturation pressure;
              amber = current point.
            </p>
          </>
        );
      })()}
    </div>
  );
}
