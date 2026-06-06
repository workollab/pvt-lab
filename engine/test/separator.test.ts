/**
 * Separator-test parity vs NeqSim's `SeparatorTest` (multi-stage surface separation).
 * NeqSim's separator uses the raw EOS volume (no Peneloux translation) for its GOR/Bo ratios,
 * and only fills GOR/Bofactor on gas-producing stages — we match both.
 */
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { createFluid, type EosName } from '../src/components.js';
import { separatorTest } from '../src/experiments.js';

const g = JSON.parse(
  readFileSync(new URL('../../reference/curated/separator_golden.json', import.meta.url), 'utf8'),
) as {
  eos: EosName; comps: Record<string, number>; T: number;
  stages_T: number[]; stages_P_bar: number[];
  GOR: number[]; Bofactor: number[]; totalGOR: number;
};

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('separator-test parity vs NeqSim', () => {
  const res = separatorTest(createFluid(g.eos, g.comps), g.T, {
    stages: g.stages_T.map((t, i) => ({ T: t, P: g.stages_P_bar[i] * 1e5 })),
  });

  res.stages.forEach((s, i) => {
    it(`stage ${g.stages_P_bar[i]} bar`, () => {
      if (g.GOR[i] > 1e-9) expect(rel(s.gor, g.GOR[i])).toBeLessThan(1e-4);
      if (g.Bofactor[i] > 1e-9) expect(rel(s.Bo, g.Bofactor[i])).toBeLessThan(1e-4);
    });
  });

  it('total solution GOR (Rs)', () => {
    expect(rel(res.Rs, g.totalGOR)).toBeLessThan(1e-4);
  });
});
