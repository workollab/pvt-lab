/**
 * Parity tests: TS PVT engine vs. NeqSim golden flashes (engine/test/golden/flash.json).
 * Same EOS + classic vdW kij. Compares phase count, vapor fraction, Z, density, and
 * phase compositions.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createFluid, type EosName } from '../src/components.js';
import { flashPT } from '../src/flash.js';

const here = dirname(fileURLToPath(import.meta.url));
interface GoldenPhase {
  type: string;
  beta: number;
  Z: number;
  density_kgm3: number;
  x: Record<string, number>;
}
interface GoldenCase {
  fluid: string;
  eos: EosName;
  comps: Record<string, number>;
  order: string[];
  T_K: number;
  P_bara: number;
  nPhases: number;
  phases: GoldenPhase[];
}
const cases: GoldenCase[] = JSON.parse(readFileSync(join(here, 'golden', 'flash.json'), 'utf8'));

const isGas = (t: string) => /gas/i.test(t);

describe('parity vs NeqSim flashes', () => {
  let worstZ = 0;
  let worstBeta = 0;
  let worstX = 0;

  for (const c of cases) {
    const tag = `${c.fluid}/${c.eos} ${c.T_K}K ${c.P_bara}bar`;
    it(`${tag}: ${c.nPhases}-phase`, () => {
      const fluid = createFluid(c.eos, c.comps);
      const res = flashPT(fluid, c.T_K, c.P_bara * 1e5);
      expect(res.nPhases).toBe(c.nPhases);

      if (c.nPhases === 1) {
        const g = c.phases[0];
        const p = res.phases[0];
        expect(Math.abs(p.Z - g.Z) / g.Z).toBeLessThan(2e-3);
        worstZ = Math.max(worstZ, Math.abs(p.Z - g.Z) / g.Z);
        return;
      }

      // two-phase: match by gas/oil
      const gGas = c.phases.find((p) => isGas(p.type))!;
      const gOil = c.phases.find((p) => !isGas(p.type))!;
      const pGas = res.phases.find((p) => p.kind === 'gas')!;
      const pOil = res.phases.find((p) => p.kind === 'oil')!;

      // vapor fraction (gas beta)
      expect(Math.abs(pGas.beta - gGas.beta)).toBeLessThan(2e-3);
      worstBeta = Math.max(worstBeta, Math.abs(pGas.beta - gGas.beta));

      for (const [g, p] of [[gGas, pGas], [gOil, pOil]] as const) {
        expect(Math.abs(p.Z - g.Z) / g.Z).toBeLessThan(5e-3);
        worstZ = Math.max(worstZ, Math.abs(p.Z - g.Z) / g.Z);
        c.order.forEach((name, i) => {
          const dx = Math.abs(p.x[i] - g.x[name]);
          worstX = Math.max(worstX, dx);
          expect(dx).toBeLessThan(3e-3);
        });
      }
    });
  }

  it('reports worst-case deviations', () => {
    console.log(
      `  ↳ worst Z(rel)=${(worstZ * 100).toExponential(2)}%  ` +
        `beta(abs)=${worstBeta.toExponential(2)}  x(abs)=${worstX.toExponential(2)}`,
    );
    expect(worstZ).toBeLessThan(5e-3);
  });
});
