import { rk4Advance, clamp, type Vec3 } from './integrators';

export interface TopParams {
  M: number; // Mass
  g: number; // Gravity (0 = torque-free, 9.81 = Earth, 24.79 = Jupiter)
  l: number; // Pivot to center of mass distance
  I1: number; // Transverse moment about pivot (I1 = I2)
  I3: number; // Symmetry axis moment
}

export interface TopState {
  // [phi, theta, psi, thetaDot] with conserved canonical momenta pPhi, pPsi
  phi: number;
  theta: number;
  psi: number;
  thetaDot: number;
  pPhi: number;
  pPsi: number;
  t: number;
}

export interface TopTelemetry {
  phi: number;
  theta: number;
  psi: number;
  phiDot: number;
  thetaDot: number;
  psiDot: number;
  omega3: number;
  pPhi: number;
  pPsi: number;
  kineticEnergy: number;
  potentialEnergy: number;
  totalEnergy: number;
  uEff: number;
  isSleepingStable: boolean;
  sleepingThreshold: number; // 4 * M * g * l * I1
  spinTerm: number; // I3² * ω3²
  turningThetaMin: number;
  turningThetaMax: number;
  cmWorld: Vec3;
  axisWorld: Vec3;
  omegaWorld: Vec3;
  LWorld: Vec3;
  torqueWorld: Vec3;
  gravityWorld: Vec3;
}

export function createTopState(
  params: TopParams,
  theta0: number,
  phiDot0: number,
  omega3: number,
): TopState {
  const cT = Math.cos(theta0);
  const sT = Math.sin(theta0);
  const pPsi = params.I3 * omega3;
  const pPhi = params.I1 * phiDot0 * sT * sT + pPsi * cT;
  return {
    phi: 0,
    theta: clamp(theta0, 0.06, Math.PI - 0.12),
    psi: 0,
    thetaDot: 0,
    pPhi,
    pPsi,
    t: 0,
  };
}

export function effectivePotentialTop(
  theta: number,
  params: TopParams,
  pPhi: number,
  pPsi: number,
): number {
  const sT = Math.max(Math.sin(theta), 0.03);
  const cT = Math.cos(theta);
  const diff = pPhi - pPsi * cT;
  return (diff * diff) / (2 * params.I1 * sT * sT) + params.M * params.g * params.l * cT;
}

export function computeTopRates(
  state: TopState,
  params: TopParams,
): { phiDot: number; thetaDot: number; psiDot: number; thetaDDot: number } {
  const theta = clamp(state.theta, 0.05, Math.PI - 0.1);
  const sT = Math.sin(theta);
  const cT = Math.cos(theta);
  const sT2 = Math.max(sT * sT, 0.0025);
  const diff = state.pPhi - state.pPsi * cT;

  const phiDot = diff / (params.I1 * sT2);
  const psiDot = state.pPsi / params.I3 - phiDot * cT;

  // θ̈ = - (1/I1) dU_eff/dθ
  // dU_eff/dθ = (pΨ - pΦ cosθ)(pΦ - pΨ cosθ) / (I1 sin³θ) - M g l sinθ
  const sT3 = Math.max(sT * sT2, 0.0005);
  const dU =
    (diff * (state.pPsi - state.pPhi * cT)) / (params.I1 * sT3) -
    params.M * params.g * params.l * sT;
  // Tiny sign check: for d/dθ [ (pΦ - pΨ cosθ)² / (2 I1 sin²θ) ]:
  // = [ 2(pΦ - pΨ c)(pΨ s) s² - (pΦ - pΨ c)² (2 s c) ] / (2 I1 s⁴)
  // = (pΦ - pΨ c) [ pΨ s² - pΦ c + pΨ c² ] / (I1 s³)
  // = (pΦ - pΨ c) (pΨ - pΦ c) / (I1 s³). Exact!
  const thetaDDot = -dU / params.I1;

  return { phiDot, thetaDot: state.thetaDot, psiDot, thetaDDot };
}

export function stepTop(state: TopState, params: TopParams, dt: number): TopState {
  const deriv = (_t: number, s: readonly number[]): number[] => {
    const tmp: TopState = {
      phi: s[0],
      theta: s[1],
      psi: s[2],
      thetaDot: s[3],
      pPhi: state.pPhi,
      pPsi: state.pPsi,
      t: _t,
    };
    const r = computeTopRates(tmp, params);
    return [r.phiDot, r.thetaDot, r.psiDot, r.thetaDDot];
  };

  const next = rk4Advance(
    [state.phi, state.theta, state.psi, state.thetaDot],
    state.t,
    dt,
    12,
    deriv,
  );

  let theta = next.y[1];
  let thetaDot = next.y[3];

  // Floor/pole soft guard so numerical overshoot never collapses sin(theta)=0
  if (theta < 0.055) {
    theta = 0.055;
    if (thetaDot < 0) thetaDot = -thetaDot * 0.9;
  } else if (theta > Math.PI * 0.56 && params.g > 0.01) {
    // Allow deep tilt up to ~100° without falling through optical plane
    theta = Math.PI * 0.56;
    if (thetaDot > 0) thetaDot = -thetaDot * 0.25;
  } else if (theta > Math.PI - 0.1) {
    theta = Math.PI - 0.1;
    if (thetaDot > 0) thetaDot = -thetaDot * 0.9;
  }

  return {
    ...state,
    phi: next.y[0],
    theta,
    psi: next.y[2],
    thetaDot,
    t: next.t,
  };
}

