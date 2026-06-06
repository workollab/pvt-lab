export function fmt(n: number | null | undefined, sig = 4): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const a = Math.abs(n);
  if (a !== 0 && (a < 1e-3 || a >= 1e6)) return n.toExponential(2);
  if (a >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return Number(n.toPrecision(sig)).toString();
}

/** Pa → bar. */
export const toBar = (pa: number) => pa / 1e5;
/** bar → Pa. */
export const toPa = (bar: number) => bar * 1e5;
