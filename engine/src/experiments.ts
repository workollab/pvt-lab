/**
 * Depletion PVT experiments — stepwise flashes with phase removal.
 *
 *  - Differential Liberation (DL/DLE): at reservoir T, step pressure down from the bubble point;
 *    at each stage the evolved gas is fully removed, the remaining oil is carried to the next
 *    (lower) stage. Reports Bo, Rs, Bg, gas Z, oil density (all referred to residual oil at
 *    standard conditions). Mirrors NeqSim's `DifferentialLiberation`.
 *  - Constant Volume Depletion (CVD): at reservoir T, step pressure down from the dew point at
 *    fixed cell volume; at each stage just enough gas is removed to restore the saturation volume.
 *    Reports retrograde liquid dropout, gas Z, two-phase Z, cumulative moles produced. Mirrors
 *    NeqSim's `ConstantVolumeDepletion`.
 */
import type { Fluid } from './components.js';
import { flashPT } from './flash.js';
import { saturationPressure } from './envelope.js';
import { R } from './constants.js';

const T_SC = 288.15; // K
const P_SC = 101325; // Pa
const MW_AIR_DL = 28.0; // g/mol — NeqSim's DL gas-gravity basis (air ≈ 0.028 kg/mol)

const cMix = (fluid: Fluid, x: number[]) =>
  x.reduce((s, xi, i) => s + xi * (fluid.c?.[i] ?? 0), 0);
/** Volume-translated molar volume [m³/mol]. */
const molarVol = (fluid: Fluid, x: number[], Z: number, T: number, P: number) =>
  (Z * R * T) / P - cMix(fluid, x);
const phaseMw = (fluid: Fluid, x: number[]) =>
  x.reduce((s, xi, i) => s + xi * fluid.components[i].Mw, 0); // g/mol
const withZ = (fluid: Fluid, z: number[]): Fluid => ({ ...fluid, z });

function defaultPressures(satP: number, Pmin: number, n: number): number[] {
  // a couple of points above saturation, then linear steps down to Pmin
  const above = [satP * 1.6, satP * 1.25];
  const span = satP - Pmin;
  const below = Array.from({ length: n }, (_, i) => satP - (span * (i + 1)) / n);
  return [...above, ...below];
}

// ---------------------------------------------------------------------------
// Differential Liberation
// ---------------------------------------------------------------------------

export interface DlRow {
  P: number; // Pa
  nPhases: number;
  Bo: number; // oil FVF relative to residual oil (res vol / residual vol)
  Rs: number; // solution GOR relative to residual oil (Sm³/Sm³)
  Bg: number | null; // gas FVF (res vol / Sm³)
  Zgas: number | null;
  oilDensity: number; // kg/m³
  gasGravity: number | null; // air = 1
  relVol: number; // total volume / saturation volume
}
export interface DlResult {
  T: number;
  satP: number | null;
  residualOilDensity: number | null; // kg/m³ at standard
  rows: DlRow[]; // high → low pressure
}

export interface DepletionOptions {
  pressures?: number[]; // Pa, descending (may include points above saturation)
  Pmin?: number; // Pa, floor for the auto pressure ladder
  steps?: number; // number of sub-saturation steps for the auto ladder
}

