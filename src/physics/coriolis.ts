import { rk4Advance, vecCross, vecDot, vecNorm, vecNormalize, vecScale, vecSub, type Vec3 } from './integrators';

export type CoriolisWorld = 'earth' | 'turntable';

export interface CoriolisParams {
  world: CoriolisWorld;
  omega: number; // Planet / turntable angular speed Ω (rad/s, can be negative)
  latitudeDeg: number; // λ ∈ [-90, 90] (used for Earth mode)
  launchSpeed: number; // v0 (initial velocity in rotating frame)
  azimuthDeg: number; // Compass angle: 0° = North, 90° = East, 180° = South, 270° = West
  radius: number; // Earth radius (or turntable launch radius)
}

export interface CoriolisState {
  // Position and velocity in the INERTIAL frame (Y is spin axis!)
  posI: Vec3;
  velI: Vec3;
  planetAngle: number; // Accumulated rotation angle θ = Ω t
  t: number;
  trailInertial: Vec3[];
  trailRotating: Vec3[];
}

export interface CoriolisTelemetry {
  omegaVec: Vec3;
  posInertial: Vec3;
  posRotating: Vec3;
  velInertial: Vec3;
  velRotating: Vec3;
  coriolisAccel: Vec3; // -2 Ω × v_rel (in rotating frame)
  centrifugalAccel: Vec3; // -Ω × (Ω × r) (in rotating frame)
  coriolisMag: number;
  centrifugalMag: number;
  horizontalCoriolisFactor: number; // 2 Ω v sin(λ)
  latitudeDeg: number;
  deflectionDistance: number;
  planetAngle: number;
  t: number;
}

/** Rotate vector around +Y spin axis by angle (active). */
export function rotateY(v: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}

export function createCoriolisState(params: CoriolisParams): CoriolisState {
  const { world, omega, latitudeDeg, launchSpeed, azimuthDeg, radius } = params;
  const az = (azimuthDeg * Math.PI) / 180;
  const omegaVec: Vec3 = [0, omega, 0];

  if (world === 'turntable') {
    const startR = radius * 0.85;
    const posI: Vec3 = [0, 0.25, startR];
    // Aim inward across center with azimuth offset
    const vRel: Vec3 = [
      Math.sin(az) * launchSpeed,
      0,
      -Math.cos(az) * launchSpeed,
    ];
    // Inertial launch velocity = v_rel + Ω × r
    const rotVel = vecCross(omegaVec, posI);
    const velI: Vec3 = [vRel[0] + rotVel[0], 0, vRel[2] + rotVel[2]];
    return {
      posI,
      velI,
      planetAngle: 0,
      t: 0,
      trailInertial: [posI],
      trailRotating: [posI],
    };
  }

  // Earth mode: launch on sphere of radius R at latitude λ, longitude 0 (+Z axis)
  const lat = (latitudeDeg * Math.PI) / 180;
  const cL = Math.cos(lat);
  const sL = Math.sin(lat);
  const posI: Vec3 = [0, radius * sL, radius * cL];

  // Local tangent basis at (lat, lon=0):
  // East (+lon): (+1, 0, 0)
  // North (+lat): (0, cos λ, -sin λ)
  const east: Vec3 = [1, 0, 0];
  const north: Vec3 = [0, cL, -sL];

  // Initial launch velocity relative to Earth's rotating surface
  const vRel: Vec3 = [
    (Math.sin(az) * east[0] + Math.cos(az) * north[0]) * launchSpeed,
    (Math.sin(az) * east[1] + Math.cos(az) * north[1]) * launchSpeed,
    (Math.sin(az) * east[2] + Math.cos(az) * north[2]) * launchSpeed,
  ];
  const vSurface = vecCross(omegaVec, posI);
  // True inertial launch velocity of projectile / air parcel:
  // v_inertial = v_surface + v_rel
  const velI: Vec3 = [
    vSurface[0] + vRel[0],
    vSurface[1] + vRel[1],
    vSurface[2] + vRel[2],
  ];

  return {
    posI,
    velI,
    planetAngle: 0,
    t: 0,
    trailInertial: [posI],
    trailRotating: [posI],
  };
}

