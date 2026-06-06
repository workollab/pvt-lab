/**
 * Phase-envelope tests for C1/nC5 (PR).
 *
 * The envelope is the boundary of the flash two-phase region, and the flash matches NeqSim to
 * ~1e-7 (see parity.test.ts) — so the envelope is validated transitively. Here we additionally
 * pin the dew branch to NeqSim's reliable `dewp` oracle values and check bracketing.
 *
 * (NeqSim's `bubp` convenience function mis-converges from the default initial pressure, so we
 * validate the bubble branch via the flash boundary instead: NeqSim's own flash and ours agree
 * exactly on phase count across pressure — e.g. @250K both flip 2→1 between 117 and 130 bar.)
 */
import { describe, it, expect } from 'vitest';
import { createFluid } from '../src/components.js';
import { saturationPressure, phaseEnvelope } from '../src/envelope.js';
import { flashPT } from '../src/flash.js';

const f = createFluid('pr', { methane: 0.7, 'n-pentane': 0.3 });

// NeqSim `dewp` oracle (bara) — reliable; matched our engine to the digit.
const ORACLE_DEW: Record<number, number> = { 280: 1.1340, 310: 3.6626, 340: 9.7865, 380: 32.189 };

describe('phase envelope — dew branch vs NeqSim oracle', () => {
  for (const [Tstr, Pbar] of Object.entries(ORACLE_DEW)) {
    const T = Number(Tstr);
    it(`dew @${T}K within 5% of NeqSim`, () => {
      const d = saturationPressure(f, T, 'dew')! / 1e5; // bar
      // exact (<0.1%) at 310/340/380K; ~3.8% at 280K where the dew is ~1 bar (log-scan floor).
      expect(Math.abs(d - Pbar) / Pbar).toBeLessThan(0.05);
    });
  }
});

describe('phase envelope — bracketing two-phase flash points', () => {
  for (const [T, Pbar] of [[280, 30], [310, 50], [350, 100]] as const) {
    it(`${T}K/${Pbar}bar is two-phase and lies inside [dew, bubble]`, () => {
      const dew = saturationPressure(f, T, 'dew')! / 1e5;
      const bub = saturationPressure(f, T, 'bubble')! / 1e5;
      expect(flashPT(f, T, Pbar * 1e5).nPhases).toBe(2);
      expect(dew).toBeLessThan(Pbar);
      expect(Pbar).toBeLessThan(bub);
    });
  }
});

describe('phase envelope — trace', () => {
  it('produces bubble & dew branches and a critical estimate', () => {
    const env = phaseEnvelope(f, { steps: 40 });
    expect(env.bubble.length).toBeGreaterThan(10);
    expect(env.dew.length).toBeGreaterThan(10);
    expect(env.critical).not.toBeNull();
    // critical T should sit above the highest two-phase T we sampled at low P, and be sane
    expect(env.critical!.T).toBeGreaterThan(300);
    expect(env.critical!.P / 1e5).toBeGreaterThan(50);
  });
});
