/**
 * Differential Liberation + Constant Volume Depletion parity vs NeqSim's own
 * pvtsimulation classes (DifferentialLiberation, ConstantVolumeDepletion).
 *
 * DL matches NeqSim to the digit everywhere its own output is sane — the one row NeqSim
 * mislabels just below the bubble point (a `calcSaturationConditions` side-effect that reports the
 * gas phase as the oil, density ≈ 107 kg/m³) is skipped, and the above-saturation Rsb is skipped
 * because NeqSim's own Rsb is contaminated by that same row (below saturation the term cancels and
 * Rs matches exactly).
 *
 * CVD matches NeqSim on the physically robust quantities — dew point, retrograde liquid dropout,
 * and gas Z. Cumulative produced moles differ because we use exact constant-volume gas removal
 * (the lab procedure) where NeqSim uses an incremental linearization.
 */
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { createFluid, type EosName } from '../src/components.js';
import { differentialLiberation, constantVolumeDepletion } from '../src/experiments.js';

const golden = JSON.parse(
  readFileSync(new URL('../../reference/curated/depletion_golden.json', import.meta.url), 'utf8'),
) as {
  dl: {
    eos: EosName; comps: Record<string, number>; T: number; satP_bar: number; P_bar: number[];
    Bo: number[]; Rs: number[]; Zgas: number[]; oilDensity: number[];
  };
  cvd: {
    eos: EosName; comps: Record<string, number>; T: number; satP_bar: number; P_bar: number[];
    Zgas: number[]; liquidRelativeVolume: number[]; cummulativeMolePercDepleted: number[];
  };
};

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('differential liberation parity vs NeqSim', () => {
  const dl = golden.dl;
  const res = differentialLiberation(createFluid(dl.eos, dl.comps), dl.T, {
    pressures: dl.P_bar.map((p) => p * 1e5),
  });
  const satPa = dl.satP_bar * 1e5;

  it('saturation pressure', () => {
    expect(rel(res.satP! / 1e5, dl.satP_bar)).toBeLessThan(5e-3);
  });

  res.rows.forEach((row, i) => {
    const sane = dl.oilDensity[i] >= 300; // skip NeqSim's mislabeled sub-bubble row
    const belowSat = row.P < satPa;
    it(`row ${dl.P_bar[i]} bar`, () => {
      if (sane) {
        expect(rel(row.Bo, dl.Bo[i])).toBeLessThan(2e-3);
        expect(rel(row.oilDensity, dl.oilDensity[i])).toBeLessThan(2e-3);
      }
      if (belowSat) expect(rel(row.Rs, dl.Rs[i])).toBeLessThan(2e-3);
      if (dl.Zgas[i] > 0 && row.Zgas) expect(rel(row.Zgas, dl.Zgas[i])).toBeLessThan(2e-3);
    });
  });
});

describe('constant volume depletion parity vs NeqSim', () => {
  const cvd = golden.cvd;
  const res = constantVolumeDepletion(createFluid(cvd.eos, cvd.comps), cvd.T, {
    pressures: cvd.P_bar.map((p) => p * 1e5),
  });

  it('saturation (dew) pressure', () => {
    expect(rel(res.satP! / 1e5, cvd.satP_bar)).toBeLessThan(5e-3);
  });

  res.rows.forEach((row, i) => {
    const twoPhase = cvd.liquidRelativeVolume[i] > 0;
    it(`row ${cvd.P_bar[i]} bar`, () => {
      if (twoPhase) {
        // within ~1-2% over most of the depletion; ~3-4% at the deepest point as the
        // removal-scheme composition drift accumulates.
        expect(rel(row.liquidDropoutPct, cvd.liquidRelativeVolume[i])).toBeLessThan(0.04);
        if (cvd.Zgas[i] > 0 && row.Zgas) expect(rel(row.Zgas, cvd.Zgas[i])).toBeLessThan(0.01);
      }
    });
  });

  it('cumulative depletion is monotonic and reaches deep depletion', () => {
    const cum = res.rows.map((r) => r.cumDepletedPct);
    for (let i = 1; i < cum.length; i++) expect(cum[i]).toBeGreaterThanOrEqual(cum[i - 1] - 1e-9);
    expect(cum[cum.length - 1]).toBeGreaterThan(70);
  });
});
