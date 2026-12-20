import { mat3Mul, mat3MulVec, type Mat3, type Vec3 } from './integrators';

export interface GyroParams {
  spinSpeed: number; // ω_s (rad/s)
  rotorMass: number; // M (kg)
  rotorRadius: number; // R (m)
  axleLength: number; // r (m) from pivot to CM
  tiltAngleDeg: number; // θ (deg)
  gravity: number; // g (m/s²)
}

export interface GyroMetrics {
  I1: number; // transverse moment about CM
  I2: number;
  I3: number; // axial spin moment = 0.5 M R²
  I1Pivot: number; // parallel-axis about pivot = I1 + M r²
  precessionRate: number; // steady Ω_p ≈ M g r / (I3 ω_s)
  Lmag: number; // |L| ≈ I3 ω_s
  torqueMag: number; // |τ| = M g r sin(θ)
  rotationalKE: number; // T = 0.5 I3 ω_s² + 0.5 I1Pivot Ω_p² sin²(θ)
}

/** Z-X-Z Euler angle rotation matrices (intrinsic φ -> θ -> ψ) */
export function rotZ(angle: number): Mat3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [
    [c, -s, 0],
    [s, c, 0],
    [0, 0, 1],
  ];
}

export function rotX(angle: number): Mat3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [
    [1, 0, 0],
    [0, c, -s],
    [0, s, c],
  ];
}

/**
 * Full Z-X-Z Euler rotation matrix R(φ, θ, ψ) = R_z(ψ) R_x(θ) R_z(φ)
 * maps lab-frame vectors to body-frame vectors (active inverse = transpose).
 */
export function eulerZXZMatrix(phi: number, theta: number, psi: number): Mat3 {
  return mat3Mul(rotZ(psi), mat3Mul(rotX(theta), rotZ(phi)));
}

/**
 * Lab-frame orientation matrix of the body axes:
 * B(φ, θ, ψ) = R_z(φ) R_x(θ) R_z(ψ) = Rᵀ
 */
export function bodyToLabMatrix(phi: number, theta: number, psi: number): Mat3 {
  return mat3Mul(rotZ(phi), mat3Mul(rotX(theta), rotZ(psi)));
}

/**
 * Body-frame angular velocity components in Z-X-Z Euler angles:
 * ω₁ = φ̇ sinθ sinψ + θ̇ cosψ
 * ω₂ = φ̇ sinθ cosψ - θ̇ sinψ
 * ω₃ = φ̇ cosθ + ψ̇
 */
export function bodyAngularVelocity(
  theta: number,
  psi: number,
  phiDot: number,
  thetaDot: number,
  psiDot: number,
): Vec3 {
  const sT = Math.sin(theta);
  const cT = Math.cos(theta);
  const sP = Math.sin(psi);
  const cP = Math.cos(psi);
  return [
    phiDot * sT * sP + thetaDot * cP,
    phiDot * sT * cP - thetaDot * sP,
    phiDot * cT + psiDot,
  ];
}

export function computeGyroMetrics(params: GyroParams): GyroMetrics {
  const { spinSpeed, rotorMass, rotorRadius, axleLength, tiltAngleDeg, gravity } = params;
  // Thin disc/wheel approximation with slight rim weighting: I3 = 0.72 M R²
  const I3 = 0.72 * rotorMass * rotorRadius * rotorRadius;
  const I1 = 0.36 * rotorMass * rotorRadius * rotorRadius;
  const I2 = I1;
  const I1Pivot = I1 + rotorMass * axleLength * axleLength;

  const theta = (tiltAngleDeg * Math.PI) / 180;
  const omegaSafe = Math.abs(spinSpeed) < 0.4 ? (spinSpeed >= 0 ? 0.4 : -0.4) : spinSpeed;
  const precessionRate = (rotorMass * gravity * axleLength) / (I3 * omegaSafe);
  const Lmag = I3 * Math.abs(spinSpeed);
  const torqueMag = rotorMass * gravity * axleLength * Math.sin(theta);

  const rotationalKE =
    0.5 * I3 * spinSpeed * spinSpeed +
    0.5 * I1Pivot * precessionRate * precessionRate * Math.sin(theta) * Math.sin(theta);

  return {
    I1,
    I2,
    I3,
    I1Pivot,
    precessionRate,
    Lmag,
    torqueMag,
    rotationalKE,
  };
}

/**
 * Compute rotational kinetic energy T = 1/2 ωᵀ I ω in the principal body frame.
 */
export function rotationalKineticEnergy(omegaBody: Vec3, I: Vec3): number {
  return 0.5 * (I[0] * omegaBody[0] ** 2 + I[1] * omegaBody[1] ** 2 + I[2] * omegaBody[2] ** 2);
}

/** Transform a body-frame vector into Three.js world space (Z-up physics -> Y-up Three.js). */
export function physicsZUpToThreeYUp(v: Vec3): Vec3 {
  return [v[0], v[2], -v[1]];
}

export function getGyroAxesWorld(phi: number, theta: number, psi: number) {
  const B = bodyToLabMatrix(phi, theta, psi);
  const xBodyZUp = mat3MulVec(B, [1, 0, 0]);
  const yBodyZUp = mat3MulVec(B, [0, 1, 0]);
  const zBodyZUp = mat3MulVec(B, [0, 0, 1]);
  const lineOfNodesZUp: Vec3 = [Math.cos(phi), Math.sin(phi), 0];
  return {
    xBody: physicsZUpToThreeYUp(xBodyZUp),
    yBody: physicsZUpToThreeYUp(yBodyZUp),
    zBody: physicsZUpToThreeYUp(zBodyZUp),
    lineOfNodes: physicsZUpToThreeYUp(lineOfNodesZUp),
  };
}
