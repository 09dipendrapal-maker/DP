import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { LabShell } from '../components/layout/LabShell';
import {
  ModeTabs,
  PanelSection,
  SliderControl,
  TelemetryRow,
  ToggleChip,
} from '../components/controls/LabControls';
import { BlockMath } from '../components/math/MathBlock';
import { ThreeViewport, type ThreeViewportContext } from '../three/ThreeViewport';
import {
  createGlowTexture,
  createPlanetTexture,
  createStarfield,
  updateLinePoints,
} from '../three/glUtils';
import { createVectorArrow } from '../three/vectorArrow';
import {
  computeHohmannTransfer,
  computeOrbitalElements,
  sampleConicPoints,
  stepOrbital,
  type OrbitClass,
  type OrbitalElements,
  type OrbitalState,
} from '../physics/orbital';
import { useLabStore } from '../store/useLabStore';
import { fmtNum } from '../physics/integrators';

type OrbitalMode = 'classification' | 'kepler' | 'hohmann';

const MU = 100; // GM in simulation units
const MASS = 1.0;

interface SimSnapshot {
  elements: OrbitalElements;
  orbitClass: OrbitClass;
  t: number;
  keplerSweptArea: number;
  keplerDt: number;
  burnStage: 0 | 1 | 2;
  autoTransfer: boolean;
}

function buildSpacecraft(): THREE.Group {
  const g = new THREE.Group();
  const bus = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.24, 0.32),
    new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.28 }),
  );
  const dish = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.14, 14),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.35, roughness: 0.5 }),
  );
  dish.rotation.x = Math.PI / 2;
  dish.position.z = 0.22;

  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0369a1,
    emissiveIntensity: 0.35,
    metalness: 0.6,
    roughness: 0.2,
  });
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.03, 0.26), panelMat);
  wingL.position.x = -0.62;
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.03, 0.26), panelMat);
  wingR.position.x = 0.62;

  const nozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.09, 0.16, 10),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.35 }),
  );
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.z = -0.22;

  g.add(bus, dish, wingL, wingR, nozzle);
  return g;
}

