import { rk4Advance, vecNorm } from './integrators';

export interface RutherfordParams {
  b: number; // Impact parameter
  v0: number; // Initial speed (positive X direction)
  Z: number; // Target nuclear atomic number (alpha has Z1 = 2)
  kCoupling: number; // Dimensionless electrostatic scale factor (k * Z1 * e²)
}

export interface AlphaParticleState {
  id: number;
  y: number[]; // [x, y, z, vx, vy, vz]
  b: number;
  trail: [number, number, number][];
  rMin: number;
  escaped: boolean;
  simulatedAngleDeg: number;
}

export interface RutherfordMetrics {
  coulombConstant: number; // k_eff = kCoupling * Z
  initialEnergy: number; // E = 0.5 * m * v0² (m = 1)
  distanceOfClosestApproachHeadOn: number; // d = k_eff / E
  rMinTheoretical: number;
  theoreticalAngleRad: number;
  theoreticalAngleDeg: number;
  differentialCrossSection: number; // dσ/dΩ
}

/** Compute repulsive Coulomb strength K = k * Z1 * Z2 * e² (in lab units). */
export function coulombStrength(params: RutherfordParams): number {
  return params.kCoupling * params.Z;
}

export function computeRutherfordMetrics(
  params: RutherfordParams,
): RutherfordMetrics {
  const K = coulombStrength(params);
  const E = 0.5 * params.v0 * params.v0; // unit alpha mass m = 1
  const d = K / Math.max(E, 1e-6); // head-on distance of closest approach
  const bAbs = Math.abs(params.b);

  // b = (d / 2) * cot(theta / 2)  =>  theta = 2 * atan2(d, 2 * bAbs)
  const thetaRad = 2 * Math.atan2(d, 2 * bAbs);
  const thetaDeg = (thetaRad * 180) / Math.PI;

  // Closest approach for hyperbola: r_min = (d/2) * (1 + sqrt(1 + (2b/d)²))
  const rMinTheoretical = 0.5 * d * (1 + Math.sqrt(1 + (2 * bAbs / Math.max(d, 1e-6)) ** 2));

  // Differential cross section: dσ/dΩ = (d/4)² * csc⁴(θ/2)
  const sinHalf = Math.sin(thetaRad / 2);
  const differentialCrossSection =
    sinHalf > 1e-3 ? Math.pow(d / 4, 2) / Math.pow(sinHalf, 4) : Infinity;

  return {
    coulombConstant: K,
    initialEnergy: E,
    distanceOfClosestApproachHeadOn: d,
    rMinTheoretical,
    theoreticalAngleRad: thetaRad,
    theoreticalAngleDeg: thetaDeg,
    differentialCrossSection,
  };
}

export function rutherfordDerivative(K: number) {
  return (_t: number, s: readonly number[]): number[] => {
    const x = s[0];
    const y = s[1];
    const z = s[2];
    const r2 = x * x + y * y + z * z;
    const r = Math.max(Math.sqrt(r2), 0.14);
    const invR3 = 1 / (r * r * r);
    const factor = K * invR3; // repulsive: +K r / r³
    return [s[3], s[4], s[5], factor * x, factor * y, factor * z];
  };
}

export function createAlphaParticle(
  id: number,
  b: number,
  v0: number,
  startX = -14,
  zOffset = 0,
): AlphaParticleState {
  const y = [startX, b, zOffset, v0, 0, 0];
  return {
    id,
    y,
    b,
    trail: [[startX, b, zOffset]],
    rMin: vecNorm([startX, b, zOffset]),
    escaped: false,
    simulatedAngleDeg: 0,
  };
}

export function stepAlphaParticle(
  p: AlphaParticleState,
  K: number,
  dt: number,
  maxRadius = 17,
): AlphaParticleState {
  if (p.escaped) return p;
  const rCur = Math.sqrt(p.y[0] ** 2 + p.y[1] ** 2 + p.y[2] ** 2);
  const substeps = rCur < 2.5 ? 16 : rCur < 5 ? 8 : 4;
  const next = rk4Advance(p.y, 0, dt, substeps, rutherfordDerivative(K));
  const rNew = Math.sqrt(next.y[0] ** 2 + next.y[1] ** 2 + next.y[2] ** 2);
  const rMin = Math.min(p.rMin, rNew);

  const angleRad = Math.atan2(Math.abs(next.y[1]), next.y[0]);
  const simulatedAngleDeg = (angleRad * 180) / Math.PI;
  const escaped = rNew > maxRadius;

  const trail = p.trail.length < 360 ? [...p.trail, [next.y[0], next.y[1], next.y[2]] as [number, number, number]] : p.trail;

  return {
    ...p,
    y: next.y,
    trail,
    rMin,
    escaped,
    simulatedAngleDeg,
  };
}

export function computeCoulombForce(pos: [number, number, number], K: number): [number, number, number] {
  const r2 = pos[0] * pos[0] + pos[1] * pos[1] + pos[2] * pos[2];
  const r = Math.max(Math.sqrt(r2), 0.14);
  const f = K / (r * r * r);
  return [f * pos[0], f * pos[1], f * pos[2]];
}
