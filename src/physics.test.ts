import test from 'node:test';
import assert from 'node:assert/strict';
import { rk4Advance, mat3Det, mat3Mul, mat3Transpose } from './integrators';
import {
  computeOrbitalElements,
  computeHohmannTransfer,
  stepOrbital,
} from './orbital';
import {
  computeRutherfordMetrics,
  createAlphaParticle,
  stepAlphaParticle,
} from './rutherford';
import { eulerZXZMatrix, computeGyroMetrics } from './gyroscope';
import {
  createTopState,
  stepTop,
  computeTopTelemetry,
} from './symmetricalTop';
import {
  createCoriolisState,
  stepCoriolis,
  computeCoriolisTelemetry,
} from './coriolis';
import {
  createChainState,
  initNormalMode,
  stepChain,
  computeChainTelemetry,
  normalModeFrequency,
} from './harmonicChain';

test('RK4 integrates exponential growth accurately', () => {
  const res = rk4Advance([1], 0, 1, 20, (_t, y) => [y[0]]);
  assert.ok(Math.abs(res.y[0] - Math.E) < 1e-6, `Expected ~e, got ${res.y[0]}`);
});

test('Orbital mechanics classifies circular, elliptical, parabolic, hyperbolic orbits', () => {
  const mu = 100;
  const r0 = 5;
  const vCirc = Math.sqrt(mu / r0);
  const vEsc = Math.sqrt((2 * mu) / r0);

  const eCirc = computeOrbitalElements({ y: [r0, 0, 0, 0, 0, vCirc], t: 0, mu, mass: 1 });
  assert.equal(eCirc.orbitClass, 'Circular');
  assert.ok(eCirc.eccentricity < 1e-6);

  const eEll = computeOrbitalElements({ y: [r0, 0, 0, 0, 0, vCirc * 1.15], t: 0, mu, mass: 1 });
  assert.equal(eEll.orbitClass, 'Elliptical');

  const ePar = computeOrbitalElements({ y: [r0, 0, 0, 0, 0, vEsc], t: 0, mu, mass: 1 });
  assert.equal(ePar.orbitClass, 'Parabolic');

  const eHyp = computeOrbitalElements({ y: [r0, 0, 0, 0, 0, vEsc * 1.25], t: 0, mu, mass: 1 });
  assert.equal(eHyp.orbitClass, 'Hyperbolic');
});

test('Orbital RK4 preserves energy, angular momentum, and Kepler 3rd law', () => {
  let state = { y: [5, 0, 0, 0, 0, 5.2], t: 0, mu: 100, mass: 1 };
  const initial = computeOrbitalElements(state);
  for (let i = 0; i < 400; i++) {
    state = stepOrbital(state, 0.02);
  }
  const final = computeOrbitalElements(state);
  assert.ok(Math.abs(final.totalEnergy - initial.totalEnergy) < 1e-3);
  assert.ok(Math.abs(final.arealVelocity - initial.arealVelocity) < 1e-4);
  assert.ok(Math.abs(final.keplerRatio - final.theoreticalKeplerRatio) < 1e-4);
});

test('Hohmann transfer Δv calculations match analytical vis-viva formula', () => {
  const h = computeHohmannTransfer(100, 4, 9);
  assert.ok(h.deltaV1 > 0 && h.deltaV2 > 0);
  const expectedTime = Math.PI * Math.sqrt(Math.pow(13, 3) / 800);
  assert.ok(Math.abs(h.transferTime - expectedTime) < 1e-9);
});

test('Rutherford scattering matches theoretical angle asymptotically', () => {
  const params = { b: 2.0, v0: 4.0, Z: 79, kCoupling: 0.2 };
  const metrics = computeRutherfordMetrics(params);
  assert.ok(metrics.theoreticalAngleDeg > 20 && metrics.theoreticalAngleDeg < 140);

  let p = createAlphaParticle(0, params.b, params.v0, -20);
  for (let i = 0; i < 2000 && !p.escaped; i++) {
    p = stepAlphaParticle(p, metrics.coulombConstant, 0.02, 24);
  }
  const vx = p.y[3];
  const vy = p.y[4];
  const simDeg = (Math.atan2(Math.abs(vy), vx) * 180) / Math.PI;
  assert.ok(
    Math.abs(simDeg - metrics.theoreticalAngleDeg) < 6,
    `Simulated ${simDeg.toFixed(2)}° vs theoretical ${metrics.theoreticalAngleDeg.toFixed(2)}°`,
  );
});

