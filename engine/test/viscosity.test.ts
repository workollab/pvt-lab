/**
 * LBC viscosity parity vs NeqSim (oracle pinned to the LBC model).
 * For each golden case we flash with our engine and compute LBC viscosity from
 * our own flash result (x, Z), then compare per-phase to NeqSim's LBC viscosity.
 */
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { createFluid, type EosName } from '../src/components.js';
import { flashPT } from '../src/flash.js';
import { lbcViscosity } from '../src/viscosity.js';

interface GoldenPhase {
  type: string; // GAS | OIL
  Z: number;
  viscosity_cP: number;
}
interface GoldenCase {
  fluid: string;
  eos: EosName;
  comps: Record<string, number>;
  T: number;
  P_bar: number;
  phases: GoldenPhase[];
}

const golden: GoldenCase[] = JSON.parse(
  readFileSync(new URL('../../reference/curated/viscosity_golden.json', import.meta.url), 'utf8'),
);

describe('LBC viscosity parity vs NeqSim', () => {
  for (const g of golden) {
    const fluid = createFluid(g.eos, g.comps);
    const P = g.P_bar * 1e5;
    const r = flashPT(fluid, g.T, P);

    for (const kind of ['gas', 'oil'] as const) {
      const oraclePh = g.phases.find((p) => p.type === (kind === 'gas' ? 'GAS' : 'OIL'));
      if (!oraclePh) continue;
      it(`${g.fluid} ${g.T}K/${g.P_bar}bar — ${kind}`, () => {
        const ph = r.phases.find((p) => p.kind === kind);
        expect(ph, 'phase present in our flash').toBeTruthy();
        const mu = lbcViscosity(fluid, ph!.x, g.T, P, ph!.Z);
        const rel = Math.abs(mu - oraclePh.viscosity_cP) / oraclePh.viscosity_cP;
        // Machine-precision LBC parity (exact constants + volume translation + flash ~1e-7).
        expect(rel).toBeLessThan(1e-5);
      });
    }
  }
});
