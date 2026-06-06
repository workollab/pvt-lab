import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createFluid, flashPT, cce, blackOil,
  type BlackOil, type CceResult, type EosName, type FlashResult,
} from '@workollab/pvt-engine';
import FluidEditor from './components/FluidEditor.js';
import ConditionsPanel from './components/ConditionsPanel.js';
import EnvelopeChart from './components/EnvelopeChart.js';
import FlashPanel from './components/FlashPanel.js';
import PhaseBehavior from './components/PhaseBehavior.js';
import DepletionPanel from './components/DepletionPanel.js';
import SeparatorPanel from './components/SeparatorPanel.js';
import { useEnvelope } from './lib/useEnvelope.js';
import { SAMPLE_FLUIDS } from './lib/fluids.js';
import { units, type UnitSystem } from './lib/units.js';
import { fmt } from './lib/format.js';

const TABS = [
  ['flash', 'Flash'],
  ['cce', 'Phase behaviour'],
  ['depletion', 'Depletion'],
  ['separator', 'Separator'],
] as const;

export default function App() {
  const [eos, setEos] = useState<EosName>(SAMPLE_FLUIDS[1].eos);
  const [comps, setComps] = useState<Record<string, number>>(SAMPLE_FLUIDS[1].comps);
  const [op, setOp] = useState({ T: 300, P: 6e6 }); // K, Pa
  const [system, setSystem] = useState<UnitSystem>('SI');
  const u = useMemo(() => units(system), [system]);
  const [tab, setTab] = useState<'flash' | 'cce' | 'depletion' | 'separator'>('flash');

  const env = useEnvelope(eos, comps);

  // Re-center the operating point once per fluid, after its envelope domain is first estimated.
  const fluidKey = `${eos}|${JSON.stringify(comps)}`;
  const pendingCenter = useRef(true);
  useEffect(() => {
    pendingCenter.current = true;
  }, [fluidKey]);
  useEffect(() => {
    if (pendingCenter.current && !env.computing && env.domain.Pmax > 0) {
      const T = env.critical ? env.critical.T * 0.88 : (env.domain.Tmin + env.domain.Tmax) / 2;
      const P = env.critical ? env.critical.P * 0.75 : env.domain.Pmax * 0.45;
      setOp({ T, P });
      pendingCenter.current = false;
    }
  }, [env.computing, env.domain, env.critical]);

  const { result, error } = useMemo((): { result: FlashResult | null; error: string | null } => {
    try {
      return { result: flashPT(createFluid(eos, comps), op.T, op.P), error: null };
    } catch (e) {
      return { result: null, error: e instanceof Error ? e.message : 'flash failed' };
    }
  }, [eos, comps, op.T, op.P]);

  const phase = result ? (result.nPhases === 2 ? 'two' : result.phases[0].kind) : null;
  const betaGas = result?.phases.find((p) => p.kind === 'gas')?.beta ?? null;
  const gasPh = result?.phases.find((p) => p.kind === 'gas') ?? null;
  const oilPh = result?.phases.find((p) => p.kind === 'oil') ?? null;

  const cceData = useMemo((): { cce: CceResult | null; error: string | null } => {
    try {
      return { cce: cce(createFluid(eos, comps), op.T, { steps: 36 }), error: null };
    } catch (e) {
      return { cce: null, error: e instanceof Error ? e.message : 'CCE failed' };
    }
  }, [eos, comps, op.T]);

  const bo = useMemo((): BlackOil | null => {
    try {
      return blackOil(createFluid(eos, comps), op.T, op.P);
    } catch {
      return null;
    }
  }, [eos, comps, op.T, op.P]);

  const onSample = (e: EosName, c: Record<string, number>) => {
    setEos(e);
    setComps(c);
  };

  // KPI band — the headline numbers, adaptive to what the flash produced.
  const densPh = oilPh ?? gasPh;
  const kpis: { label: string; value: string; unit: string; tone: string }[] = [
    { label: 'Gas Z', value: gasPh ? fmt(gasPh.Z, 4) : '—', unit: '', tone: 'text-accent' },
    {
      label: oilPh ? 'Liquid ρ' : 'Gas ρ',
      value: densPh ? fmt(u.rho.from(densPh.density), 4) : '—',
      unit: densPh ? u.rho.label : '',
      tone: oilPh ? 'text-oil' : 'text-fg',
    },
    { label: 'Bo', value: bo?.Bo != null ? fmt(u.Bo.from(bo.Bo), 3) : '—', unit: bo?.Bo != null ? u.Bo.label : '', tone: 'text-fg' },
    { label: 'Stock-tank', value: bo?.api != null ? fmt(bo.api, 3) : '—', unit: bo?.api != null ? '°API' : '', tone: 'text-fg' },
  ];

  return (
    <div className="min-h-full">
      {/* brand accent hairline */}
      <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-accent/50 to-violet/30" />

      <div className="mx-auto max-w-[1320px] px-5 py-6 sm:px-6">
        {/* HEADER */}
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-line2 bg-gradient-to-br from-ink-700 to-ink-850">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M4 18C7 11 9.5 11 12 11s5.5 .5 8-7" stroke="#6dd3a3" strokeWidth="1.9" strokeLinecap="round" />
                <path d="M4 9.5C7 6 9.5 6 12 6s5.5 1.5 8 4.5" stroke="#6cb6ff" strokeWidth="1.9" strokeLinecap="round" />
                <circle cx="12" cy="11" r="1.7" fill="#a78bfa" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[13px] text-oil">workollab</span>
                <span className="text-dim">/</span>
                <h1 className="text-[20px] font-bold tracking-tight text-fg">PVT&nbsp;Lab</h1>
              </div>
              <p className="-mt-0.5 text-[12.5px] text-muted">
                Cubic-EOS phase behaviour, two-phase flash &amp; lab experiments — in your browser
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-oil/25 bg-oil/10 px-3 py-1.5 text-[11px] font-medium text-oil sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-oil" /> Validated vs NeqSim · ~1e-7
            </span>
            <div className="inline-flex rounded-xl border border-line2 bg-ink-800 p-1 text-[11px] font-semibold">
              {(['SI', 'field'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setSystem(s)}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    system === s ? 'bg-accent/15 text-accent shadow-glow' : 'text-muted hover:text-fg'
                  }`}
                >
                  {s === 'SI' ? 'SI · °C·bar' : 'Field · °F·psia'}
                </button>
              ))}
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[348px_1fr]">
          {/* LEFT */}
          <div className="space-y-6">
            <FluidEditor eos={eos} comps={comps} onEos={setEos} onComps={setComps} onSample={onSample} />
            <ConditionsPanel
              T={op.T}
              P={op.P}
              onT={(T) => setOp((o) => ({ ...o, T }))}
              onP={(P) => setOp((o) => ({ ...o, P }))}
              comps={comps}
              phase={phase}
              beta={betaGas}
              u={u}
            />
            <div className="card p-5 text-[12px] leading-relaxed text-muted">
              <h3 className="mb-2 text-[13px] font-semibold text-fg">How it works</h3>
              <p>
                Each fluid is modelled with a cubic equation of state (SRK or Peng-Robinson) and
                van&nbsp;der&nbsp;Waals mixing. The <span className="text-fg">phase envelope</span> traces
                the bubble (β=0) and dew (β=1) loci; inside it the fluid splits into gas&nbsp;+&nbsp;liquid.
                Drag the point to flash at any temperature / pressure.
              </p>
              <p className="mt-2">
                The engine is a from-scratch TypeScript rebuild of Equinor's{' '}
                <span className="text-fg">NeqSim</span>, matched to within{' '}
                <span className="font-mono text-oil">~1e-7</span> — running entirely client-side.
              </p>
            </div>
          </div>

          {/* RIGHT */}
          <div className="space-y-6">
            {/* KPI band */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {kpis.map((k) => (
                <div key={k.label} className="kpi p-4">
                  <div className="stat-label">{k.label}</div>
                  <div className={`mt-1 font-mono text-[22px] font-semibold leading-none ${k.tone}`}>
                    {k.value}
                    {k.unit && <span className="ml-1 text-[11px] font-normal text-dim">{k.unit}</span>}
                  </div>
                </div>
              ))}
            </div>

            <EnvelopeChart
              bubble={env.bubble}
              dew={env.dew}
              critical={env.critical}
              domain={env.domain}
              op={op}
              onOp={(T, P) => setOp({ T, P })}
              phase={phase}
              computing={env.computing}
              u={u}
            />

            <div>
              <div className="mb-4 inline-flex flex-wrap gap-1 rounded-xl border border-line2 bg-ink-850 p-1 text-[13px]">
                {TABS.map(([key, lbl]) => (
                  <button
                    key={key}
                    onClick={() => setTab(key)}
                    className={`rounded-lg px-3.5 py-1.5 font-medium transition ${
                      tab === key ? 'bg-accent/15 text-accent shadow-glow' : 'text-muted hover:text-fg'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              {tab === 'flash' && (
                <FlashPanel result={result} eos={eos} comps={comps} T={op.T} P={op.P} bo={bo} error={error} u={u} />
              )}
              {tab === 'cce' && <PhaseBehavior cce={cceData.cce} opP={op.P} T={op.T} error={cceData.error} u={u} />}
              {tab === 'depletion' && <DepletionPanel eos={eos} comps={comps} T={op.T} u={u} />}
              {tab === 'separator' && <SeparatorPanel eos={eos} comps={comps} T={op.T} u={u} />}
            </div>
          </div>
        </div>

        <footer className="mt-10 border-t border-line pt-4 text-[11px] leading-relaxed text-dim">
          <p>
            Built by{' '}
            <a href="https://workollab.com" className="text-muted transition-colors hover:text-accent">Workollab</a>.
            Engine rebuilt from scratch from Equinor's{' '}
            <a href="https://github.com/equinor/neqsim" className="text-muted transition-colors hover:text-accent">NeqSim</a>{' '}
            (Apache-2.0); component data from NeqSim's open database. Technical demo, not engineering advice.
          </p>
        </footer>
      </div>
    </div>
  );
}
