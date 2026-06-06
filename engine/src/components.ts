/**
 * Component database access + fluid construction.
 */
import { COMPONENTS, KIJ, VSHIFT, type ComponentData } from './data.js';

export type EosName = 'srk' | 'pr';

export interface Component extends ComponentData {}

const BY_NAME = new Map(COMPONENTS.map((c) => [c.name, c]));
const BY_LABEL = new Map(COMPONENTS.map((c) => [c.label.toLowerCase(), c]));

/** All available components (light → heavy). */
export function listComponents(): Component[] {
  return COMPONENTS.slice();
}

/** Look up a component by NeqSim name (e.g. "methane") or label (e.g. "C1"). */
export function getComponent(nameOrLabel: string): Component {
  const c = BY_NAME.get(nameOrLabel) ?? BY_LABEL.get(nameOrLabel.toLowerCase());
  if (!c) throw new Error(`Unknown component: ${nameOrLabel}`);
  return c;
}

/** Binary interaction parameter k_ij for the given EOS (0 if not tabulated). */
export function kij(eos: EosName, a: string, b: string): number {
  if (a === b) return 0;
  const key = [a, b].sort().join('|');
  return (eos === 'pr' ? KIJ.pr : KIJ.srk)[key] ?? 0;
}

/** Peneloux volume-translation constant c_i [m³/mol] for the given EOS (0 if not tabulated). */
export function volumeShift(eos: EosName, name: string): number {
  return (eos === 'pr' ? VSHIFT.pr : VSHIFT.srk)[name] ?? 0;
}

export interface Fluid {
  eos: EosName;
  components: Component[];
  /** Mole fractions (normalized), aligned with `components`. */
  z: number[];
  /** Symmetric k_ij matrix for this fluid + EOS. */
  k: number[][];
  /** Peneloux volume-translation constants c_i [m³/mol], aligned with `components`. */
  c: number[];
}

/** Build a fluid from an EOS and a composition map {componentNameOrLabel: moleAmount}. */
export function createFluid(eos: EosName, composition: Record<string, number>): Fluid {
  const names = Object.keys(composition);
  const components = names.map(getComponent);
  const raw = names.map((n) => composition[n]);
  const total = raw.reduce((s, v) => s + v, 0);
  if (total <= 0) throw new Error('Composition must have positive total.');
  const z = raw.map((v) => v / total);
  const k = components.map((ci) => components.map((cj) => kij(eos, ci.name, cj.name)));
  const c = components.map((ci) => volumeShift(eos, ci.name));
  return { eos, components, z, k, c };
}
