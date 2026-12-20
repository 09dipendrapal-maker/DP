import { verletDampedStep } from './integrators';

export type ChainMode = 'single' | 'coupled' | 'normal23' | 'chain';

export interface ChainParams {
  N: number; // Number of masses (1, 2, 3, 5, 10, 20)
  m: number; // Mass per block
  k: number; // Anchor / chain spring constant
  kc: number; // Coupling spring constant (used in coupled 2-mass mode)
  damping: number; // Linear damping γ >= 0
  uniformChain: boolean; // True = N-mass chain with identical springs k
}

export interface ChainState {
  x: number[]; // Displacements from equilibrium
  v: number[]; // Velocities
  t: number;
  history: { t: number; x0: number; v0: number; e1: number; e2: number }[];
}

export interface ChainTelemetry {
  kineticEnergy: number;
  potentialEnergy: number;
  totalEnergy: number;
  massEnergies: number[]; // Individual kinetic + local potential share
  normalFrequencies: number[]; // ω_p for p = 1..N
  modeCoordinates: number[]; // Q_p
  modeEnergies: number[]; // E_p = 0.5 (Q̇_p² + ω_p² Q_p²)
  dominantMode: number; // 1-indexed p with highest energy
}

export function normalModeFrequency(p: number, N: number, k: number, m: number): number {
  return 2 * Math.sqrt(k / m) * Math.sin((p * Math.PI) / (2 * (N + 1)));
}

export function initNormalMode(
  N: number,
  modeP: number,
  amplitude = 0.9,
): { x: number[]; v: number[] } {
  const x = new Array<number>(N);
  const v = new Array<number>(N).fill(0);
  for (let j = 0; j < N; j++) {
    x[j] = amplitude * Math.sin(((j + 1) * modeP * Math.PI) / (N + 1));
  }
  return { x, v };
}

export function initCoupledMode(
  mode: 'symmetric' | 'antisymmetric' | 'beating',
  amplitude = 0.9,
): { x: number[]; v: number[] } {
  if (mode === 'symmetric') return { x: [amplitude, amplitude], v: [0, 0] };
  if (mode === 'antisymmetric') return { x: [amplitude, -amplitude], v: [0, 0] };
  // Beating: excite only mass 1
  return { x: [amplitude, 0], v: [0, 0] };
}

export function createChainState(x: number[], v?: number[]): ChainState {
  return {
    x: x.slice(),
    v: v ? v.slice() : new Array<number>(x.length).fill(0),
    t: 0,
    history: [],
  };
}

export function chainAccelerations(
  pos: readonly number[],
  params: ChainParams,
): number[] {
  const N = pos.length;
  const a = new Array<number>(N).fill(0);
  const { m, k, kc, uniformChain } = params;

  if (N === 1) {
    a[0] = (-k / m) * pos[0];
    return a;
  }

  if (N === 2 && !uniformChain) {
    // Classic 2-mass coupled system: wall -[k]- m1 -[kc]- m2 -[k]- wall
    const f1 = -k * pos[0] + kc * (pos[1] - pos[0]);
    const f2 = -k * pos[1] - kc * (pos[1] - pos[0]);
    a[0] = f1 / m;
    a[1] = f2 / m;
    return a;
  }

  // Uniform N-mass harmonic chain with fixed rigid walls at j=0 and j=N+1
  for (let i = 0; i < N; i++) {
    const left = i === 0 ? 0 : pos[i - 1];
    const right = i === N - 1 ? 0 : pos[i + 1];
    a[i] = (k / m) * (left + right - 2 * pos[i]);
  }
  return a;
}

export function stepChain(
  state: ChainState,
  params: ChainParams,
  dt: number,
): ChainState {
  const substeps = 6;
  const h = dt / substeps;
  let x = state.x.slice();
  let v = state.v.slice();
  for (let s = 0; s < substeps; s++) {
    const res = verletDampedStep(x, v, h, params.damping, (pos) =>
      chainAccelerations(pos, params),
    );
    x = res.x;
    v = res.v;
  }
  const t = state.t + dt;
  const e1 =
    x.length >= 1 ? 0.5 * params.m * v[0] * v[0] + 0.5 * params.k * x[0] * x[0] : 0;
  const e2 =
    x.length >= 2 ? 0.5 * params.m * v[1] * v[1] + 0.5 * params.k * x[1] * x[1] : 0;

  const entry = { t, x0: x[0] ?? 0, v0: v[0] ?? 0, e1, e2 };
  const history =
    state.history.length < 220
      ? [...state.history, entry]
      : [...state.history.slice(1), entry];

  return { x, v, t, history };
}

