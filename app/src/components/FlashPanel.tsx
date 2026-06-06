/** Flash results at the operating (T,P): phase properties (Z, ρ, MW, viscosity), black-oil
 *  properties (Bo/Rs/Bg/API), a feed/gas/liquid composition table, and a successive-substitution
 *  convergence replay (watch the K-values / split settle to equilibrium). */
import { useMemo } from 'react';
import {
  createFluid, flashPTtrace, getComponent, lbcViscosity,
  type BlackOil, type EosName, type FlashResult,
} from '@workollab/pvt-engine';
import { fmt } from '../lib/format.js';
import type { Units } from '../lib/units.js';
import { useReplay } from '../lib/useReplay.js';
import ReplayButton from './ReplayButton.js';

interface Props {
  result: FlashResult | null;
  eos: EosName;
  comps: Record<string, number>;
  T: number; // K
  P: number; // Pa
  bo: BlackOil | null;
  error: string | null;
  u: Units;
}

const MW_AIR = 28.96546;

export default function FlashPanel({ result, eos, comps, T, P, bo, error, u }: Props) {
  const names = Object.keys(comps);
  const tot = names.reduce((s, n) => s + (comps[n] || 0), 0) || 1;
  const feed = names.map((n) => comps[n] / tot);
  const labels = names.map((n) => getComponent(n).label);

  const phaseMw = (x: number[]) => x.reduce((s, xi, i) => s + xi * getComponent(names[i]).Mw, 0);
  const gas = result?.phases.find((p) => p.kind === 'gas') ?? null;
  const oil = result?.phases.find((p) => p.kind === 'oil') ?? null;
  const fluid = result ? createFluid(eos, comps) : null;
  const visc = (x: number[], Z: number) => (fluid ? lbcViscosity(fluid, x, T, P, Z) : 0);

  // Convergence trace (two-phase only) for the successive-substitution replay.
  const trace = useMemo(() => {
    try {
      return flashPTtrace(createFluid(eos, comps), T, P);
    } catch {
      return { result: null, iterations: [] as any[] };
    }
  }, [eos, comps, T, P]);
  const iters = trace.iterations;
  const replay = useReplay(iters.length, 1500, [trace]);
  const animating = replay.playing && iters.length > 1;
  const cur = animating ? iters[Math.min(replay.count, iters.length) - 1] : null;

  const gasComp = cur ? cur.y : gas?.x;
  const oilComp = cur ? cur.x : oil?.x;

  const showBlackOil =
    bo && (bo.Bo != null || bo.Rs != null || bo.Bg != null || bo.api != null);

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-fg">Flash result</h3>
        <div className="flex items-center gap-2">
          {iters.length > 1 && <ReplayButton playing={replay.playing} onClick={replay.play} />}
          <span className="font-mono text-xs text-muted">
            {u.T.fromK(T).toFixed(1)} {u.T.label} · {u.P.fromPa(P).toFixed(1)} {u.P.label}
          </span>
        </div>
      </div>

      {error && <div className="text-sm text-danger">{error}</div>}

      {!error && result && (
        <>
          <div className="mb-3 grid grid-cols-2 gap-3">
            {[
              ['gas', gas] as const,
              ['oil', oil] as const,
            ]
              .filter(([, p]) => p)
              .map(([kind, p]) => (
                <div key={kind} className="rounded-lg border border-line p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className={`text-xs font-medium ${kind === 'gas' ? 'text-accent' : 'text-oil'}`}>
                      {kind === 'gas' ? 'Gas' : 'Liquid'}
                    </span>
                    <span className="rounded bg-ink-500 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                      {result.nPhases === 2 ? `${(p!.beta * 100).toFixed(1)} mol%` : '100 mol%'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-2">
                    <div>
                      <div className="stat-label">Z</div>
                      <div className="font-mono text-base text-fg">{fmt(p!.Z, 4)}</div>
                    </div>
                    <div>
                      <div className="stat-label">Density</div>
                      <div className="font-mono text-base text-fg">{fmt(u.rho.from(p!.density), 4)}</div>
                      <div className="text-[10px] text-dim">{u.rho.label}</div>
                    </div>
                    <div>
                      <div className="stat-label">Viscosity</div>
                      <div className="font-mono text-base text-fg">{fmt(visc(p!.x, p!.Z), 4)}</div>
                      <div className="text-[10px] text-dim">cP · LBC</div>
                    </div>
                    <div>
                      <div className="stat-label">MW</div>
                      <div className="font-mono text-base text-fg">{fmt(phaseMw(p!.x), 4)}</div>
                      <div className="text-[10px] text-dim">g/mol</div>
                    </div>
                  </div>
                  {kind === 'gas' && (
                    <div className="mt-2 text-[10px] text-dim">γ = {fmt(phaseMw(p!.x) / MW_AIR, 3)} (air=1)</div>
                  )}
                </div>
              ))}
          </div>

          {showBlackOil && (
            <div className="mb-3 grid grid-cols-2 gap-2 rounded-lg border border-line bg-ink-800/40 p-3 sm:grid-cols-4">
              {bo!.Bo != null && <Stat label="Bo" value={fmt(u.Bo.from(bo!.Bo), 4)} unit={u.Bo.label} />}
              {bo!.Rs != null && <Stat label="Rs" value={fmt(u.Rs.from(bo!.Rs), 4)} unit={u.Rs.label} />}
              {bo!.Bg != null && <Stat label="Bg" value={fmt(u.Bg.from(bo!.Bg), 4)} unit={u.Bg.label} />}
              {bo!.api != null && <Stat label="Stock-tank" value={fmt(bo!.api, 4)} unit="°API" />}
            </div>
          )}

          {iters.length > 1 && (
            <div className="mb-2 flex items-center justify-between rounded-md border border-line bg-ink-800/40 px-3 py-1.5 text-[11px]">
              <span className="text-muted">
                {animating ? (
                  <>Successive substitution · iteration <span className="font-mono text-fg">{Math.min(replay.count, iters.length)}/{iters.length}</span></>
                ) : (
                  <>Converged in <span className="font-mono text-fg">{iters.length}</span> iterations</>
                )}
              </span>
              {cur && (
                <span className="font-mono text-muted">
                  β=<span className="text-fg">{fmt(cur.beta, 4)}</span> · residual=<span className="text-fg">{cur.err.toExponential(1)}</span>
                </span>
              )}
            </div>
          )}

          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full text-[11px]">
              <thead className="bg-ink-700 text-left uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-2 py-1.5 font-medium">comp</th>
                  <th className="px-2 py-1.5 text-right font-medium">feed</th>
                  {gas && <th className="px-2 py-1.5 text-right font-medium text-accent">gas y</th>}
                  {oil && <th className="px-2 py-1.5 text-right font-medium text-oil">liq x</th>}
                </tr>
              </thead>
              <tbody className="font-mono text-muted">
                {labels.map((lab, i) => (
                  <tr key={i} className="border-t border-line/50">
                    <td className="px-2 py-1 text-fg">{lab}</td>
                    <td className="px-2 py-1 text-right">{(feed[i] * 100).toFixed(2)}</td>
                    {gas && <td className="px-2 py-1 text-right">{((gasComp?.[i] ?? 0) * 100).toFixed(2)}</td>}
                    {oil && <td className="px-2 py-1 text-right">{((oilComp?.[i] ?? 0) * 100).toFixed(2)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-dim">
            Compositions in mol %. Bo/Rs/Bg from a single-stage flash to standard conditions (15 °C, 1 atm);
            viscosity by Lohrenz-Bray-Clark.{iters.length > 1 ? ' ▶ replay animates the flash converging from the Wilson estimate.' : ''}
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