export function findTurningPoints(
  params: TopParams,
  pPhi: number,
  pPsi: number,
  totalEnergy: number,
): [number, number] {
  const EPrime = totalEnergy - (pPsi * pPsi) / (2 * params.I3);
  const steps = 160;
  let minT = Math.PI;
  let maxT = 0;
  for (let i = 1; i < steps; i++) {
    const th = 0.05 + ((Math.PI - 0.1) * i) / steps;
    const u = effectivePotentialTop(th, params, pPhi, pPsi);
    if (u <= EPrime + 1e-4) {
      if (th < minT) minT = th;
      if (th > maxT) maxT = th;
    }
  }
  if (minT > maxT) {
    return [0.2, 0.2];
  }
  return [minT, maxT];
}

export function applyTorqueImpulse(
  state: TopState,
  deltaPPhi: number,
  deltaThetaDot: number,
): TopState {
  return {
    ...state,
    pPhi: state.pPhi + deltaPPhi,
    thetaDot: state.thetaDot + deltaThetaDot,
  };
}

export function computeTopTelemetry(
  state: TopState,
  params: TopParams,
): TopTelemetry {
  const rates = computeTopRates(state, params);
  const sT = Math.sin(state.theta);
  const cT = Math.cos(state.theta);
  const cP = Math.cos(state.phi);
  const sP = Math.sin(state.phi);

  const omega3 = state.pPsi / params.I3;
  const kineticEnergy =
    0.5 * params.I1 * (state.thetaDot ** 2 + rates.phiDot ** 2 * sT * sT) +
    0.5 * params.I3 * omega3 * omega3;
  const potentialEnergy = params.M * params.g * params.l * cT;
  const totalEnergy = kineticEnergy + potentialEnergy;
  const uEff = effectivePotentialTop(state.theta, params, state.pPhi, state.pPsi);

  const spinTerm = params.I3 * params.I3 * omega3 * omega3;
  const sleepingThreshold = 4 * params.M * params.g * params.l * params.I1;
  const isSleepingStable = params.g <= 0.001 || spinTerm > sleepingThreshold;

  const [turningThetaMin, turningThetaMax] = findTurningPoints(
    params,
    state.pPhi,
    state.pPsi,
    totalEnergy,
  );

  // Convert Z-up physics vectors to Three.js Y-up coordinates: (x, y, z)_phys -> (x, z, -y)_three
  const zUpToThree = (x: number, y: number, z: number): Vec3 => [x, z, -y];

  // Symmetry axis unit vector e3 in physics Z-up frame (Z-X-Z: R_z(φ) R_x(θ) e_z)
  const e3x = sP * sT;
  const e3y = -cP * sT;
  const e3z = cT;

  // Line of nodes unit vector e_phiHat-perp = (cos φ, sin φ, 0)
  const nX = cP;
  const nY = sP;
  const nZ = 0;

  // e_theta = e_phi × ... actually in Z-X-Z:
  // ω = φ̇ e_z + θ̇ n̂ + ψ̇ e_3
  const wPx = rates.thetaDot * nX + rates.psiDot * e3x;
  const wPy = rates.thetaDot * nY + rates.psiDot * e3y;
  const wPz = rates.phiDot + rates.thetaDot * nZ + rates.psiDot * e3z;

  // Angular momentum L = I1 (ω_⊥) + I3 ω3 e3, where ω_⊥ = ω - (ω·e3) e3
  const wDotE3 = omega3;
  const LPx = params.I1 * (wPx - wDotE3 * e3x) + state.pPsi * e3x;
  const LPy = params.I1 * (wPy - wDotE3 * e3y) + state.pPsi * e3y;
  const LPz = params.I1 * (wPz - wDotE3 * e3z) + state.pPsi * e3z;

  // Gravitational torque τ = r_CM × (0, 0, -M g) = (l e3) × (0, 0, -Mg)
  const mg = params.M * params.g;
  const tauPx = -params.l * mg * e3y;
  const tauPy = params.l * mg * e3x;
  const tauPz = 0;

  return {
    phi: state.phi,
    theta: state.theta,
    psi: state.psi,
    phiDot: rates.phiDot,
    thetaDot: state.thetaDot,
    psiDot: rates.psiDot,
    omega3,
    pPhi: state.pPhi,
    pPsi: state.pPsi,
    kineticEnergy,
    potentialEnergy,
    totalEnergy,
    uEff,
    isSleepingStable,
    sleepingThreshold,
    spinTerm,
    turningThetaMin,
    turningThetaMax,
    cmWorld: zUpToThree(params.l * e3x, params.l * e3y, params.l * e3z),
    axisWorld: zUpToThree(e3x, e3y, e3z),
    omegaWorld: zUpToThree(wPx, wPy, wPz),
    LWorld: zUpToThree(LPx, LPy, LPz),
    torqueWorld: zUpToThree(tauPx, tauPy, tauPz),
    gravityWorld: [0, -mg, 0],
  };
}
