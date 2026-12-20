import { rk4Advance, vecCross, vecDot, vecNorm, type Vec3 } from './integrators';

export type OrbitClass = 'Circular' | 'Elliptical' | 'Parabolic' | 'Hyperbolic';

export interface OrbitalState {
  /** State vector: [x, y, z, vx, vy, vz] in orbital XZ plane (y = 0) */
  y: number[];
  t: number;
  mu: number; // GM (standard gravitational parameter)
  mass: number; // orbiting body mass m
}

export interface OrbitalElements {
  r: number;
  v: number;
  LVec: Vec3;
  L: number;
  h: number; // specific angular momentum |r × v|
  kineticEnergy: number;
  potentialEnergy: number;
  totalEnergy: number;
  specificEnergy: number;
  eccentricity: number;
  eccVec: Vec3;
  semiMajorAxis: number; // Infinity for parabolic, negative for hyperbolic
  semiLatusRectum: number;
  rPeri: number;
  rApo: number;
  period: number; // Infinity for unbound orbits
  arealVelocity: number; // dA/dt = |L| / (2m)
  keplerRatio: number; // T² / a³ = 4π² / (GM)
  theoreticalKeplerRatio: number;
  orbitClass: OrbitClass;
  escapeVelocity: number;
  circularVelocity: number;
}

export interface HohmannTransfer {
  r1: number;
  r2: number;
  vCirc1: number;
  vCirc2: number;
  aTransfer: number;
  eTransfer: number;
  vTransferPeri: number;
  vTransferApo: number;
  deltaV1: number;
  deltaV2: number;
  totalDeltaV: number;
  transferTime: number;
}

export function orbitalDerivative(mu: number) {
  return (_t: number, s: readonly number[]): number[] => {
    const x = s[0];
    const y = s[1];
    const z = s[2];
    const r2 = x * x + y * y + z * z;
    const r = Math.sqrt(r2);
    const invR3 = r > 0.08 ? 1 / (r2 * r) : 1 / (0.08 * 0.08 * 0.08);
    const factor = -mu * invR3;
    return [s[3], s[4], s[5], factor * x, factor * y, factor * z];
  };
}

export function stepOrbital(state: OrbitalState, dt: number): OrbitalState {
  const r = Math.sqrt(state.y[0] ** 2 + state.y[1] ** 2 + state.y[2] ** 2);
  // Adaptive substep count for accuracy near perihelion
  const substeps = r < 2.2 ? 12 : r < 4.5 ? 8 : 4;
  const next = rk4Advance(state.y, state.t, dt, substeps, orbitalDerivative(state.mu));
  return {
    ...state,
    y: next.y,
    t: next.t,
  };
}

export function computeOrbitalElements(
  state: OrbitalState,
): OrbitalElements {
  const rVec: Vec3 = [state.y[0], state.y[1], state.y[2]];
  const vVec: Vec3 = [state.y[3], state.y[4], state.y[5]];
  const r = Math.max(vecNorm(rVec), 1e-6);
  const v = vecNorm(vVec);
  const mu = state.mu;
  const m = state.mass;

  // Specific angular momentum h = r × v
  const hVec = vecCross(rVec, vVec);
  const h = vecNorm(hVec);
  const LVec: Vec3 = [hVec[0] * m, hVec[1] * m, hVec[2] * m];
  const L = h * m;

  const kineticEnergy = 0.5 * m * v * v;
  const potentialEnergy = -(mu * m) / r;
  const totalEnergy = kineticEnergy + potentialEnergy;
  const specificEnergy = totalEnergy / m;

  // Eccentricity vector: e = ((v² - μ/r) r - (r·v) v) / μ
  const rDotV = vecDot(rVec, vVec);
  const c1 = v * v - mu / r;
  const eccVec: Vec3 = [
    (c1 * rVec[0] - rDotV * vVec[0]) / mu,
    (c1 * rVec[1] - rDotV * vVec[1]) / mu,
    (c1 * rVec[2] - rDotV * vVec[2]) / mu,
  ];
  const e = vecNorm(eccVec);

  const semiLatusRectum = (h * h) / mu;

  let orbitClass: OrbitClass;
  if (Math.abs(e) < 0.025) {
    orbitClass = 'Circular';
  } else if (e < 0.985) {
    orbitClass = 'Elliptical';
  } else if (e <= 1.02) {
    orbitClass = 'Parabolic';
  } else {
    orbitClass = 'Hyperbolic';
  }

  let semiMajorAxis: number;
  let rPeri: number;
  let rApo: number;
  let period: number;
  if (Math.abs(specificEnergy) < 1e-4) {
    semiMajorAxis = Infinity;
    rPeri = semiLatusRectum / 2;
    rApo = Infinity;
    period = Infinity;
  } else {
    semiMajorAxis = -mu / (2 * specificEnergy);
    rPeri = semiLatusRectum / (1 + e);
    if (e < 0.999) {
      rApo = semiMajorAxis * (1 + e);
      period = 2 * Math.PI * Math.sqrt(Math.pow(semiMajorAxis, 3) / mu);
    } else {
      rApo = Infinity;
      period = Infinity;
    }
  }

  const theoreticalKeplerRatio = (4 * Math.PI * Math.PI) / mu;
  const keplerRatio =
    Number.isFinite(period) && Number.isFinite(semiMajorAxis) && semiMajorAxis > 0
      ? (period * period) / Math.pow(semiMajorAxis, 3)
      : NaN;

  return {
    r,
    v,
    LVec,
    L,
    h,
    kineticEnergy,
    potentialEnergy,
    totalEnergy,
    specificEnergy,
    eccentricity: e,
    eccVec,
    semiMajorAxis,
    semiLatusRectum,
    rPeri,
    rApo,
    period,
    arealVelocity: L / (2 * m),
    keplerRatio,
    theoreticalKeplerRatio,
    orbitClass,
    escapeVelocity: Math.sqrt((2 * mu) / r),
    circularVelocity: Math.sqrt(mu / r),
  };
}