export function OrbitalLab() {
  const showGrid = useLabStore((s) => s.showGrid);
  const showAxes = useLabStore((s) => s.showAxes);
  const resetCounter = useLabStore((s) => s.resetCounter);
  const stepCounter = useLabStore((s) => s.stepCounter);

  const [mode, setMode] = useState<OrbitalMode>('classification');
  const [r0, setR0] = useState(5.5);
  const [v0, setV0] = useState(4.9);
  const [r1, setR1] = useState(4.2);
  const [r2, setR2] = useState(9.2);
  const [keplerLaw, setKeplerLaw] = useState<1 | 2 | 3>(2);
  const [autoTransfer, setAutoTransfer] = useState(false);

  const [vecFlags, setVecFlags] = useState({ r: true, v: true, F: true, L: false });

  const stateRef = useRef<OrbitalState>({
    y: [5.5, 0, 0, 0, 0, 4.9],
    t: 0,
    mu: MU,
    mass: MASS,
  });
  const trailRef = useRef<[number, number, number][]>([]);
  const sweptPtsRef = useRef<[number, number, number][]>([]);
  const planet2Ref = useRef<OrbitalState>({ y: [8.8, 0, 0, 0, 0, Math.sqrt(MU / 8.8)], t: 0, mu: MU, mass: 1 });
  const planet3Ref = useRef<OrbitalState>({ y: [12.4, 0, 0, 0, 0, Math.sqrt(MU / 12.4)], t: 0, mu: MU, mass: 1 });
  const thrustTimerRef = useRef(0);
  const burnStageRef = useRef<0 | 1 | 2>(0);
  const modeRef = useRef(mode);
  const vecFlagsRef = useRef(vecFlags);
  const keplerLawRef = useRef(keplerLaw);
  const r1Ref = useRef(r1);
  const r2Ref = useRef(r2);
  const autoTransferRef = useRef(autoTransfer);
  const sectorAccumRef = useRef(0);
  const sectorAreaRef = useRef(0);

  modeRef.current = mode;
  vecFlagsRef.current = vecFlags;
  keplerLawRef.current = keplerLaw;
  r1Ref.current = r1;
  r2Ref.current = r2;
  autoTransferRef.current = autoTransfer;

  const hohmann = computeHohmannTransfer(MU, r1, r2);

  const [snap, setSnap] = useState<SimSnapshot>(() => {
    const el = computeOrbitalElements(stateRef.current);
    return {
      elements: el,
      orbitClass: el.orbitClass,
      t: 0,
      keplerSweptArea: 0,
      keplerDt: 0,
      burnStage: 0,
      autoTransfer: false,
    };
  });

  const resetOrbit = useCallback(
    (customR = r0, customV = v0, customMode = mode) => {
      if (customMode === 'hohmann') {
        const vc1 = Math.sqrt(MU / r1Ref.current);
        stateRef.current = { y: [r1Ref.current, 0, 0, 0, 0, vc1], t: 0, mu: MU, mass: MASS };
        burnStageRef.current = 0;
      } else {
        stateRef.current = { y: [customR, 0, 0, 0, 0, customV], t: 0, mu: MU, mass: MASS };
      }
      trailRef.current = [[stateRef.current.y[0], 0, stateRef.current.y[2]]];
      sweptPtsRef.current = [];
      sectorAccumRef.current = 0;
      sectorAreaRef.current = 0;
      thrustTimerRef.current = 0;
      const el = computeOrbitalElements(stateRef.current);
      setSnap({
        elements: el,
        orbitClass: el.orbitClass,
        t: 0,
        keplerSweptArea: 0,
        keplerDt: 0,
        burnStage: burnStageRef.current,
        autoTransfer: autoTransferRef.current,
      });
    },
    [r0, v0, mode],
  );

  useEffect(() => {
    resetOrbit(r0, v0, mode);
  }, [resetCounter, r0, v0, mode, r1, r2]);

  useEffect(() => {
    if (stepCounter > 0) {
      stateRef.current = stepOrbital(stateRef.current, 0.08);
      trailRef.current.push([stateRef.current.y[0], 0, stateRef.current.y[2]]);
      const el = computeOrbitalElements(stateRef.current);
      setSnap((prev) => ({ ...prev, elements: el, orbitClass: el.orbitClass, t: stateRef.current.t }));
    }
  }, [stepCounter]);

  const executeBurn1 = useCallback(() => {
    const s = stateRef.current;
    const x = s.y[0];
    const z = s.y[2];
    const r = Math.hypot(x, z);
    const vx = s.y[3];
    const vz = s.y[5];
    const v = Math.hypot(vx, vz) || 1;
    const h = computeHohmannTransfer(MU, r, r2Ref.current);
    const dv = h.vTransferPeri - v;
    s.y[3] += (vx / v) * dv;
    s.y[5] += (vz / v) * dv;
    burnStageRef.current = 1;
    thrustTimerRef.current = 0.85;
  }, []);

  const executeBurn2 = useCallback(() => {
    const s = stateRef.current;
    const x = s.y[0];
    const z = s.y[2];
    const r = Math.hypot(x, z);
    const vx = s.y[3];
    const vz = s.y[5];
    const v = Math.hypot(vx, vz) || 1;
    const vCirc = Math.sqrt(MU / Math.max(r, 0.5));
    const dv = vCirc - v;
    s.y[3] += (vx / v) * dv;
    s.y[5] += (vz / v) * dv;
    burnStageRef.current = 2;
    thrustTimerRef.current = 0.85;
  }, []);

  const setup = useCallback((ctx: ThreeViewportContext) => {
    const { scene, maxAnisotropy } = ctx;
    scene.add(createStarfield(1300, 42, 95));

    // Glowing central star + corona sprite
    const starGroup = new THREE.Group();
    const starCore = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xfde68a }),
    );
    const coronaTex = createGlowTexture('rgba(254, 240, 138, 0.95)', 'rgba(245, 158, 11, 0.42)');
    const corona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: coronaTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    corona.scale.set(6.2, 6.2, 1);
    const starLight = new THREE.PointLight(0xffd580, 14, 48, 1.4);
    starGroup.add(starCore, corona, starLight);
    scene.add(starGroup);

    // Textured orbiting planet (used in Classification & Kepler modes)
    const planetTex = createPlanetTexture(maxAnisotropy);
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 28, 28),
      new THREE.MeshStandardMaterial({
        map: planetTex,
        color: 0xffffff,
        roughness: 0.65,
        metalness: 0.08,
      }),
    );
    scene.add(planet);

    // Additional planets for Kepler's 3rd Law mode
    const p2Mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 22, 22),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, metalness: 0.1 }),
    );
    const p3Mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 22, 22),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.55, metalness: 0.1 }),
    );
    scene.add(p2Mesh, p3Mesh);

    const makeCircleRing = (radius: number, color: number, opacity = 0.35) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 128; i++) {
        const a = (i / 128) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
      }
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
      );
      return line;
    };
    const p2Ring = makeCircleRing(8.8, 0xf59e0b, 0.28);
    const p3Ring = makeCircleRing(12.4, 0x10b981, 0.24);
    scene.add(p2Ring, p3Ring);

    // Artificial spacecraft (used in Hohmann Transfer mode)
    const spacecraft = buildSpacecraft();
    scene.add(spacecraft);

    // Thrust particle burst cone
    const thrustCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.9, 12),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      }),
    );
    thrustCone.visible = false;
    scene.add(thrustCone);

    // Trajectory trail & predicted analytical conic
    const trailLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.92 }),
    );
    const conicLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({
        color: 0x94a3b8,
        dashSize: 0.35,
        gapSize: 0.22,
        transparent: true,
        opacity: 0.45,
      }),
    );
    scene.add(trailLine, conicLine);

    // Hohmann guide rings
    const hohmannGroup = new THREE.Group();
    const hRing1 = makeCircleRing(1, 0x06b6d4, 0.55);
    const hRing2 = makeCircleRing(1, 0x10b981, 0.55);
    const hTransferLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: 0xf59e0b, dashSize: 0.3, gapSize: 0.2, opacity: 0.85, transparent: true }),
    );
    hohmannGroup.add(hRing1, hRing2, hTransferLine);
    scene.add(hohmannGroup);

    // Kepler's 1st Law: second focus & perihelion/aphelion markers
    const focus2Marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
    );
    const periMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0x10b981 }),
    );
    const apoMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
    );
    scene.add(focus2Marker, periMarker, apoMarker);

    // Kepler's 2nd Law: glowing swept-area triangular fan mesh
    const sectorGeo = new THREE.BufferGeometry();
    const maxTris = 120;
    sectorGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxTris * 9), 3));
    const sectorMesh = new THREE.Mesh(
      sectorGeo,
      new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    scene.add(sectorMesh);

    // Vector arrows
    const arrowR = createVectorArrow('r', '#94a3b8', 0.042);
    const arrowV = createVectorArrow('v', '#06b6d4', 0.052);
    const arrowF = createVectorArrow('F', '#f43f5e', 0.052);
    const arrowL = createVectorArrow('L', '#10b981', 0.055);
    scene.add(arrowR.group, arrowV.group, arrowF.group, arrowL.group);

    let uiTimer = 0;

    return {
      onFrame: (dt: number) => {
        const { playing, speed } = useLabStore.getState();
        const scaledDt = dt * speed;
        const m = modeRef.current;

        if (playing) {
          const prevX = stateRef.current.y[0];
          const prevZ = stateRef.current.y[2];
          stateRef.current = stepOrbital(stateRef.current, scaledDt);
          const nx = stateRef.current.y[0];
          const nz = stateRef.current.y[2];

          const trail = trailRef.current;
          if (trail.length === 0 || Math.hypot(nx - trail[trail.length - 1][0], nz - trail[trail.length - 1][2]) > 0.14) {
            trail.push([nx, 0, nz]);
            if (trail.length > 360) trail.shift();
          }

          // Kepler 2nd Law swept triangle accumulation over fixed Δt = 0.75s window
          if (m === 'kepler' && keplerLawRef.current === 2) {
            sectorAccumRef.current += scaledDt;
            const dA = 0.5 * Math.abs(prevX * nz - prevZ * nx);
            sectorAreaRef.current += dA;
            if (sweptPtsRef.current.length === 0) sweptPtsRef.current.push([prevX, 0, prevZ]);
            sweptPtsRef.current.push([nx, 0, nz]);
            if (sectorAccumRef.current > 0.85) {
              sectorAccumRef.current = 0;
              sectorAreaRef.current = dA;
              sweptPtsRef.current = [[prevX, 0, prevZ], [nx, 0, nz]];
            }
          }

          // Kepler 3rd Law extra planets
          planet2Ref.current = stepOrbital(planet2Ref.current, scaledDt);
          planet3Ref.current = stepOrbital(planet3Ref.current, scaledDt);

          // Auto Hohmann Transfer trigger
          if (m === 'hohmann' && autoTransferRef.current) {
            const rCur = Math.hypot(nx, nz);
            if (burnStageRef.current === 0 && stateRef.current.t > 0.6) {
              executeBurn1();
            } else if (burnStageRef.current === 1 && Math.abs(rCur - r2Ref.current) < 0.22) {
              executeBurn2();
            }
          }
          if (thrustTimerRef.current > 0) thrustTimerRef.current -= dt;
        }

        const s = stateRef.current;
        const pos: [number, number, number] = [s.y[0], 0, s.y[2]];
        const vel: [number, number, number] = [s.y[3], 0, s.y[5]];
        const r = Math.max(Math.hypot(pos[0], pos[2]), 0.1);
        const fMag = (MU * MASS) / (r * r);
        const force: [number, number, number] = [(-pos[0] / r) * fMag, 0, (-pos[2] / r) * fMag];
        const elements = computeOrbitalElements(s);

        // Update hero body visibility
        const isHohmann = m === 'hohmann';
        planet.visible = !isHohmann;
        spacecraft.visible = isHohmann;
        planet.position.set(pos[0], 0, pos[2]);
        planet.rotation.y += dt * 0.8;
        spacecraft.position.set(pos[0], 0, pos[2]);
        const vLen = Math.hypot(vel[0], vel[2]) || 1;
        spacecraft.lookAt(pos[0] + vel[0] / vLen, 0, pos[2] + vel[2] / vLen);

        if (isHohmann && thrustTimerRef.current > 0) {
          thrustCone.visible = true;
          thrustCone.position.set(pos[0] - (vel[0] / vLen) * 0.68, 0, pos[2] - (vel[2] / vLen) * 0.68);
          thrustCone.lookAt(pos[0] - (vel[0] / vLen) * 2, 0, pos[2] - (vel[2] / vLen) * 2);
          thrustCone.rotateX(Math.PI / 2);
        } else {
          thrustCone.visible = false;
        }

        // Update extra planets for Kepler 3rd Law
        const showMulti = m === 'kepler' && keplerLawRef.current === 3;
        p2Mesh.visible = showMulti;
        p3Mesh.visible = showMulti;
        p2Ring.visible = showMulti;
        p3Ring.visible = showMulti;
        p2Mesh.position.set(planet2Ref.current.y[0], 0, planet2Ref.current.y[2]);
        p3Mesh.position.set(planet3Ref.current.y[0], 0, planet3Ref.current.y[2]);

        // Update Kepler 1st Law markers
        const showFoci = m === 'kepler' && keplerLawRef.current === 1 && elements.eccentricity < 0.98;
        focus2Marker.visible = showFoci;
        periMarker.visible = showFoci;
        apoMarker.visible = showFoci;
        if (showFoci) {
          const e = Math.max(elements.eccentricity, 1e-4);
          const px = elements.eccVec[0] / e;
          const pz = elements.eccVec[2] / e;
          const c = elements.semiMajorAxis * elements.eccentricity;
          focus2Marker.position.set(-2 * c * px, 0, -2 * c * pz);
          periMarker.position.set(elements.rPeri * px, 0, elements.rPeri * pz);
          apoMarker.position.set(-elements.rApo * px, 0, -elements.rApo * pz);
        }

        // Update Kepler 2nd Law swept sector mesh
        const showSector = m === 'kepler' && keplerLawRef.current === 2 && sweptPtsRef.current.length >= 2;
        sectorMesh.visible = showSector;
        if (showSector) {
          const pts = sweptPtsRef.current;
          const attr = sectorGeo.getAttribute('position') as THREE.BufferAttribute;
          const arr = attr.array as Float32Array;
          const count = Math.min(pts.length - 1, maxTris);
          for (let i = 0; i < count; i++) {
            const base = i * 9;
            arr[base] = 0;
            arr[base + 1] = 0;
            arr[base + 2] = 0;
            arr[base + 3] = pts[i][0];
            arr[base + 4] = 0.02;
            arr[base + 5] = pts[i][2];
            arr[base + 6] = pts[i + 1][0];
            arr[base + 7] = 0.02;
            arr[base + 8] = pts[i + 1][2];
          }
          attr.needsUpdate = true;
          sectorGeo.setDrawRange(0, count * 3);
        }

        // Update Hohmann transfer overlay rings
        hohmannGroup.visible = isHohmann;
        if (isHohmann) {
          hRing1.scale.set(r1Ref.current, 1, r1Ref.current);
          hRing2.scale.set(r2Ref.current, 1, r2Ref.current);
          const aT = 0.5 * (r1Ref.current + r2Ref.current);
          const cT = aT - r1Ref.current;
          const bT = Math.sqrt(r1Ref.current * r2Ref.current);
          const hPts: [number, number, number][] = [];
          for (let i = 0; i <= 64; i++) {
            const ang = (i / 64) * Math.PI;
            hPts.push([cT + aT * Math.cos(ang), 0, bT * Math.sin(ang)]);
          }
          updateLinePoints(hTransferLine, hPts);
          hTransferLine.computeLineDistances();
        }

        // Update trajectory & analytical conic
        updateLinePoints(trailLine, trailRef.current);
        const conicPts = sampleConicPoints(elements, 22, 128);
        updateLinePoints(conicLine, conicPts);
        conicLine.computeLineDistances();

        // Update glowing vectors
        const vf = vecFlagsRef.current;
        arrowR.setVisible(vf.r);
        arrowR.setVector([0, 0, 0], pos, 1, 20);
        arrowV.setVisible(vf.v);
        arrowV.setVector(pos, vel, 0.55, 5.5);
        arrowF.setVisible(vf.F);
        arrowF.setVector(pos, force, 0.6, 5.0);
        arrowL.setVisible(vf.L);
        arrowL.setVector([0, 0, 0], [0, elements.L, 0], 0.14, 6.0);

        ctx.setLabels([
          {
            id: 'r',
            text: 'r',
            color: '#cbd5e1',
            worldPos: new THREE.Vector3(pos[0] * 0.55, 0.35, pos[2] * 0.55),
            visible: arrowR.visible,
          },
          { id: 'v', text: 'v', color: '#22d3ee', worldPos: arrowV.tipWorld, visible: arrowV.visible },
          { id: 'F', text: 'F_g', color: '#fb7185', worldPos: arrowF.tipWorld, visible: arrowF.visible },
          { id: 'L', text: 'L', color: '#34d399', worldPos: arrowL.tipWorld, visible: arrowL.visible },
        ]);

        uiTimer += dt;
        if (uiTimer > 0.12) {
          uiTimer = 0;
          setSnap({
            elements,
            orbitClass: elements.orbitClass,
            t: s.t,
            keplerSweptArea: sectorAreaRef.current,
            keplerDt: sectorAccumRef.current,
            burnStage: burnStageRef.current,
            autoTransfer: autoTransferRef.current,
          });
        }
      },
    };
  }, [executeBurn1, executeBurn2]);

  const el = snap.elements;
  const vCirc = Math.sqrt(MU / r0);
  const vEsc = Math.sqrt((2 * MU) / r0);
  const orbitBadgeTone =
    snap.orbitClass === 'Circular'
      ? 'text-cyan-300'
      : snap.orbitClass === 'Elliptical'
      ? 'text-emerald-300'
      : snap.orbitClass === 'Parabolic'
      ? 'text-amber-300'
      : 'text-rose-300';

  const leftControls = (
    <>
      <PanelSection title="Simulation Mode">
        <ModeTabs<OrbitalMode>
          value={mode}
          onChange={(m) => setMode(m)}
          options={[
            { id: 'classification', label: 'Orbits' },
            { id: 'kepler', label: 'Kepler' },
            { id: 'hohmann', label: 'Hohmann' },
          ]}
        />
      </PanelSection>

      {mode !== 'hohmann' ? (
        <PanelSection title="Initial Conditions">
          <SliderControl label="Initial Radius r₀" value={r0} min={2.5} max={11} step={0.1} onChange={setR0} unit="AU" />
          <SliderControl label="Tangential Velocity v₀" value={v0} min={2.0} max={9.5} step={0.05} onChange={setV0} unit="u/s" />
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button type="button" onClick={() => setV0(Number(vCirc.toFixed(2)))} className="px-2 py-1.5 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-cyan-200 cursor-pointer">
              Circular (e=0)
            </button>
            <button type="button" onClick={() => setV0(Number((vCirc * 1.18).toFixed(2)))} className="px-2 py-1.5 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-emerald-200 cursor-pointer">
              Elliptical
            </button>
            <button type="button" onClick={() => setV0(Number(vEsc.toFixed(2)))} className="px-2 py-1.5 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-amber-200 cursor-pointer">
              Parabolic (esc)
            </button>
            <button type="button" onClick={() => setV0(Number((vEsc * 1.24).toFixed(2)))} className="px-2 py-1.5 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-rose-200 cursor-pointer">
              Hyperbolic
            </button>
          </div>
        </PanelSection>
      ) : (
        <PanelSection title="Hohmann Transfer Parameters">
          <SliderControl label="Initial Orbit r₁" value={r1} min={2.8} max={6.5} step={0.1} onChange={setR1} />
          <SliderControl label="Target Orbit r₂" value={r2} min={7.2} max={13.0} step={0.1} onChange={setR2} />
          <div className="space-y-1.5 pt-1">
            <button
              type="button"
              onClick={executeBurn1}
              className="w-full py-2 px-3 rounded text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white cursor-pointer"
            >
              Execute Burn 1 (Δv₁ = +{fmtNum(hohmann.deltaV1, 2)})
            </button>
            <button
              type="button"
              onClick={executeBurn2}
              className="w-full py-2 px-3 rounded text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
            >
              Execute Burn 2 (Δv₂ = +{fmtNum(hohmann.deltaV2, 2)})
            </button>
            <button
              type="button"
              onClick={() => setAutoTransfer((v) => !v)}
              aria-pressed={autoTransfer}
              className={`w-full py-1.5 px-3 rounded text-xs border cursor-pointer ${
                autoTransfer
                  ? 'bg-cyan-500/20 border-cyan-500/60 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              Auto-Transfer: {autoTransfer ? 'On' : 'Off'}
            </button>
          </div>
        </PanelSection>
      )}

      {mode === 'kepler' && (
        <PanelSection title="Kepler Law Overlay">
          <ModeTabs<'1' | '2' | '3'>
            value={String(keplerLaw) as '1' | '2' | '3'}
            onChange={(v) => setKeplerLaw(Number(v) as 1 | 2 | 3)}
            options={[
              { id: '1', label: '1st Law' },
              { id: '2', label: '2nd Law' },
              { id: '3', label: '3rd Law' },
            ]}
          />
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {keplerLaw === 1 && 'Displays both ellipse foci, perihelion (green), and aphelion (red).'}
            {keplerLaw === 2 && 'Glowing wedge traces equal areas over equal time intervals Δt.'}
            {keplerLaw === 3 && 'Compares three planets to confirm T²/a³ = 4π²/GM is constant.'}
          </p>
        </PanelSection>
      )}

      <PanelSection title="3D Vectors">
        <div className="flex flex-wrap gap-1.5">
          <ToggleChip label="r" active={vecFlags.r} onClick={() => setVecFlags((f) => ({ ...f, r: !f.r }))} />
          <ToggleChip label="v" active={vecFlags.v} onClick={() => setVecFlags((f) => ({ ...f, v: !f.v }))} color="cyan" />
          <ToggleChip label="F_g" active={vecFlags.F} onClick={() => setVecFlags((f) => ({ ...f, F: !f.F }))} color="rose" />
          <ToggleChip label="L" active={vecFlags.L} onClick={() => setVecFlags((f) => ({ ...f, L: !f.L }))} color="emerald" />
        </div>
      </PanelSection>
    </>
  );

  const rightTelemetry = (
    <>
      <PanelSection title="Orbit Classification">
        <div className="flex items-baseline justify-between py-1">
          <span className={`font-display text-lg font-bold ${orbitBadgeTone}`}>
            {snap.orbitClass}
          </span>
          <span className="font-mono text-xs text-slate-300 tabular-nums">
            e = {fmtNum(el.eccentricity, 4)}
          </span>
        </div>
        <div className="rounded bg-[#050811] border border-slate-800 px-2.5 py-2">
          <BlockMath
            tex={`\\varepsilon = \\frac{${fmtNum(el.v, 2)}^2}{2} - \\frac{${MU}}{${fmtNum(el.r, 2)}} = ${fmtNum(el.specificEnergy, 2)}`}
          />
        </div>
      </PanelSection>

      <PanelSection title="State Telemetry">
        <TelemetryRow label="Radius r" value={fmtNum(el.r, 3)} unit="u" />
        <TelemetryRow label="Speed v" value={fmtNum(el.v, 3)} unit="u/s" tone="cyan" />
        <TelemetryRow label="Angular Mom. |L|" value={fmtNum(el.L, 3)} unit="u²/s" tone="emerald" />
        <TelemetryRow label="Kinetic Energy T" value={fmtNum(el.kineticEnergy, 3)} />
        <TelemetryRow label="Potential Energy U" value={fmtNum(el.potentialEnergy, 3)} />
        <TelemetryRow label="Total Energy E" value={fmtNum(el.totalEnergy, 3)} tone="amber" />
        <TelemetryRow label="Period T" value={fmtNum(el.period, 2)} unit="s" />
      </PanelSection>

      <PanelSection title="Kepler Conservation">
        <TelemetryRow label="Areal Vel. dA/dt" value={fmtNum(el.arealVelocity, 3)} tone="cyan" />
        <TelemetryRow
          label="T² / a³ (live)"
          value={Number.isFinite(el.keplerRatio) ? fmtNum(el.keplerRatio, 4) : '—'}
        />
        <TelemetryRow
          label="4π² / GM (exact)"
          value={fmtNum(el.theoreticalKeplerRatio, 4)}
          tone="emerald"
        />
        <div className="rounded bg-[#050811] border border-slate-800 px-2.5 py-1.5 mt-1">
          <BlockMath tex={`\\frac{dA}{dt} = \\frac{L}{2m} = \\frac{${fmtNum(el.L, 2)}}{2} = ${fmtNum(el.arealVelocity, 2)}`} />
        </div>
      </PanelSection>

      {mode === 'hohmann' && (
        <PanelSection title="Hohmann Budget">
          <TelemetryRow label="Burn 1 (Δv₁)" value={`+${fmtNum(hohmann.deltaV1, 3)}`} unit="u/s" tone="amber" />
          <TelemetryRow label="Burn 2 (Δv₂)" value={`+${fmtNum(hohmann.deltaV2, 3)}`} unit="u/s" tone="emerald" />
          <TelemetryRow label="Transfer Time t_H" value={fmtNum(hohmann.transferTime, 2)} unit="s" />
        </PanelSection>
      )}
    </>
  );

  return (
    <LabShell
      chamberId="orbital"
      leftControls={leftControls}
      rightTelemetry={rightTelemetry}
      onReset={() => resetOrbit(r0, v0, mode)}
      headerBadge={
        <span className={`text-xs font-mono ${orbitBadgeTone}`}>
          {snap.orbitClass} · e = {fmtNum(el.eccentricity, 3)}
        </span>
      }
    >
      <ThreeViewport
        setup={setup}
        showGrid={showGrid}
        showAxes={showAxes}
        cameraPosition={[0, 14, 17]}
        cameraTarget={[0, 0, 0]}
      />
    </LabShell>
  );
}