export function stepCoriolis(
  state: CoriolisState,
  params: CoriolisParams,
  dt: number,
): CoriolisState {
  const { world, omega, radius } = params;
  const nextAngle = state.planetAngle + omega * dt;
  const nextT = state.t + dt;

  let nextPosI: Vec3;
  let nextVelI: Vec3;

  if (world === 'turntable') {
    // On a frictionless turntable, inertial puck moves in a PERFECT STRAIGHT LINE!
    nextPosI = [
      state.posI[0] + state.velI[0] * dt,
      state.posI[1],
      state.posI[2] + state.velI[2] * dt,
    ];
    nextVelI = state.velI.slice() as Vec3;
  } else {
    // On a rotating smooth sphere, inertial motion under central normal force
    // follows a GREAT-CIRCLE GEODESIC (constant speed |v_I| along sphere surface)!
    const deriv = (_t: number, s: readonly number[]): number[] => {
      const rx = s[0];
      const ry = s[1];
      const rz = s[2];
      const vx = s[3];
      const vy = s[4];
      const vz = s[5];
      const r2 = Math.max(rx * rx + ry * ry + rz * rz, 1e-6);
      const v2 = vx * vx + vy * vy + vz * vz;
      // Normal constraint acceleration: a = -(v² / r²) r
      const k = -v2 / r2;
      return [vx, vy, vz, k * rx, k * ry, k * rz];
    };
    const res = rk4Advance(
      [...state.posI, ...state.velI],
      state.t,
      dt,
      6,
      deriv,
    );
    // Project cleanly onto sphere surface & tangent plane to avoid drift
    const nPos = vecScale(vecNormalize([res.y[0], res.y[1], res.y[2]]), radius);
    const vRaw: Vec3 = [res.y[3], res.y[4], res.y[5]];
    const speed0 = vecNorm(state.velI);
    const nHat = vecNormalize(nPos);
    const radialComp = vecDot(vRaw, nHat);
    const vTan = vecSub(vRaw, vecScale(nHat, radialComp));
    const nVel = speed0 > 1e-6 ? vecScale(vecNormalize(vTan), speed0) : vTan;
    nextPosI = nPos;
    nextVelI = nVel;
  }

  // Transform inertial position to co-rotating frame (undo planet rotation by -nextAngle)
  const posR = rotateY(nextPosI, -nextAngle);

  const trailInertial =
    state.trailInertial.length < 400
      ? [...state.trailInertial, nextPosI]
      : [...state.trailInertial.slice(1), nextPosI];
  const trailRotating =
    state.trailRotating.length < 400
      ? [...state.trailRotating, posR]
      : [...state.trailRotating.slice(1), posR];

  return {
    posI: nextPosI,
    velI: nextVelI,
    planetAngle: nextAngle,
    t: nextT,
    trailInertial,
    trailRotating,
  };
}

export function computeCoriolisTelemetry(
  state: CoriolisState,
  params: CoriolisParams,
): CoriolisTelemetry {
  const omegaVec: Vec3 = [0, params.omega, 0];
  const posRotating = rotateY(state.posI, -state.planetAngle);
  const velIInRot = rotateY(state.velI, -state.planetAngle);
  // v_rel = v_inertial - Ω × r  (expressed in rotating frame coordinates)
  const omegaCrossR = vecCross(omegaVec, posRotating);
  const velRotating = vecSub(velIInRot, omegaCrossR);

  // Coriolis acceleration: a_C = -2 Ω × v_rel
  const coriolisAccel = vecScale(vecCross(omegaVec, velRotating), -2);
  // Centrifugal acceleration: a_cf = -Ω × (Ω × r)
  const centrifugalAccel = vecScale(vecCross(omegaVec, omegaCrossR), -1);

  const rNorm = Math.max(vecNorm(state.posI), 1e-6);
  const latDeg =
    params.world === 'earth'
      ? (Math.asin(Math.max(-1, Math.min(1, state.posI[1] / rNorm))) * 180) / Math.PI
      : params.latitudeDeg;

  const vRelMag = vecNorm(velRotating);
  const horizontalCoriolisFactor =
    2 * params.omega * vRelMag * Math.sin((latDeg * Math.PI) / 180);

  // Lateral deflection distance between actual rotating-frame position and
  // where a non-deflected trajectory would sit at the same elapsed time.
  const deflectionDistance = vecNorm(vecSub(posRotating, state.posI));

  return {
    omegaVec,
    posInertial: state.posI,
    posRotating,
    velInertial: state.velI,
    velRotating,
    coriolisAccel,
    centrifugalAccel,
    coriolisMag: vecNorm(coriolisAccel),
    centrifugalMag: vecNorm(centrifugalAccel),
    horizontalCoriolisFactor,
    latitudeDeg: latDeg,
    deflectionDistance,
    planetAngle: state.planetAngle,
    t: state.t,
  };
}
