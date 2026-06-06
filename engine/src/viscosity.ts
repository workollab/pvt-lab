/**
 * Lohrenz-Bray-Clark (LBC) viscosity — a from-scratch rebuild of NeqSim's
 * `LBCViscosityMethod`, matched constant-for-constant so it reproduces NeqSim's
 * LBC output (NeqSim's *default* model is not LBC; we target the LBC model).
 *
 * Dilute-gas term: Stiel-Thodos pure viscosities mixed by Herning-Zipperer.
 * Dense term: the standard LBC 4th-order polynomial in reduced density, but with
 * NeqSim's power-6 mixing of the viscosity-reducing parameter ξ
 * (ξ_mix = (Σ xᵢ ξᵢ⁶)^(1/6)), not the textbook pseudo-critical mixing.
 *
 * Units in: Tc [K], Pc [Pa], Mw [g/mol], Vc [cm³/mol]. Result: centipoise (cP).
 */
import type { Fluid } from './components.js';
import { R } from './constants.js';

// LBC dense-fluid contribution polynomial coefficients (Jossi-Stiel-Thodos).
const A = [0.1023, 0.023364, 0.058533, -0.040758, 0.0093324];
const ATM_PER_BAR = 1 / 1.01325;

/**
 * LBC viscosity of a single phase, in centipoise.
 * @param x   phase mole fractions, aligned with `fluid.components`
 * @param T   temperature [K]
 * @param P   pressure [Pa]
 * @param Z   phase compressibility factor
 */
export function lbcViscosity(fluid: Fluid, x: number[], T: number, P: number, Z: number): number {
  let volumeMixSum = 0; // Σ xᵢ Vcᵢ        [cm³/mol]
  let epsilonMixSum = 0; // Σ xᵢ ξᵢ⁶
  let mixtureMolarMassSqrt = 0; // Σ xᵢ √Mᵢ
  let weightedGasViscosity = 0; // Σ xᵢ ηᵢ* √Mᵢ   [micropoise·√(g/mol)]

  for (let i = 0; i < fluid.components.length; i++) {
    const c = fluid.components[i];
    const xi = x[i];
    volumeMixSum += xi * (c.Vc ?? 0); // cm³/mol

    const M = c.Mw; // g/mol
    const tr = T / c.Tc;
    const pcAtm = (c.Pc / 1e5) * ATM_PER_BAR; // Pa → bar → atm
    const eps = Math.pow(c.Tc, 1 / 6) / (Math.sqrt(M) * Math.pow(pcAtm, 2 / 3)); // Stiel-Thodos ξᵢ
    epsilonMixSum += xi * Math.pow(eps, 6);

    // Stiel-Thodos dilute-gas pure viscosity (cP) → micropoise
    let lp =
      tr < 1.5
        ? (34e-5 / eps) * Math.pow(tr, 0.94)
        : (17.78e-5 / eps) * Math.pow(4.58 * tr - 1.67, 5 / 8);
    lp *= 1e4;

    const sqrtM = Math.sqrt(M);
    weightedGasViscosity += xi * lp * sqrtM;
    mixtureMolarMassSqrt += xi * sqrtM;
  }

  // Dilute-gas mixture viscosity (Herning-Zipperer), micropoise.
  const lowPressure = mixtureMolarMassSqrt > 0 ? weightedGasViscosity / mixtureMolarMassSqrt : 0;

  const epsilonMix = Math.pow(epsilonMixSum, 1 / 6);
  // Reduced density ρ_r = Vc_mix / Vm, using NeqSim's volume-translated molar volume
  // (Vm = ZRT/P − Σ xᵢ cᵢ) — LBC reads the corrected density, not the raw cubic one.
  const cMix = x.reduce((s, xi, i) => s + xi * (fluid.c?.[i] ?? 0), 0); // [m³/mol]
  const Vm = (Z * R * T) / P - cMix; // m³/mol
  const molarDensityCm3 = 1 / Vm / 1e6; // mol/cm³
  const reducedDensity = molarDensityCm3 * volumeMixSum;

  let dense = 0;
  if (epsilonMix > 0 && reducedDensity > 0) {
    const rd = reducedDensity;
    const poly = A[0] + A[1] * rd + A[2] * rd ** 2 + A[3] * rd ** 3 + A[4] * rd ** 4;
    dense = Math.max(0, (Math.pow(poly, 4) - 1e-4) / epsilonMix);
    dense *= 1e4; // cP → micropoise
  }

  const viscosityPaS = (dense + lowPressure) / 1e7; // micropoise → Pa·s
  return viscosityPaS * 1000; // Pa·s → cP
}
