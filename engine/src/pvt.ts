/**
 * PVT experiments derived from the flash.
 *  - Constant Composition Expansion (CCE / CME): sweep pressure at fixed T, reporting phase split,
 *    Z, densities, molecular weights, viscosities, liquid dropout, relative volume, and black-oil
 *    properties (Bo, Rs, Bg).
 *  - Black-oil properties via a single-stage flash to standard conditions.
 * (CVD / differential liberation / multi-stage separator are follow-ups.)
 */
import type { Fluid } from './components.js';
import { flashPT } from './flash.js';
import { saturationPressure } from './envelope.js';
import { lbcViscosity } from './viscosity.js';
import { R } from './constants.js';

const MW_AIR = 28.96546; // g/mol

/** Standard (metric) conditions: 15 °C, 1 atm. Surface volumes are Sm³. */
export const T_SC = 288.15; // K
export const P_SC = 101325; // Pa
const RHO_WATER_SC = 999.014; // kg/m³ at 15 °C (for SG / °API)

const phaseMw = (fluid: Fluid, x: number[]) =>
  x.reduce((s, xi, i) => s + xi * fluid.components[i].Mw, 0); // g/mol

/** Volume-translated molar volume [m³/mol] (Peneloux), consistent with `density()`. */
const molarVolume = (fluid: Fluid, x: number[], Z: number, T: number, P: number) => {
  const cMix = x.reduce((s, xi, i) => s + xi * (fluid.c?.[i] ?? 0), 0);
  return (Z * R * T) / P - cMix;
};

/** Flash a single composition to standard conditions; return surface oil/gas volumes (per mole). */
function surface(fluid: Fluid, x: number[]): { Voil: number; Vgas: number; stoDensity: number | null } {
  const total = x.reduce((s, v) => s + v, 0) || 1;
  const z = x.map((v) => v / total);
  const r = flashPT({ ...fluid, z }, T_SC, P_SC);
  let Voil = 0;
  let Vgas = 0;
  let stoDensity: number | null = null;
  for (const ph of r.phases) {
    const v = ph.beta * molarVolume(fluid, ph.x, ph.Z, T_SC, P_SC);
    if (ph.kind === 'oil') {
      Voil += v;
      stoDensity = ph.density;
    } else {
      Vgas += v;
    }
  }
  return { Voil, Vgas, stoDensity };
}

export interface BlackOil {
  /** Oil formation volume factor (res m³ / Sm³ stock-tank oil). */
  Bo: number | null;
  /** Solution gas-oil ratio (Sm³ gas / Sm³ stock-tank oil). */
  Rs: number | null;
  /** Gas formation volume factor (res m³ / Sm³ surface gas). */
  Bg: number | null;
  /** Stock-tank oil density [kg/m³] and °API. */
  stoDensity: number | null;
  api: number | null;
  /** Condensate yield from the reservoir gas (Sm³ oil / Sm³ gas), null if dry. */
  cgr: number | null;
}

/** Black-oil properties from a single-stage flash to standard conditions at reservoir (T,P). */
export function blackOil(fluid: Fluid, T: number, P: number): BlackOil {
  const r = flashPT(fluid, T, P);
  const oil = r.phases.find((p) => p.kind === 'oil') ?? null;
  const gas = r.phases.find((p) => p.kind === 'gas') ?? null;

  let Bo: number | null = null;
  let Rs: number | null = null;
  let stoDensity: number | null = null;
  let api: number | null = null;
  if (oil) {
    const Vres = molarVolume(fluid, oil.x, oil.Z, T, P);
    const s = surface(fluid, oil.x);
    if (s.Voil > 0) {
      Bo = Vres / s.Voil;
      Rs = s.Vgas / s.Voil;
    }
    stoDensity = s.stoDensity;
    if (stoDensity && stoDensity > 0) api = 141.5 / (stoDensity / RHO_WATER_SC) - 131.5;
  }

  let Bg: number | null = null;
  let cgr: number | null = null;
  if (gas) {
    const Vres = molarVolume(fluid, gas.x, gas.Z, T, P);
    const s = surface(fluid, gas.x);
    if (s.Vgas > 0) {
      Bg = Vres / s.Vgas;
      cgr = s.Voil > 0 ? s.Voil / s.Vgas : null;
    }
  }
  return { Bo, Rs, Bg, stoDensity, api, cgr };
}

export interface CcePhase {
  Z: number;
  density: number; // kg/m³
  Mw: number; // g/mol
  viscosity: number; // cP (LBC)
}
export interface CceRow {
  P: number; // Pa
  nPhases: number;
  liquidVolPct: number; // liquid volume as % of total cell volume
  relVol: number; // total molar volume / volume at saturation
  Zoverall: number; // P·Vtot/(RT)
  gravity: number | null; // gas relative density (air = 1)
  Bo: number | null; // res oil FVF (reservoir liquid)
  Rs: number | null; // solution GOR (reservoir liquid)
  Bg: number | null; // gas FVF (reservoir gas)
  gas: CcePhase | null;
  oil: CcePhase | null;
}
export interface CceResult {
  T: number;
  satP: number | null; // upper two-phase boundary (Pa)
  rows: CceRow[]; // high → low pressure
}

export interface CceOptions {
  Pmax?: number;
  Pmin?: number;
  steps?: number;
}

/** Constant Composition Expansion at temperature T. */
export function cce(fluid: Fluid, T: number, opts: CceOptions = {}): CceResult {
  const satP = saturationPressure(fluid, T, 'bubble'); // upper 2↔1 boundary = CCE saturation
  const Pmax = opts.Pmax ?? (satP ? satP * 1.4 : 5e7);
  const Pmin = opts.Pmin ?? (satP ? Math.max(satP * 0.05, 3e5) : 5e5);
  const steps = opts.steps ?? 40;

  const evalP = (P: number) => {
    const r = flashPT(fluid, T, P);
    let vtot = 0;
    let vLiq = 0;
    let gas: CcePhase | null = null;
    let oil: CcePhase | null = null;
    let gravity: number | null = null;
    for (const ph of r.phases) {
      const v = (ph.Z * R * T) / P; // m³/mol (raw, for liquid-volume % parity with NeqSim)
      vtot += ph.beta * v;
      const mw = phaseMw(fluid, ph.x);
      const mu = lbcViscosity(fluid, ph.x, T, P, ph.Z);
      if (ph.kind === 'gas') {
        gas = { Z: ph.Z, density: ph.density, Mw: mw, viscosity: mu };
        gravity = mw / MW_AIR;
      } else {
        oil = { Z: ph.Z, density: ph.density, Mw: mw, viscosity: mu };
        vLiq += ph.beta * v;
      }
    }
    const bo = blackOil(fluid, T, P);
    return { r, vtot, vLiq, gas, oil, gravity, bo };
  };

  const vsat = satP ? evalP(satP).vtot : null;
  const rows: CceRow[] = [];
  for (let i = 0; i <= steps; i++) {
    const P = Pmax * Math.pow(Pmin / Pmax, i / steps); // log spacing, high → low
    const { r, vtot, vLiq, gas, oil, gravity, bo } = evalP(P);
    rows.push({
      P,
      nPhases: r.nPhases,
      liquidVolPct: (100 * vLiq) / vtot,
      relVol: vsat ? vtot / vsat : NaN,
      Zoverall: (P * vtot) / (R * T),
      gravity,
      Bo: bo.Bo,
      Rs: bo.Rs,
      Bg: bo.Bg,
      gas,
      oil,
    });
  }
  return { T, satP, rows };
}
