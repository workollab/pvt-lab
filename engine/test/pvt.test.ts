/**
 * CCE (constant composition expansion) tests for the gas-condensate fluid @ 90 °C (PR).
 * Liquid dropout validated against NeqSim phase volumes (β·Z), and the retrograde hump checked.
 */
import { describe, it, expect } from 'vitest';
import { createFluid } from '../src/components.js';
import { cce } from '../src/pvt.js';
import { flashPT } from '../src/flash.js';

const GC = {
  nitrogen: 0.03, CO2: 0.02, methane: 0.75, ethane: 0.07, propane: 0.04,
  'n-butane': 0.02, 'n-pentane': 0.02, 'n-heptane': 0.02, nC10: 0.03,
};
const T = 273.15 + 90;
const f = createFluid('pr', GC);

// NeqSim liquid volume % (β·Z) at these pressures — matched our engine to 3 decimals.
const ORACLE_LIQ: Record<number, number> = { 188: 8.156, 142: 7.054, 108: 5.215, 62: 2.581 };

const liqPct = (Pbar: number) => {
  const r = flashPT(f, T, Pbar * 1e5);
  if (r.nPhases < 2) return 0;
  let tot = 0;
  let oil = 0;
  for (const ph of r.phases) {
    tot += ph.beta * ph.Z;
    if (ph.kind === 'oil') oil += ph.beta * ph.Z;
  }
  return (oil / tot) * 100;
};

describe('CCE liquid dropout vs NeqSim', () => {
  for (const [Pstr, val] of Object.entries(ORACLE_LIQ)) {
    it(`liquid vol% @${Pstr}bar matches NeqSim`, () => {
      expect(Math.abs(liqPct(Number(Pstr)) - val)).toBeLessThan(0.01);
    });
  }
});

describe('CCE table', () => {
  const res = cce(f, T, { steps: 30 });

  it('has a saturation (dew) pressure and single-phase above it', () => {
    expect(res.satP! / 1e5).toBeGreaterThan(150);
    const above = res.rows.find((r) => r.P > res.satP! * 1.1)!;
    expect(above.nPhases).toBe(1);
    expect(above.liquidVolPct).toBeCloseTo(0, 5);
  });

  it('shows a retrograde dropout hump (rise then fall below the dew point)', () => {
    const drops = res.rows.filter((r) => r.nPhases === 2).map((r) => r.liquidVolPct);
    const peak = Math.max(...drops);
    expect(peak).toBeGreaterThan(5); // meaningful condensate dropout
    // peak occurs below the dew point and dropout decreases toward low P (revaporization)
    const last = drops[drops.length - 1];
    expect(last).toBeLessThan(peak);
  });

  it('relative volume increases as pressure falls', () => {
    const rv = res.rows.map((r) => r.relVol);
    expect(rv[rv.length - 1]).toBeGreaterThan(rv[0]);
  });
});