export function computeChainTelemetry(
  state: ChainState,
  params: ChainParams,
): ChainTelemetry {
  const N = state.x.length;
  const { m, k, kc, uniformChain } = params;

  let T = 0;
  for (let i = 0; i < N; i++) {
    T += 0.5 * m * state.v[i] * state.v[i];
  }

  let V = 0;
  const massEnergies = new Array<number>(N).fill(0);
  if (N === 1) {
    V = 0.5 * k * state.x[0] * state.x[0];
    massEnergies[0] = T + V;
  } else if (N === 2 && !uniformChain) {
    const vLeft = 0.5 * k * state.x[0] * state.x[0];
    const vMid = 0.5 * kc * (state.x[1] - state.x[0]) ** 2;
    const vRight = 0.5 * k * state.x[1] * state.x[1];
    V = vLeft + vMid + vRight;
    massEnergies[0] = 0.5 * m * state.v[0] ** 2 + vLeft + 0.5 * vMid;
    massEnergies[1] = 0.5 * m * state.v[1] ** 2 + vRight + 0.5 * vMid;
  } else {
    for (let i = 0; i <= N; i++) {
      const left = i === 0 ? 0 : state.x[i - 1];
      const right = i === N ? 0 : state.x[i];
      const eSpring = 0.5 * k * (right - left) ** 2;
      V += eSpring;
      if (i > 0) massEnergies[i - 1] += 0.5 * eSpring;
      if (i < N) massEnergies[i] += 0.5 * eSpring;
    }
    for (let i = 0; i < N; i++) {
      massEnergies[i] += 0.5 * m * state.v[i] ** 2;
    }
  }

  // Exact orthonormal normal-mode projection
  const normalFrequencies: number[] = [];
  const modeCoordinates: number[] = [];
  const modeEnergies: number[] = [];

  if (N === 2 && !uniformChain) {
    const w1 = Math.sqrt(k / m);
    const w2 = Math.sqrt((k + 2 * kc) / m);
    const q1 = (state.x[0] + state.x[1]) / Math.SQRT2;
    const q2 = (state.x[0] - state.x[1]) / Math.SQRT2;
    const qd1 = (state.v[0] + state.v[1]) / Math.SQRT2;
    const qd2 = (state.v[0] - state.v[1]) / Math.SQRT2;
    normalFrequencies.push(w1, w2);
    modeCoordinates.push(q1, q2);
    modeEnergies.push(
      0.5 * m * (qd1 * qd1 + w1 * w1 * q1 * q1),
      0.5 * m * (qd2 * qd2 + w2 * w2 * q2 * q2),
    );
  } else {
    const normFactor = Math.sqrt(2 / (N + 1));
    for (let p = 1; p <= N; p++) {
      const wp = normalModeFrequency(p, N, k, m);
      let qp = 0;
      let qdp = 0;
      for (let j = 0; j < N; j++) {
        const s = normFactor * Math.sin(((j + 1) * p * Math.PI) / (N + 1));
        qp += s * state.x[j];
        qdp += s * state.v[j];
      }
      normalFrequencies.push(wp);
      modeCoordinates.push(qp);
      modeEnergies.push(0.5 * m * (qdp * qdp + wp * wp * qp * qp));
    }
  }

  let dominantMode = 1;
  let maxE = -1;
  for (let p = 0; p < modeEnergies.length; p++) {
    if (modeEnergies[p] > maxE) {
      maxE = modeEnergies[p];
      dominantMode = p + 1;
    }
  }

  return {
    kineticEnergy: T,
    potentialEnergy: V,
    totalEnergy: T + V,
    massEnergies,
    normalFrequencies,
    modeCoordinates,
    modeEnergies,
    dominantMode,
  };
}