export function differentialLiberation(fluid: Fluid, T: number, opts: DepletionOptions = {}): DlResult {
  const satP = saturationPressure(fluid, T, 'bubble');
  if (!satP) throw new Error('No bubble point at this temperature — differential liberation needs an oil.');
  const pressures = opts.pressures ?? defaultPressures(satP, opts.Pmin ?? 5e5, opts.steps ?? 10);

  // Saturation volume (1-mole basis) at the bubble point.
  const rSat = flashPT(fluid, T, satP);
  const satVol = rSat.phases.reduce((s, p) => s + p.beta * molarVol(fluid, p.x, p.Z, T, satP), 0);

  let z = fluid.z.slice();
  let n = 1.0;
  interface Stage {
    P: number; nPhases: number; totalVol: number; liquidVol: number;
    oilDensity: number; gasStd: number; gasVol: number; Zg: number | null; gasGrav: number | null;
  }
  const stages: Stage[] = [];

  for (const P of pressures) {
    const r = flashPT(withZ(fluid, z), T, P);
    const totalVol = r.phases.reduce((s, p) => s + n * p.beta * molarVol(fluid, p.x, p.Z, T, P), 0);
    let liquidVol = totalVol;
    let oilDensity = r.phases[0].density;
    let gasStd = 0;
    let gasVol = 0;
    let Zg: number | null = null;
    let gasGrav: number | null = null;

    if (r.nPhases > 1) {
      const gas = r.phases.find((p) => p.kind === 'gas')!;
      const oil = r.phases.find((p) => p.kind === 'oil')!;
      const nGas = n * gas.beta;
      const nOil = n * oil.beta;
      gasVol = nGas * molarVol(fluid, gas.x, gas.Z, T, P); // actual gas volume
      // standard volume via the real-gas law (NeqSim convention, Z of gas, Tsc=288.15):
      gasStd = (gasVol * (P / P_SC) * (T_SC / T)) / gas.Z;
      Zg = gas.Z;
      gasGrav = phaseMw(fluid, gas.x) / MW_AIR_DL;
      oilDensity = oil.density;
      liquidVol = nOil * molarVol(fluid, oil.x, oil.Z, T, P);
      // differential: remove all gas, carry the oil to the next stage
      z = oil.x.slice();
      n = nOil;
    }
    stages.push({ P, nPhases: r.nPhases, totalVol, liquidVol, oilDensity, gasStd, gasVol, Zg, gasGrav });
  }

  // Residual oil: flash the final remaining liquid to standard conditions.
  const rRes = flashPT(withZ(fluid, z), T_SC, P_SC);
  let VoilStd = 0;
  let residualOilDensity: number | null = null;
  let gasStdFinal = 0;
  for (const p of rRes.phases) {
    const v = n * p.beta * molarVol(fluid, p.x, p.Z, T_SC, P_SC);
    if (p.kind === 'oil') {
      VoilStd += v;
      residualOilDensity = p.density;
    } else {
      gasStdFinal += v;
    }
  }
  const totalGasStd = stages.reduce((s, st) => s + st.gasStd, 0) + gasStdFinal;

  let cum = 0;
  const rows: DlRow[] = stages.map((s) => {
    cum += s.gasStd;
    return {
      P: s.P,
      nPhases: s.nPhases,
      relVol: s.totalVol / satVol,
      Bo: VoilStd > 0 ? s.liquidVol / VoilStd : NaN,
      Rs: VoilStd > 0 ? (totalGasStd - cum) / VoilStd : NaN,
      Bg: s.Zg && s.gasStd > 0 ? s.gasVol / s.gasStd : null,
      Zgas: s.Zg,
      oilDensity: s.oilDensity,
      gasGravity: s.gasGrav,
    };
  });

  return { T, satP, residualOilDensity, rows };
}

// ---------------------------------------------------------------------------
// Separator test (multi-stage surface separation)
// ---------------------------------------------------------------------------

export interface SeparatorStageSpec {
  T: number; // K
  P: number; // Pa
}
export interface SeparatorStage {
  T: number; // K
  P: number; // Pa
  nPhases: number;
  gor: number; // stage gas (Sm³) per stock-tank oil (Sm³)
  Bo: number; // oil volume at this stage / stock-tank oil
  gasGravity: number | null; // air = 1
}
export interface SeparatorResult {
  T: number; // reservoir (reference) temperature
  satP: number | null;
  Bo: number; // overall oil FVF: reservoir oil (first stage) / stock-tank oil
  Rs: number; // total solution GOR = Σ stage GOR (Sm³/Sm³)
  stoDensity: number | null; // stock-tank oil density [kg/m³]
  api: number | null;
  stages: SeparatorStage[];
}

const RHO_WATER_SC = 999.014; // kg/m³ at 15 °C

/** Default 2-stage separator train: saturated reservoir oil → 15 bar/30 °C → stock tank 15 °C/1 atm. */
function defaultSeparatorStages(T: number, satP: number): SeparatorStageSpec[] {
  return [
    { T, P: satP },
    { T: 303.15, P: 15e5 },
    { T: T_SC, P: P_SC },
  ];
}

export function separatorTest(
  fluid: Fluid,
  T: number,
  opts: { stages?: SeparatorStageSpec[] } = {},
): SeparatorResult {
  const satP = saturationPressure(fluid, T, 'bubble');
  if (!satP) throw new Error('No bubble point at this temperature — the separator test needs an oil.');
  const specs = opts.stages ?? defaultSeparatorStages(T, satP);

  // NeqSim's SeparatorTest uses the raw EOS volume (no Peneloux translation) for its GOR/Bo
  // ratios — so we match it with the un-translated molar volume here.
  const vol = (Z: number, T2: number, P2: number) => (Z * R * T2) / P2;

  let z = fluid.z.slice();
  let n = 1.0;
  interface Raw { T: number; P: number; nPhases: number; m3oil: number; sm3gas: number; gasGrav: number | null; }
  const raw: Raw[] = [];

  for (const s of specs) {
    const r = flashPT(withZ(fluid, z), s.T, s.P);
    const totalVol = r.phases.reduce((a, p) => a + n * p.beta * vol(p.Z, s.T, s.P), 0);
    let m3oil = totalVol;
    let sm3gas = 0;
    let gasGrav: number | null = null;

    const gas = r.phases.find((p) => p.kind === 'gas');
    const oil = r.phases.find((p) => p.kind === 'oil');
    if (r.nPhases > 1 && gas && oil) {
      m3oil = n * oil.beta * vol(oil.Z, s.T, s.P);
      const nGas = n * gas.beta;
      // meter the removed gas at standard conditions
      const rg = flashPT(withZ(fluid, gas.x), T_SC, P_SC);
      const VmGasStd = rg.phases.reduce((a, p) => a + p.beta * vol(p.Z, T_SC, P_SC), 0);
      sm3gas = nGas * VmGasStd;
      gasGrav = phaseMw(fluid, gas.x) / 28.96546;
      // remove the gas, carry the oil to the next stage
      z = oil.x.slice();
      n = n * oil.beta;
    }
    raw.push({ T: s.T, P: s.P, nPhases: r.nPhases, m3oil, sm3gas, gasGrav });
  }

  // stock-tank oil: flash the final liquid to standard conditions
  const rST = flashPT(withZ(fluid, z), T_SC, P_SC);
  let oilVolStd = 0;
  let stoDensity: number | null = null;
  for (const p of rST.phases) {
    if (p.kind === 'oil') {
      oilVolStd += n * p.beta * vol(p.Z, T_SC, P_SC);
      stoDensity = p.density; // corrected (Peneloux) density — the physical stock-tank value
    }
  }

  const stages: SeparatorStage[] = raw.map((s) => ({
    T: s.T,
    P: s.P,
    nPhases: s.nPhases,
    gor: oilVolStd > 0 ? s.sm3gas / oilVolStd : NaN,
    Bo: oilVolStd > 0 ? s.m3oil / oilVolStd : NaN,
    gasGravity: s.gasGrav,
  }));

  const api = stoDensity && stoDensity > 0 ? 141.5 / (stoDensity / RHO_WATER_SC) - 131.5 : null;
  return {
    T,
    satP,
    Bo: stages[0]?.Bo ?? NaN,
    Rs: stages.reduce((a, s) => a + (Number.isFinite(s.gor) ? s.gor : 0), 0),
    stoDensity,
    api,
    stages,
  };
}

