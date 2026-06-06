/**
 * @workollab/pvt-engine
 *
 * Browser-native PVT: cubic-EOS (SRK/PR) two-phase flash, phase properties, and (soon) phase
 * envelope. Rebuilt from scratch, validated against Equinor's NeqSim (Apache-2.0). Everything
 * runs locally — fluid compositions never leave the caller's machine.
 */
export * from './components.js';
export * from './eos.js';
export * from './flash.js';
export * from './envelope.js';
export * from './pvt.js';
export * from './experiments.js';
export { lbcViscosity } from './viscosity.js';
export { R } from './constants.js';

import { createFluid, type EosName } from './components.js';
import { flashPT, type FlashResult } from './flash.js';

/** Convenience: flash a composition directly. Pressure in Pa, temperature in K. */
export function flash(
  eos: EosName,
  composition: Record<string, number>,
  T: number,
  P: number,
): FlashResult {
  return flashPT(createFluid(eos, composition), T, P);
}
