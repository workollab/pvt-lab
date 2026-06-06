/**
 * Cubic EOS (SRK & PR) — per-component a/b/α, van der Waals mixing, Z via Cardano, and the
 * generalized-cubic fugacity coefficient. Constants taken verbatim from NeqSim (see
 * docs/MATH_SPEC.md): SRK Ωa=1/(9(2^⅓−1)), Ωb=(2^⅓−1)/3; PR Ωa=0.45724333333, Ωb=0.077803333.
 */
import { R } from './constants.js';
import { solveCubicReal } from './cubic.js';
import type { EosName, Fluid } from './components.js';

const CBRT2 = Math.cbrt(2);
const SQRT2 = Math.SQRT2;

interface EosSpec {
  OmegaA: number;
  OmegaB: number;
  d1: number;
  d2: number;
  m(omega: number): number;
}

export const EOS: Record<EosName, EosSpec> = {
  srk: {
    OmegaA: 1.0 / (9.0 * (CBRT2 - 1.0)),
    OmegaB: (CBRT2 - 1.0) / 3.0,
    d1: 1.0,
    d2: 0.0,
    m: (w) => 0.48 + 1.574 * w - 0.176 * w * w,
  },
  pr: {
    OmegaA: 0.45724333333,
    OmegaB: 0.077803333,
    d1: 1.0 + SQRT2,
    d2: 1.0 - SQRT2,
    m: (w) => 0.37464 + 1.54226 * w - 0.26992 * w * w,
  },
};

export interface MixState {
  aTi: number[]; // a_i(T) per component (Pa·m⁶/mol²)
  bi: number[]; // b_i per component (m³/mol)
  psi: number[]; // Σ_j x_j a_ij
  aT: number; // mixture a(T)
  b: number; // mixture b
}

/** EOS mixture parameters for composition x at temperature T. */
export function mixture(fluid: Fluid, x: number[], T: number): MixState {
  const spec = EOS[fluid.eos];
  const n = fluid.components.length;
  const aTi = new Array<number>(n);
  const bi = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const c = fluid.components[i];
    const ai = (spec.OmegaA * R * R * c.Tc * c.Tc) / c.Pc;
    const alpha = (1 + spec.m(c.omega) * (1 - Math.sqrt(T / c.Tc))) ** 2;
    aTi[i] = ai * alpha;
    bi[i] = (spec.OmegaB * R * c.Tc) / c.Pc;
  }
  const psi = new Array<number>(n).fill(0);
  let aT = 0;
  let b = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const aij = Math.sqrt(aTi[i] * aTi[j]) * (1 - fluid.k[i][j]);
      psi[i] += x[j] * aij;
    }
    aT += x[i] * psi[i];
    b += x[i] * bi[i];
  }
  return { aTi, bi, psi, aT, b };
}

export type RootPref = 'liquid' | 'vapor' | 'min';

export interface PhaseEval {
  Z: number;
  lnPhi: number[];
}

/**
 * Fugacity coefficients of composition x at (T,P). Selects the cubic root by preference:
 * 'liquid' (smallest Z), 'vapor' (largest Z), or 'min' (lowest molar residual Gibbs).
 */
export function fugacity(
  fluid: Fluid,
  x: number[],
  T: number,
  P: number,
  pref: RootPref = 'min',
): PhaseEval {
  const spec = EOS[fluid.eos];
  const { bi, psi, aT, b } = mixture(fluid, x, T);
  const RT = R * T;
  const A = (aT * P) / (RT * RT);
  const B = (b * P) / RT;

  const c2 = (spec.d1 + spec.d2 - 1) * B - 1;
  const c1 = A + spec.d1 * spec.d2 * B * B - (spec.d1 + spec.d2) * (B * B + B);
  const c0 = -(A * B + spec.d1 * spec.d2 * B * B * (B + 1));

  let roots = solveCubicReal(c2, c1, c0).filter((z) => z > B + 1e-10);
  if (roots.length === 0) roots = [Math.max(...solveCubicReal(c2, c1, c0))];

  const evalRoot = (Z: number): number[] => {
    const lnPhi = new Array<number>(fluid.components.length);
    const logArg = (Z + spec.d1 * B) / (Z + spec.d2 * B);
    const pref2 = A / (B * (spec.d1 - spec.d2));
    for (let i = 0; i < lnPhi.length; i++) {
      lnPhi[i] =
        (bi[i] / b) * (Z - 1) -
        Math.log(Z - B) -
        pref2 * ((2 * psi[i]) / aT - bi[i] / b) * Math.log(logArg);
    }
    return lnPhi;
  };

  let chosenZ: number;
  if (roots.length === 1) {
    chosenZ = roots[0];
  } else if (pref === 'liquid') {
    chosenZ = Math.min(...roots);
  } else if (pref === 'vapor') {
    chosenZ = Math.max(...roots);
  } else {
    // min molar residual Gibbs: Σ x_i ln φ_i
    let best = roots[0];
    let bestG = Infinity;
    for (const Z of roots) {
      const lp = evalRoot(Z);
      const g = x.reduce((s, xi, i) => s + xi * lp[i], 0);
      if (g < bestG) {
        bestG = g;
        best = Z;
      }
    }
    chosenZ = best;
  }
  return { Z: chosenZ, lnPhi: evalRoot(chosenZ) };
}

/** Phase mass density [kg/m³] from Z and composition. */
export function density(fluid: Fluid, x: number[], T: number, P: number, Z: number): number {
  const cMix = x.reduce((s, xi, i) => s + xi * (fluid.c?.[i] ?? 0), 0); // Peneloux shift [m³/mol]
  const V = (Z * R * T) / P - cMix; // volume-translated molar volume [m³/mol]
  const Mw = x.reduce((s, xi, i) => s + xi * fluid.components[i].Mw, 0); // g/mol
  return Mw / 1000 / V;
}
