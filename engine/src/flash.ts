/**
 * Isothermal two-phase flash: Wilson K-init → Michelsen stability → Rachford-Rice +
 * successive substitution. See docs/MATH_SPEC.md §5.
 */
import type { Fluid } from './components.js';
import { fugacity, density } from './eos.js';

/** Wilson correlation K-values. */
export function wilsonK(fluid: Fluid, T: number, P: number): number[] {
  return fluid.components.map((c) => (c.Pc / P) * Math.exp(5.373 * (1 + c.omega) * (1 - c.Tc / T)));
}

/** Solve the Rachford-Rice equation for vapor fraction β (may fall outside [0,1]). */
export function rachfordRice(z: number[], K: number[]): number {
  const Kmax = Math.max(...K);
  const Kmin = Math.min(...K);
  if (Kmax <= 1) return 0; // all liquid
  if (Kmin >= 1) return 1; // all vapor
  let lo = 1 / (1 - Kmax) + 1e-12;
  let hi = 1 / (1 - Kmin) - 1e-12;
  const g = (beta: number) =>
    z.reduce((s, zi, i) => s + (zi * (K[i] - 1)) / (1 + beta * (K[i] - 1)), 0);
  // g is monotonically decreasing on (lo, hi); bisection.
  let glo = g(lo);
  let beta = 0.5;
  for (let it = 0; it < 100; it++) {
    beta = 0.5 * (lo + hi);
    const gm = g(beta);
    if (Math.abs(gm) < 1e-13 || hi - lo < 1e-14) break;
    if (Math.sign(gm) === Math.sign(glo)) {
      lo = beta;
      glo = gm;
    } else {
      hi = beta;
    }
  }
  return beta;
}

function normalize(v: number[]): number[] {
  const s = v.reduce((a, b) => a + b, 0);
  return v.map((x) => x / s);
}

/** Michelsen tangent-plane stability test at feed z. Returns true if a trial phase is unstable. */
export function isUnstable(fluid: Fluid, z: number[], T: number, P: number): boolean {
  const dz = fugacity(fluid, z, T, P, 'min').lnPhi.map((lp, i) => Math.log(z[i]) + lp);
  const Kw = wilsonK(fluid, T, P);
  const trials = [
    z.map((zi, i) => zi * Kw[i]), // vapor-like
    z.map((zi, i) => zi / Kw[i]), // liquid-like
  ];
  for (const W0 of trials) {
    let W = W0.slice();
    let tm = 1;
    for (let it = 0; it < 100; it++) {
      const w = normalize(W);
      const lnPhiW = fugacity(fluid, w, T, P, 'min').lnPhi;
      const Wnew = W.map((_, i) => Math.exp(dz[i] - lnPhiW[i]));
      const err = Wnew.reduce((s, v, i) => s + (Math.log(v) - Math.log(W[i])) ** 2, 0);
      W = Wnew;
      tm = 1 + W.reduce((s, Wi, i) => s + Wi * (Math.log(Wi) - dz[i] - 1), 0);
      if (err < 1e-12) break;
    }
    const sumW = W.reduce((a, b) => a + b, 0);
    const trivial = W.every((Wi, i) => Math.abs(Math.log(Wi) - Math.log(z[i])) < 1e-4);
    if (!trivial && (sumW > 1 + 1e-7 || tm < -1e-8)) return true;
  }
  return false;
}

export interface FlashPhase {
  kind: 'gas' | 'oil';
  beta: number;
  Z: number;
  density: number; // kg/m³
  x: number[]; // mole fractions, aligned with fluid.components
}

export interface FlashResult {
  nPhases: number;
  phases: FlashPhase[]; // gas first when two-phase
  K?: number[]; // y/x when two-phase
}

