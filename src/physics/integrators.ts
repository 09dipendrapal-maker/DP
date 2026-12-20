/**
 * Core numerical integrators and 3D vector algebra utilities.
 * Pure TypeScript with zero DOM or Three.js dependencies so all physics
 * engines can be unit-tested deterministically under node:test.
 */

export type Vec3 = [number, number, number];
export type Mat3 = [
  [number, number, number],
  [number, number, number],
  [number, number, number],
];

export function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vecSub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vecScale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function vecDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vecCross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vecNormSq(a: Vec3): number {
  return a[0] * a[0] + a[1] * a[1] + a[2] * a[2];
}

export function vecNorm(a: Vec3): number {
  return Math.sqrt(vecNormSq(a));
}

export function vecNormalize(a: Vec3): Vec3 {
  const n = vecNorm(a);
  return n > 1e-12 ? [a[0] / n, a[1] / n, a[2] / n] : [0, 0, 0];
}

export function mat3MulVec(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

export function mat3Mul(a: Mat3, b: Mat3): Mat3 {
  const out: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i][j] =
        a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
    }
  }
  return out;
}

export function mat3Transpose(m: Mat3): Mat3 {
  return [
    [m[0][0], m[1][0], m[2][0]],
    [m[0][1], m[1][1], m[2][1]],
    [m[0][2], m[1][2], m[2][2]],
  ];
}

export function mat3Det(m: Mat3): number {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  );
}

/**
 * 4th-order Runge-Kutta (RK4) integrator for first-order ODE systems:
 * dy/dt = f(t, y)
 */
export function rk4Step(
  y: readonly number[],
  t: number,
  dt: number,
  derivative: (t: number, state: readonly number[]) => number[],
): number[] {
  const n = y.length;
  const k1 = derivative(t, y);

  const y2 = new Array<number>(n);
  for (let i = 0; i < n; i++) y2[i] = y[i] + 0.5 * dt * k1[i];
  const k2 = derivative(t + 0.5 * dt, y2);

  const y3 = new Array<number>(n);
  for (let i = 0; i < n; i++) y3[i] = y[i] + 0.5 * dt * k2[i];
  const k3 = derivative(t + 0.5 * dt, y3);

  const y4 = new Array<number>(n);
  for (let i = 0; i < n; i++) y4[i] = y[i] + dt * k3[i];
  const k4 = derivative(t + dt, y4);

  const out = new Array<number>(n);
  const c = dt / 6;
  for (let i = 0; i < n; i++) {
    out[i] = y[i] + c * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  }
  return out;
}

/**
 * Sub-stepped RK4 advance to preserve accuracy across large frame deltas
 * or stiff potentials (e.g. near-perihelion orbits or head-on scattering).
 */
export function rk4Advance(
  y: readonly number[],
  t: number,
  dt: number,
  substeps: number,
  derivative: (t: number, state: readonly number[]) => number[],
): { y: number[]; t: number } {
  const h = dt / Math.max(1, substeps);
  let cur = y.slice();
  let curT = t;
  for (let s = 0; s < substeps; s++) {
    cur = rk4Step(cur, curT, h, derivative);
    curT += h;
  }
  return { y: cur, t: curT };
}

/**
 * Symplectic Velocity Verlet integrator for conservative second-order systems:
 * d²x/dt² = a(x)
 * Preserves phase-space volume and prevents long-term energy drift in oscillatory systems.
 */
export function verletStep(
  x: readonly number[],
  v: readonly number[],
  dt: number,
  acceleration: (pos: readonly number[], vel: readonly number[]) => number[],
): { x: number[]; v: number[] } {
  const n = x.length;
  const a0 = acceleration(x, v);

  const xNext = new Array<number>(n);
  const vHalf = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    vHalf[i] = v[i] + 0.5 * a0[i] * dt;
    xNext[i] = x[i] + vHalf[i] * dt;
  }

  const a1 = acceleration(xNext, vHalf);
  const vNext = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    vNext[i] = vHalf[i] + 0.5 * a1[i] * dt;
  }

  return { x: xNext, v: vNext };
}

/**
 * Velocity Verlet integrator with exact velocity-dependent damping handling
 * (implicit midpoint update for linear damping coefficient gamma >= 0).
 */
export function verletDampedStep(
  x: readonly number[],
  v: readonly number[],
  dt: number,
  dampingGamma: number,
  forceAccel: (pos: readonly number[]) => number[],
): { x: number[]; v: number[] } {
  const n = x.length;
  if (dampingGamma <= 1e-12) {
    return verletStep(x, v, dt, (pos) => forceAccel(pos));
  }
  const a0 = forceAccel(x);
  const dampHalf = Math.exp(-0.5 * dampingGamma * dt);
  const xNext = new Array<number>(n);
  const vHalf = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    vHalf[i] = v[i] * dampHalf + 0.5 * a0[i] * dt;
    xNext[i] = x[i] + vHalf[i] * dt;
  }
  const a1 = forceAccel(xNext);
  const vNext = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    vNext[i] = (vHalf[i] + 0.5 * a1[i] * dt) * dampHalf;
  }
  return { x: xNext, v: vNext };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function fmtNum(val: number, digits = 3): string {
  if (!Number.isFinite(val)) return '∞';
  const clean = Math.abs(val) < 1e-9 ? 0 : val;
  return clean.toFixed(digits);
}