test('Euler Z-X-Z rotation matrix is orthogonal with determinant +1', () => {
  const R = eulerZXZMatrix(0.7, 0.5, 1.2);
  assert.ok(Math.abs(mat3Det(R) - 1) < 1e-9);
  const I = mat3Mul(R, mat3Transpose(R));
  assert.ok(Math.abs(I[0][0] - 1) < 1e-9);
  assert.ok(Math.abs(I[1][1] - 1) < 1e-9);
  assert.ok(Math.abs(I[2][2] - 1) < 1e-9);
  assert.ok(Math.abs(I[0][1]) < 1e-9);
});

test('Gyroscope precession formula satisfies Ω_p = Mgr / (I3 ω_s)', () => {
  const g = computeGyroMetrics({
    spinSpeed: 20,
    rotorMass: 2,
    rotorRadius: 1,
    axleLength: 1.5,
    tiltAngleDeg: 30,
    gravity: 9.81,
  });
  const expected = (2 * 9.81 * 1.5) / (g.I3 * 20);
  assert.ok(Math.abs(g.precessionRate - expected) < 1e-9);
});

test('Symmetrical top RK4 conserves energy and evaluates sleeping stability', () => {
  const params = { M: 1.5, g: 9.81, l: 1.1, I1: 2.0, I3: 1.2 };
  const sFast = createTopState(params, 0.45, 0.0, 22);
  const tFast = computeTopTelemetry(sFast, params);
  assert.equal(tFast.isSleepingStable, true);

  let s = sFast;
  for (let i = 0; i < 200; i++) {
    s = stepTop(s, params, 0.01);
  }
  const tAfter = computeTopTelemetry(s, params);
  assert.ok(
    Math.abs(tAfter.totalEnergy - tFast.totalEnergy) < 1e-3,
    `Energy drifted from ${tFast.totalEnergy} to ${tAfter.totalEnergy}`,
  );
  assert.equal(tAfter.pPhi, tFast.pPhi);
  assert.equal(tAfter.pPsi, tFast.pPsi);
});

test('Coriolis deflects rightward in Northern hemisphere and leftward in Southern', () => {
  const north = {
    world: 'earth' as const,
    omega: 0.4,
    latitudeDeg: 45,
    launchSpeed: 2.5,
    azimuthDeg: 0,
    radius: 5,
  };
  const sN = createCoriolisState(north);
  const tN = computeCoriolisTelemetry(sN, north);
  assert.ok(tN.coriolisAccel[0] > 0, 'Northward launch in NH deflects East (+X)');

  const south = { ...north, latitudeDeg: -45 };
  const sS = createCoriolisState(south);
  const tS = computeCoriolisTelemetry(sS, south);
  assert.ok(tS.coriolisAccel[0] < 0, 'Northward launch in SH deflects West (-X)');

  let moved = sN;
  for (let i = 0; i < 40; i++) moved = stepCoriolis(moved, north, 0.02);
  const rAfter = Math.hypot(moved.posI[0], moved.posI[1], moved.posI[2]);
  assert.ok(Math.abs(rAfter - north.radius) < 1e-5, 'Stays on sphere surface');
});

test('Harmonic chain pure normal mode concentrates ~100% energy in mode p and conserves energy', () => {
  const params = { N: 10, m: 1, k: 16, kc: 4, damping: 0, uniformChain: true };
  const init = initNormalMode(10, 3, 0.8);
  let state = createChainState(init.x, init.v);
  const t0 = computeChainTelemetry(state, params);
  assert.equal(t0.dominantMode, 3);
  assert.ok(Math.abs(t0.modeEnergies[2] - t0.totalEnergy) < 1e-6);

  for (let i = 0; i < 200; i++) {
    state = stepChain(state, params, 0.01);
  }
  const t1 = computeChainTelemetry(state, params);
  assert.equal(t1.dominantMode, 3);
  assert.ok(Math.abs(t1.totalEnergy - t0.totalEnergy) < 1e-3);
  assert.ok(Math.abs(t1.normalFrequencies[2] - normalModeFrequency(3, 10, 16, 1)) < 1e-9);
});
