/** Unit-system handling for the UI. Engine state stays SI (K, Pa); these convert for display/input. */
export type UnitSystem = 'SI' | 'field';

const PSI_PER_BAR = 14.503773773;
const LBFT3_PER_KGM3 = 0.0624279606;
const SCFSTB_PER_SM3SM3 = 5.614583; // Sm³/Sm³ → scf/STB
const RBMSCF_PER_M3SM3 = 178.1076; // res m³/Sm³ → rb/Mscf

export interface Units {
  sys: UnitSystem;
  T: { label: string; fromK: (K: number) => number; toK: (v: number) => number };
  P: { label: string; fromPa: (pa: number) => number; toPa: (v: number) => number };
  rho: { label: string; from: (kgm3: number) => number };
  mu: { label: string; from: (cP: number) => number };
  Bo: { label: string; from: (v: number) => number };
  Rs: { label: string; from: (v: number) => number };
  Bg: { label: string; from: (v: number) => number };
}

export function units(sys: UnitSystem): Units {
  const f = sys === 'field';
  return {
    sys,
    T: {
      label: f ? '°F' : '°C',
      fromK: (K) => (f ? ((K - 273.15) * 9) / 5 + 32 : K - 273.15),
      toK: (v) => (f ? ((v - 32) * 5) / 9 + 273.15 : v + 273.15),
    },
    P: {
      label: f ? 'psia' : 'bar',
      fromPa: (pa) => (f ? (pa / 1e5) * PSI_PER_BAR : pa / 1e5),
      toPa: (v) => (f ? (v / PSI_PER_BAR) * 1e5 : v * 1e5),
    },
    rho: { label: f ? 'lb/ft³' : 'kg/m³', from: (k) => (f ? k * LBFT3_PER_KGM3 : k) },
    mu: { label: 'cP', from: (c) => c },
    Bo: { label: f ? 'rb/STB' : 'm³/m³', from: (v) => v },
    Rs: { label: f ? 'scf/STB' : 'Sm³/Sm³', from: (v) => (f ? v * SCFSTB_PER_SM3SM3 : v) },
    Bg: { label: f ? 'rb/Mscf' : 'm³/Sm³', from: (v) => (f ? v * RBMSCF_PER_M3SM3 : v) },
  };
}
