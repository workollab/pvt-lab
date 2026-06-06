/**
 * Incrementally trace the phase envelope, streaming points to the UI as they're computed.
 * This *is* the "watch it compute" animation — real saturation-pressure solves per temperature
 * step, scheduled across animation frames so the curve draws itself without freezing the page.
 */
import { useEffect, useRef, useState } from 'react';
import { createFluid, saturationPressure, type EosName } from '@workollab/pvt-engine';

export interface EnvPoint {
  T: number; // K
  P: number; // Pa
}
export interface Domain {
  Tmin: number;
  Tmax: number;
  Pmin: number;
  Pmax: number;
}
export interface EnvelopeState {
  bubble: EnvPoint[];
  dew: EnvPoint[];
  critical: EnvPoint | null;
  computing: boolean;
  domain: Domain;
  error: string | null;
}

const STEPS = 56;
const T_BATCH = 2; // temperature steps computed per animation frame

export function useEnvelope(eos: EosName, comps: Record<string, number>): EnvelopeState {
  const [state, setState] = useState<EnvelopeState>({
    bubble: [],
    dew: [],
    critical: null,
    computing: false,
    domain: { Tmin: 100, Tmax: 700, Pmin: 0, Pmax: 1.5e7 },
    error: null,
  });
  const raf = useRef<number | null>(null);
  const key = `${eos}|${JSON.stringify(comps)}`;

  useEffect(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    let fluid;
    try {
      fluid = createFluid(eos, comps);
    } catch (e) {
      setState((s) => ({ ...s, error: e instanceof Error ? e.message : 'bad fluid', computing: false }));
      return;
    }
    const Tcs = fluid.components.map((c) => c.Tc);
    const Tmin = Math.max(90, Math.min(...Tcs) * 0.55);
    const Tmax = Math.max(...Tcs);

    const bubble: EnvPoint[] = [];
    const dew: EnvPoint[] = [];
    let critical: EnvPoint | null = null;
    let bestGap = Infinity;
    let i = 0;

    setState((s) => ({ ...s, bubble: [], dew: [], critical: null, computing: true, error: null }));

    const tick = () => {
      for (let b = 0; b < T_BATCH && i <= STEPS; b++, i++) {
        const T = Tmin + ((Tmax - Tmin) * i) / STEPS;
        let pb: number | null = null;
        let pd: number | null = null;
        try {
          pb = saturationPressure(fluid!, T, 'bubble');
          pd = saturationPressure(fluid!, T, 'dew');
        } catch {
          /* skip bad point */
        }
        if (pb) bubble.push({ T, P: pb });
        if (pd) dew.push({ T, P: pd });
        if (pb && pd) {
          const gap = Math.abs(pb - pd) / Math.max(pb, pd);
          if (gap < bestGap) {
            bestGap = gap;
            critical = { T, P: (pb + pd) / 2 };
          }
        }
      }
      const allP = [...bubble, ...dew].map((p) => p.P);
      const Pmax = allP.length ? Math.max(...allP) * 1.15 : 1.5e7;
      const done = i > STEPS;
      setState({
        bubble: [...bubble],
        dew: [...dew],
        critical,
        computing: !done,
        domain: { Tmin: Tmin - 10, Tmax: Tmax + 10, Pmin: 0, Pmax },
        error: null,
      });
      if (!done) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}