export function computeHohmannTransfer(
  mu: number,
  r1: number,
  r2: number,
): HohmannTransfer {
  const vCirc1 = Math.sqrt(mu / r1);
  const vCirc2 = Math.sqrt(mu / r2);
  const aTransfer = 0.5 * (r1 + r2);
  const eTransfer = Math.abs(r2 - r1) / (r1 + r2);
  const vTransferPeri = Math.sqrt(mu * (2 / r1 - 1 / aTransfer));
  const vTransferApo = Math.sqrt(mu * (2 / r2 - 1 / aTransfer));
  const deltaV1 = vTransferPeri - vCirc1;
  const deltaV2 = vCirc2 - vTransferApo;
  const transferTime = Math.PI * Math.sqrt(Math.pow(r1 + r2, 3) / (8 * mu));

  return {
    r1,
    r2,
    vCirc1,
    vCirc2,
    aTransfer,
    eTransfer,
    vTransferPeri,
    vTransferApo,
    deltaV1,
    deltaV2,
    totalDeltaV: Math.abs(deltaV1) + Math.abs(deltaV2),
    transferTime,
  };
}

/**
 * Sample analytical conic section points in orbital XZ plane for drawing
 * clean orbit guide ellipses/parabolas/hyperbolas and foci markers.
 */
export function sampleConicPoints(
  elements: OrbitalElements,
  maxRadius = 26,
  segments = 160,
): Vec3[] {
  const { eccVec, eccentricity: e, semiLatusRectum: p } = elements;
  // Unit vector pointing toward periapsis
  let px = 1;
  let pz = 0;
  if (e > 1e-4) {
    px = eccVec[0] / e;
    pz = eccVec[2] / e;
  }
  // Perpendicular vector in orbital plane (respecting sign of h_y)
  const hSign = elements.LVec[1] >= 0 ? -1 : 1;
  const qx = -pz * hSign;
  const qz = px * hSign;

  const pts: Vec3[] = [];
  if (e < 0.985) {
    for (let i = 0; i <= segments; i++) {
      const nu = (i / segments) * Math.PI * 2;
      const r = p / (1 + e * Math.cos(nu));
      if (!Number.isFinite(r) || r > maxRadius * 2) continue;
      pts.push([
        r * (Math.cos(nu) * px + Math.sin(nu) * qx),
        0,
        r * (Math.cos(nu) * pz + Math.sin(nu) * qz),
      ]);
    }
  } else {
    const cosLimit = Math.max(-0.999, (p / maxRadius - 1) / Math.max(e, 1e-6));
    const maxNu = Math.acos(Math.min(1, cosLimit)) * 0.98;
    for (let i = 0; i <= segments; i++) {
      const nu = -maxNu + (2 * maxNu * i) / segments;
      const denom = 1 + e * Math.cos(nu);
      if (denom <= 0.02) continue;
      const r = p / denom;
      if (r > maxRadius) continue;
      pts.push([
        r * (Math.cos(nu) * px + Math.sin(nu) * qx),
        0,
        r * (Math.cos(nu) * pz + Math.sin(nu) * qz),
      ]);
    }
  }
  return pts;
}

/**
 * Computes effective potential U_eff(r) = -GMm/r + L²/(2mr²) for plotting.
 */
export function effectivePotentialOrbit(
  r: number,
  mu: number,
  mass: number,
  L: number,
): number {
  return -(mu * mass) / r + (L * L) / (2 * mass * r * r);
}