/** One successive-substitution iteration, for visualizing flash convergence. */
export interface FlashIteration {
  beta: number; // vapor fraction at this iteration
  err: number; // Σ (ln Kₙₑᵥ/K)² convergence residual
  x: number[]; // liquid mole fractions
  y: number[]; // vapor mole fractions
}
export interface FlashTrace {
  result: FlashResult;
  iterations: FlashIteration[]; // empty when single-phase
}

/** PT flash that records each successive-substitution iteration (for UI animation only). */
export function flashPTtrace(fluid: Fluid, T: number, P: number): FlashTrace {
  const z = fluid.z;
  const iterations: FlashIteration[] = [];
  if (!isUnstable(fluid, z, T, P)) return { result: flashPT(fluid, T, P), iterations };

  let K = wilsonK(fluid, T, P);
  let beta = 0.5;
  for (let it = 0; it < 400; it++) {
    beta = rachfordRice(z, K);
    if (beta <= 1e-10 || beta >= 1 - 1e-10) break;
    const x = normalize(z.map((zi, i) => zi / (1 + beta * (K[i] - 1))));
    const y = normalize(x.map((xi, i) => K[i] * xi));
    const lnPhiL = fugacity(fluid, x, T, P, 'liquid').lnPhi;
    const lnPhiV = fugacity(fluid, y, T, P, 'vapor').lnPhi;
    const Knew = lnPhiL.map((ll, i) => Math.exp(ll - lnPhiV[i]));
    const err = Knew.reduce((s, kk, i) => s + Math.log(kk / K[i]) ** 2, 0);
    iterations.push({ beta, err, x, y });
    K = Knew;
    if (err < 1e-14) break;
  }
  return { result: flashPT(fluid, T, P), iterations };
}

/** PT flash. */
export function flashPT(fluid: Fluid, T: number, P: number): FlashResult {
  const z = fluid.z;

  const single = (): FlashResult => {
    const { Z } = fugacity(fluid, z, T, P, 'min');
    const rho = density(fluid, z, T, P, Z);
    // Heuristic single-phase label: gas if light/low-density, else oil.
    const kind: 'gas' | 'oil' = Z > 0.3 && rho < 350 ? 'gas' : 'oil';
    return { nPhases: 1, phases: [{ kind, beta: 1, Z, density: rho, x: z.slice() }] };
  };

  if (!isUnstable(fluid, z, T, P)) return single();

  // Two-phase: successive substitution from Wilson K.
  let K = wilsonK(fluid, T, P);
  let beta = 0.5;
  let x = z.slice();
  let y = z.slice();
  for (let it = 0; it < 400; it++) {
    beta = rachfordRice(z, K);
    if (beta <= 1e-10 || beta >= 1 - 1e-10) return single();
    x = z.map((zi, i) => zi / (1 + beta * (K[i] - 1)));
    y = x.map((xi, i) => K[i] * xi);
    x = normalize(x);
    y = normalize(y);
    const lnPhiL = fugacity(fluid, x, T, P, 'liquid').lnPhi;
    const lnPhiV = fugacity(fluid, y, T, P, 'vapor').lnPhi;
    const Knew = lnPhiL.map((ll, i) => Math.exp(ll - lnPhiV[i]));
    const err = Knew.reduce((s, kk, i) => s + (Math.log(kk / K[i])) ** 2, 0);
    K = Knew;
    if (err < 1e-14) break;
  }
  if (beta <= 1e-7 || beta >= 1 - 1e-7) return single();
  // trivial solution guard
  if (K.every((kk) => Math.abs(Math.log(kk)) < 1e-4)) return single();

  const Zl = fugacity(fluid, x, T, P, 'liquid').Z;
  const Zv = fugacity(fluid, y, T, P, 'vapor').Z;
  const gas: FlashPhase = {
    kind: 'gas', beta, Z: Zv, density: density(fluid, y, T, P, Zv), x: y,
  };
  const oil: FlashPhase = {
    kind: 'oil', beta: 1 - beta, Z: Zl, density: density(fluid, x, T, P, Zl), x,
  };
  return { nPhases: 2, phases: [gas, oil], K };
}
