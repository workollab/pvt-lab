/**
 * Black-oil property parity (Bo / Rs / Bg) vs NeqSim, using the identical single-stage
 * flash-to-standard (15 °C / 1 atm) definition and NeqSim's volume-translated phase volumes.
 */
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { createFluid, type EosName } from '../src/components.js';
import { blackOil } from '../src/pvt.js';

interface GoldenCase {
  fluid: string;
  eos: EosName;
  comps: Record<string, number>;
  T: number;
  P_bar: number;
  Bo?: number;
  Rs?: number;
  Bg?: number;
}

const golden: GoldenCase[] = JSON.parse(
  readFileSync(new URL('../../reference/curated/blackoil_golden.json', import.meta.url), 'utf8'),
);

const relOk = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('black-oil property parity vs NeqSim', () => {
  for (const g of golden) {
    it(`${g.fluid} ${g.T}K/${g.P_bar}bar`, () => {
      const bo = blackOil(createFluid(g.eos, g.comps), g.T, g.P_bar * 1e5);
      if (g.Bo != null) expect(relOk(bo.Bo!, g.Bo)).toBeLessThan(1e-4);
      if (g.Rs != null) expect(relOk(bo.Rs!, g.Rs)).toBeLessThan(1e-4);
      if (g.Bg != null) expect(relOk(bo.Bg!, g.Bg)).toBeLessThan(1e-4);
    });
  }
});
