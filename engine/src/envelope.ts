/**
 * Saturation points and the P–T phase envelope (docs/MATH_SPEC.md §6).
 *
 * Robust approach: locate the two-phase pressure window at fixed T by scanning P and using the
 * (validated, stability-backed) flash to count phases, then bisect on the 2↔1 boundary. The
 * upper boundary is the bubble point (β→0), the lower is the dew point (β→1). They converge at
 * the mixture critical point.
 */
import type { Fluid } from './components.js';
import { flashPT } from './flash.js';

export type SatType = 'bubble' | 'dew';

const P_MIN = 1e4; // 0.1 bar
const P_MAX = 1.2e8; // 1200 bar

const twoPhaseAt = (fluid: Fluid, T: number, P: number) => flashPT(fluid, T, P).nPhases === 2;

/** Saturation pressure [Pa] at temperature T for the given branch, or null if none exists. */
export function saturationPressure(
  fluid: Fluid,
  T: number,
  type: SatType,
  scanPoints = 28,
): number | null {
  // 1) scan P (log spacing) to find the two-phase window
  const Ps: number[] = [];
  for (let i = 0; i <= scanPoints; i++) {
    Ps.push(P_MIN * Math.pow(P_MAX / P_MIN, i / scanPoints));
  }
  const two = Ps.map((P) => twoPhaseAt(fluid, T, P));
  const idx = two.map((b, i) => (b ? i : -1)).filter((i) => i >= 0);
  if (idx.length === 0) return null;
  const iLo = idx[0];
  const iHi = idx[idx.length - 1];

  // 2) bisect the relevant 2↔1 boundary on a log-P axis
  const bisect = (lo: number, hi: number, twoIsLow: boolean): number => {
    for (let it = 0; it < 24; it++) {
      const mid = Math.sqrt(lo * hi);
      const isTwo = twoPhaseAt(fluid, T, mid);
      // keep the bracket straddling the boundary
      if (isTwo === twoIsLow) lo = mid;
      else hi = mid;
    }
    return Math.sqrt(lo * hi);
  };

  if (type === 'dew') {
    // boundary between vapor (1-phase, lower P) and two-phase (at iLo)
    const lo = iLo > 0 ? Ps[iLo - 1] : P_MIN; // single-phase (vapor)
    const hi = Ps[iLo]; // two-phase
    return bisect(lo, hi, /* twoIsLow */ false);
  }
  // bubble: boundary between two-phase (at iHi) and liquid (1-phase, higher P)
  const lo = Ps[iHi]; // two-phase
  const hi = iHi < scanPoints ? Ps[iHi + 1] : P_MAX; // single-phase (liquid)
  return bisect(lo, hi, /* twoIsLow */ true);
}

export interface EnvelopePoint {
  T: number;
  P: number;
}
export interface PhaseEnvelope {
  bubble: EnvelopePoint[];
  dew: EnvelopePoint[];
  critical: EnvelopePoint | null;
}
export interface EnvelopeOptions {
  Tmin?: number;
  Tmax?: number;
  steps?: number;
}

/** Trace the P–T phase envelope (bubble + dew) and estimate the critical point. */
export function phaseEnvelope(fluid: Fluid, opts: EnvelopeOptions = {}): PhaseEnvelope {
  const Tcs = fluid.components.map((c) => c.Tc);
  const Tmin = opts.Tmin ?? Math.max(90, Math.min(...Tcs) * 0.55);
  const Tmax = opts.Tmax ?? Math.max(...Tcs);
  const steps = opts.steps ?? 70;

  const bubble: EnvelopePoint[] = [];
  const dew: EnvelopePoint[] = [];
  // Critical point ≈ highest T where the bubble & dew branches merge (relative gap → 0).
  let critical: EnvelopePoint | null = null;
  let bestGap = Infinity;
  for (let i = 0; i <= steps; i++) {
    const T = Tmin + ((Tmax - Tmin) * i) / steps;
    const b = saturationPressure(fluid, T, 'bubble');
    const d = saturationPressure(fluid, T, 'dew');
    if (b) bubble.push({ T, P: b });
    if (d) dew.push({ T, P: d });
    if (b && d) {
      const gap = Math.abs(b - d) / Math.max(b, d); // relative — small only at the merge
      if (gap < bestGap) {
        bestGap = gap;
        critical = { T, P: (b + d) / 2 };
      }
    }
  }
  return { bubble, dew, critical };
}