// ---------------------------------------------------------------------------
// Constant Volume Depletion
// ---------------------------------------------------------------------------

export interface CvdRow {
  P: number; // Pa
  nPhases: number;
  liquidDropoutPct: number; // retrograde liquid volume as % of saturation volume
  Zgas: number | null; // deviation factor of the gas
  Ztwophase: number; // overall (two-phase) Z of the cell
  cumDepletedPct: number; // cumulative moles produced as % of initial
  relVol: number; // total volume / saturation volume
}
export interface CvdResult {
  T: number;
  satP: number | null; // dew point
  rows: CvdRow[]; // high → low pressure
}

export function constantVolumeDepletion(fluid: Fluid, T: number, opts: DepletionOptions = {}): CvdResult {
  // The CVD saturation point is the upper 2↔1 boundary (the retrograde dew point for a condensate),
  // which `saturationPressure` returns in 'bubble' mode regardless of fluid type.
  const satP = saturationPressure(fluid, T, 'bubble');
  if (!satP) throw new Error('No saturation pressure at this temperature — CVD needs a saturated fluid.');
  const pressures = opts.pressures ?? defaultPressures(satP, opts.Pmin ?? 1e6, opts.steps ?? 10);

  const rSat = flashPT(fluid, T, satP);
  const satVol = rSat.phases.reduce((s, p) => s + p.beta * molarVol(fluid, p.x, p.Z, T, satP), 0);

  let z = fluid.z.slice();
  let n = 1.0;
  const n0 = 1.0;
  const rows: CvdRow[] = [];

  for (const P of pressures) {
    const r = flashPT(withZ(fluid, z), T, P);
    const totalVol = r.phases.reduce((s, p) => s + n * p.beta * molarVol(fluid, p.x, p.Z, T, P), 0);
    const cumDepletedPct = 100 * (1 - n / n0); // recorded before removal (NeqSim convention)
    const Ztwophase = (P * totalVol) / (n * R * T);

    let liquidDropoutPct = 0;
    let Zgas: number | null = null;

    if (r.nPhases > 1) {
      const gas = r.phases.find((p) => p.kind === 'gas')!;
      const oil = r.phases.find((p) => p.kind === 'oil')!;
      const oilVol = n * oil.beta * molarVol(fluid, oil.x, oil.Z, T, P);
      liquidDropoutPct = (oilVol / satVol) * 100;
      const VmGas = molarVol(fluid, gas.x, gas.Z, T, P);
      Zgas = (P * VmGas) / (R * T); // volume-corrected gas Z (NeqSim's Zvolcorr)

      // remove just enough gas to restore the saturation (constant) volume
      const excess = totalVol - satVol;
      if (excess > 0) {
        const nRemove = Math.min(excess / VmGas, n * gas.beta);
        const moles = z.map((zi, i) => n * zi - nRemove * gas.x[i]);
        const nNew = n - nRemove;
        z = moles.map((m) => m / nNew);
        n = nNew;
      }
    } else {
      const p0 = r.phases[0];
      Zgas = p0.kind === 'gas' ? (P * molarVol(fluid, p0.x, p0.Z, T, P)) / (R * T) : null;
    }

    rows.push({
      P,
      nPhases: r.nPhases,
      liquidDropoutPct,
      Zgas,
      Ztwophase,
      cumDepletedPct,
      relVol: totalVol / satVol,
    });
  }

  return { T, satP, rows };
}
