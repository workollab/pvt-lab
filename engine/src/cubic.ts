/**
 * Real roots of z³ + c2·z² + c1·z + c0 = 0 via Cardano's method.
 * Mirrors NeqSim's PhaseEos.solveCubic (depressed cubic + trig/Cardano branches).
 */
export function solveCubicReal(c2: number, c1: number, c0: number): number[] {
  // Depressed cubic t³ + p·t + q = 0 with z = t − c2/3.
  const shift = c2 / 3;
  const p = c1 - (c2 * c2) / 3;
  const q = (2 * c2 * c2 * c2) / 27 - (c2 * c1) / 3 + c0;

  const disc = (q * q) / 4 + (p * p * p) / 27;
  const roots: number[] = [];

  if (disc > 1e-14) {
    // one real root
    const sq = Math.sqrt(disc);
    const u = Math.cbrt(-q / 2 + sq);
    const v = Math.cbrt(-q / 2 - sq);
    roots.push(u + v - shift);
  } else if (disc < -1e-14) {
    // three distinct real roots (trigonometric form)
    const m = 2 * Math.sqrt(-p / 3);
    const theta = Math.acos((3 * q) / (p * m)) / 3;
    for (let k = 0; k < 3; k++) {
      roots.push(m * Math.cos(theta - (2 * Math.PI * k) / 3) - shift);
    }
  } else {
    // repeated roots (disc ≈ 0)
    const u = Math.cbrt(-q / 2);
    roots.push(2 * u - shift);
    roots.push(-u - shift);
  }
  return roots;
}
