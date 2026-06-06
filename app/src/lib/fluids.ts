import type { EosName } from '@workollab/pvt-engine';

export interface SampleFluid {
  name: string;
  eos: EosName;
  comps: Record<string, number>;
}

/** Demonstration fluids (component names match the bundled NeqSim component set). */
export const SAMPLE_FLUIDS: SampleFluid[] = [
  {
    name: 'Lean gas',
    eos: 'srk',
    comps: { nitrogen: 0.02, CO2: 0.01, methane: 0.9, ethane: 0.05, propane: 0.02 },
  },
  {
    name: 'Gas condensate',
    eos: 'pr',
    comps: {
      nitrogen: 0.03, CO2: 0.02, methane: 0.75, ethane: 0.07, propane: 0.04,
      'n-butane': 0.02, 'n-pentane': 0.02, 'n-heptane': 0.02, nC10: 0.03,
    },
  },
  {
    name: 'Black oil',
    eos: 'pr',
    comps: {
      methane: 0.4, ethane: 0.08, propane: 0.06, 'n-butane': 0.05, 'n-pentane': 0.05,
      'n-hexane': 0.06, 'n-heptane': 0.1, nC10: 0.2,
    },
  },
  {
    name: 'C1 / nC5 binary',
    eos: 'pr',
    comps: { methane: 0.7, 'n-pentane': 0.3 },
  },
];
