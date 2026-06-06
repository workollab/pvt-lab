/**
 * P–T phase envelope (hand-rolled SVG): bubble (green) + dew (blue) branches, shaded two-phase
 * region, critical point, and a draggable operating (T,P) point coloured by phase state.
 */
import { useRef, useState } from 'react';
import type { EnvPoint, Domain } from '../lib/useEnvelope.js';
import type { Units } from '../lib/units.js';

interface Props {
  bubble: EnvPoint[];
  dew: EnvPoint[];
  critical: EnvPoint | null;
  domain: Domain;
  op: { T: number; P: number };
  onOp: (T: number, P: number) => void;
  phase: 'gas' | 'oil' | 'two' | null;
  computing: boolean;
  u: Units;
}

const W = 720;
const H = 440;
const M = { top: 16, right: 18, bottom: 40, left: 60 };
const innerW = W - M.left - M.right;
const innerH = H - M.top - M.bottom;

export default function EnvelopeChart({ bubble, dew, critical, domain, op, onOp, phase, computing, u }: Props) {
  const ref = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const { Tmin, Tmax, Pmax } = domain;
  const sx = (T: number) => M.left + ((T - Tmin) / (Tmax - Tmin)) * innerW;
  const sy = (P: number) => M.top + innerH - (P / Pmax) * innerH;
  const invX = (px: number) => Tmin + ((px - M.left) / innerW) * (Tmax - Tmin);
  const invY = (py: number) => ((M.top + innerH - py) / innerH) * Pmax;

  const path = (pts: EnvPoint[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.T).toFixed(1)},${sy(p.P).toFixed(1)}`).join(' ');

  // two-phase region = dew (ascending T) then bubble (descending T)
  const twoPhase =
    bubble.length > 1 && dew.length > 1
      ? `${path(dew)} L${[...bubble].reverse().map((p) => `${sx(p.T).toFixed(1)},${sy(p.P).toFixed(1)}`).join(' L')} Z`
      : '';

  const phaseColor = phase === 'gas' ? '#6cb6ff' : phase === 'oil' ? '#6dd3a3' : phase === 'two' ? '#f5b454' : '#9aa0ab';

  const updateFromEvent = (e: React.PointerEvent) => {
    const svg = ref.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const py = ((e.clientY - r.top) / r.height) * H;
    const T = Math.min(Tmax, Math.max(Tmin, invX(px)));
    const P = Math.min(Pmax, Math.max(0, invY(py)));
    onOp(T, P);
  };

  const yTicks = Array.from({ length: 6 }, (_, i) => (Pmax * i) / 5);
  const xTicks = Array.from({ length: 6 }, (_, i) => Tmin + ((Tmax - Tmin) * i) / 5);

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
        <h3 className="text-[14px] font-semibold tracking-tight text-fg">
          Phase envelope <span className="font-normal text-dim">· P–T</span>
          {computing && <span className="ml-2 text-[11px] font-medium text-amber">tracing…</span>}
        </h3>
        <div className="flex items-center gap-3.5 text-[11px] text-muted">
          <span className="flex items-center gap-1.5"><span className="h-[2px] w-3.5 rounded bg-oil" /> bubble</span>
          <span className="flex items-center gap-1.5"><span className="h-[2px] w-3.5 rounded bg-accent" /> dew</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2.5 rounded-sm bg-amber/30" /> two-phase</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-violet" /> critical</span>
          <span className="ml-1 hidden text-dim sm:inline">· drag&nbsp;◦</span>
        </div>
      </div>
      <div className="px-3 py-2">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        role="img"
        aria-label="Pressure-temperature phase envelope"
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          setDragging(true);
          updateFromEvent(e);
        }}
        onPointerMove={(e) => dragging && updateFromEvent(e)}
        onPointerUp={() => setDragging(false)}
      >
        <defs>
          <linearGradient id="tpFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f5b454" stopOpacity="0.16" />
            <stop offset="1" stopColor="#f5b454" stopOpacity="0.02" />
          </linearGradient>
          <radialGradient id="opGlow">
            <stop offset="0" stopColor={phaseColor} stopOpacity="0.5" />
            <stop offset="1" stopColor={phaseColor} stopOpacity="0" />
          </radialGradient>
        </defs>
        {yTicks.map((P, i) => (
          <g key={`y${i}`}>
            <line x1={M.left} x2={W - M.right} y1={sy(P)} y2={sy(P)} stroke="#1c212d" strokeWidth={1} />
            <text x={M.left - 8} y={sy(P) + 3} textAnchor="end" fontSize="10" fill="#9aa0ab">
              {u.P.fromPa(P).toFixed(0)}
            </text>
          </g>
        ))}
        {xTicks.map((T, i) => (
          <text key={`x${i}`} x={sx(T)} y={H - M.bottom + 16} textAnchor="middle" fontSize="10" fill="#9aa0ab">
            {u.T.fromK(T).toFixed(0)}
          </text>
        ))}

        {twoPhase && <path d={twoPhase} fill="url(#tpFill)" />}
        {dew.length > 1 && <path d={path(dew)} fill="none" stroke="#6cb6ff" strokeWidth={2} />}
        {bubble.length > 1 && <path d={path(bubble)} fill="none" stroke="#6dd3a3" strokeWidth={2} />}

        {critical && (
          <>
            <circle cx={sx(critical.T)} cy={sy(critical.P)} r={4} fill="#a78bfa" />
            <text x={sx(critical.T) + 7} y={sy(critical.P) - 6} fontSize="10" fill="#a78bfa">
              critical
            </text>
          </>
        )}

        {/* operating point + crosshair */}
        <line x1={sx(op.T)} x2={sx(op.T)} y1={M.top} y2={M.top + innerH} stroke={phaseColor} strokeWidth={1} strokeDasharray="3 4" opacity={0.5} />
        <line x1={M.left} x2={W - M.right} y1={sy(op.P)} y2={sy(op.P)} stroke={phaseColor} strokeWidth={1} strokeDasharray="3 4" opacity={0.5} />
        <circle cx={sx(op.T)} cy={sy(op.P)} r={17} fill="url(#opGlow)" />
        <circle cx={sx(op.T)} cy={sy(op.P)} r={6} fill={phaseColor} stroke="#0a0c12" strokeWidth={2} />

        <text x={M.left + innerW / 2} y={H - 3} textAnchor="middle" fontSize="11" fill="#646e80">
          temperature ({u.T.label})
        </text>
        <text x={14} y={M.top + innerH / 2} textAnchor="middle" fontSize="11" fill="#646e80" transform={`rotate(-90 14 ${M.top + innerH / 2})`}>
          pressure ({u.P.label})
        </text>
      </svg>
      </div>
    </div>
  );
}
