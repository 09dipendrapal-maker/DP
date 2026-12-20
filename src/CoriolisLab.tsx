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
  createEarthTexture,
  createStarfield,
  createTurntableTexture,
  setupLabLighting,
  updateLinePoints,
} from '../three/glUtils';
import { createVectorArrow } from '../three/vectorArrow';
import {
  computeCoriolisTelemetry,
  createCoriolisState,
  stepCoriolis,
  type CoriolisParams,
  type CoriolisState,
  type CoriolisWorld,
} from '../physics/coriolis';
import { useLabStore } from '../store/useLabStore';
import { fmtNum } from '../physics/integrators';

function buildWorldObject(world: CoriolisWorld, radius: number, maxAniso: number): THREE.Group {
  const g = new THREE.Group();
  if (world === 'earth') {
    const tex = createEarthTexture(maxAniso);
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 42, 32),
      new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.72, metalness: 0.08 }),
    );
    const axisRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, radius * 2.55, 10),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.25 }),
    );
    g.add(globe, axisRod);
  } else {
    const tex = createTurntableTexture(maxAniso);
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 1.02, 0.24, 56),
      [
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 }),
        new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.55, metalness: 0.15 }),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
      ],
    );
    disc.position.y = 0;
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.35, 0.38, 18),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.25 }),
    );
    hub.position.y = 0.18;
    g.add(disc, hub);
  }
  return g;
}

export function CoriolisLab() {
  const showGrid = useLabStore((s) => s.showGrid);
  const showAxes = useLabStore((s) => s.showAxes);
  const resetCounter = useLabStore((s) => s.resetCounter);

  const [world, setWorld] = useState<CoriolisWorld>('earth');
  const [splitScreen, setSplitScreen] = useState(true);
  const [omega, setOmega] = useState(0.55);
  const [latitudeDeg, setLatitudeDeg] = useState(42);
  const [launchSpeed, setLaunchSpeed] = useState(2.2);
  const [azimuthDeg, setAzimuthDeg] = useState(0);

  const radius = world === 'earth' ? 4.2 : 5.2;

  const paramsRef = useRef<CoriolisParams>({
    world,
    omega,
    latitudeDeg,
    launchSpeed,
    azimuthDeg,
    radius,
  });
  paramsRef.current = { world, omega, latitudeDeg, launchSpeed, azimuthDeg, radius };

  const stateRef = useRef<CoriolisState>(createCoriolisState(paramsRef.current));
  const [telemetry, setTelemetry] = useState(() =>
    computeCoriolisTelemetry(stateRef.current, paramsRef.current),
  );

  const resetSim = useCallback(() => {
    stateRef.current = createCoriolisState(paramsRef.current);
    setTelemetry(computeCoriolisTelemetry(stateRef.current, paramsRef.current));
  }, []);

  useEffect(() => {
    resetSim();
  }, [resetCounter, world, omega, latitudeDeg, launchSpeed, azimuthDeg, resetSim]);

  const applyPreset = (preset: 'hurricane' | 'foucault' | 'equator' | 'south') => {
    setWorld('earth');
    if (preset === 'hurricane') {
      setOmega(0.65);
      setLatitudeDeg(32);
      setLaunchSpeed(2.4);
      setAzimuthDeg(180);
    } else if (preset === 'foucault') {
      setOmega(0.5);
      setLatitudeDeg(48.8);
      setLaunchSpeed(2.0);
      setAzimuthDeg(0);
    } else if (preset === 'equator') {
      setOmega(0.6);
      setLatitudeDeg(0);
      setLaunchSpeed(2.6);
      setAzimuthDeg(0);
    } else {
      setOmega(0.6);
      setLatitudeDeg(-45);
      setLaunchSpeed(2.4);
      setAzimuthDeg(0);
    }
  };

  const setup = useCallback((ctx: ThreeViewportContext) => {
    const { scene, maxAnisotropy } = ctx;
    scene.add(createStarfield(650, 38, 82));

    // Secondary scene & camera for Co-Rotating (right) viewport
    const rotScene = new THREE.Scene();
    rotScene.background = new THREE.Color(0x060a14);
    rotScene.environment = scene.environment;
    setupLabLighting(rotScene);
    const rotStars = createStarfield(450, 38, 82);
    rotScene.add(rotStars);

    const rotCam = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    rotCam.position.set(0, 8.5, 11.5);
    rotCam.lookAt(0, 0, 0);

    ctx.setSecondaryScene?.(rotScene);
    ctx.setSecondaryCamera?.(rotCam);

    // Build Earth & Turntable in BOTH scenes
    const inertialEarth = buildWorldObject('earth', 4.2, maxAnisotropy);
    const inertialTable = buildWorldObject('turntable', 5.2, maxAnisotropy);
    scene.add(inertialEarth, inertialTable);

    const rotEarth = buildWorldObject('earth', 4.2, maxAnisotropy);
    const rotTable = buildWorldObject('turntable', 5.2, maxAnisotropy);
    rotScene.add(rotEarth, rotTable);

    // Particle spheres & glowing trajectories
    const pGeo = new THREE.SphereGeometry(0.22, 18, 18);
    const pMatIn = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
    });
    const pMatRot = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
    });

    const pIn = new THREE.Mesh(pGeo, pMatIn);
    const pRot = new THREE.Mesh(pGeo, pMatRot);
    scene.add(pIn);
    rotScene.add(pRot);

    const trailIn = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x22d3ee }),
    );
    const trailRot = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xf59e0b }),
    );
    scene.add(trailIn);
    rotScene.add(trailRot);

    // Inertial Omega vector
    const arrowOmegaIn = createVectorArrow('Ω', '#cbd5e1', 0.05);
    scene.add(arrowOmegaIn.group);

    // Co-Rotating vectors: v_rel, a_Coriolis, a_centrifugal
    const arrowVRel = createVectorArrow('v_rel', '#22d3ee', 0.05);
    const arrowAC = createVectorArrow('a_C', '#f43f5e', 0.058);
    const arrowACf = createVectorArrow('a_cf', '#10b981', 0.048);
    rotScene.add(arrowVRel.group, arrowAC.group, arrowACf.group);

    let uiTimer = 0;

    return {
      onFrame: (dt: number) => {
        const { playing, speed } = useLabStore.getState();
        const p = paramsRef.current;

        if (playing) {
          stateRef.current = stepCoriolis(stateRef.current, p, dt * speed * 0.85);
          // Loop cleanly when puck leaves turntable
          if (p.world === 'turntable') {
            const dist = Math.hypot(stateRef.current.posI[0], stateRef.current.posI[2]);
            if (dist > p.radius * 1.15) {
              stateRef.current = createCoriolisState(p);
            }
          }
        }

        const isEarth = p.world === 'earth';
        inertialEarth.visible = isEarth;
        inertialTable.visible = !isEarth;
        rotEarth.visible = isEarth;
        rotTable.visible = !isEarth;

        // Left Inertial World rotates by +planetAngle!
        inertialEarth.rotation.y = stateRef.current.planetAngle;
        inertialTable.rotation.y = stateRef.current.planetAngle;
        // Right Co-Rotating World stays stationary beneath our co-rotating camera!
        rotEarth.rotation.y = 0;
        rotTable.rotation.y = 0;

        // Gently orbit right camera to match left camera polar height
        rotCam.position.copy(ctx.camera.position);
        rotCam.lookAt(ctx.controls.target);

        const tel = computeCoriolisTelemetry(stateRef.current, p);
        pIn.position.set(...tel.posInertial);
        pRot.position.set(...tel.posRotating);
        updateLinePoints(trailIn, stateRef.current.trailInertial);
        updateLinePoints(trailRot, stateRef.current.trailRotating);

        arrowOmegaIn.setVector(
          [0, isEarth ? 4.3 : 0.6, 0],
          [0, Math.sign(p.omega || 1) * Math.max(Math.abs(p.omega) * 2.2, 0.8), 0],
          1,
          2.6,
        );

        arrowVRel.setVector(tel.posRotating, tel.velRotating, 0.9, 3.4);
        arrowAC.setVector(tel.posRotating, tel.coriolisAccel, 0.9, 3.6);
        arrowACf.setVector(tel.posRotating, tel.centrifugalAccel, 1.1, 2.8);

        ctx.setLabels([
          { id: 'om', text: 'Ω', color: '#e2e8f0', worldPos: arrowOmegaIn.tipWorld, visible: arrowOmegaIn.visible, viewport: 'left' },
          { id: 'vr', text: 'v_rel', color: '#22d3ee', worldPos: arrowVRel.tipWorld, visible: arrowVRel.visible, viewport: 'right' },
          { id: 'ac', text: 'a_C', color: '#fb7185', worldPos: arrowAC.tipWorld, visible: arrowAC.visible, viewport: 'right' },
          { id: 'cf', text: 'a_cf', color: '#34d399', worldPos: arrowACf.tipWorld, visible: arrowACf.visible, viewport: 'right' },
        ]);

        uiTimer += dt;
        if (uiTimer > 0.12) {
          uiTimer = 0;
          setTelemetry(tel);
        }
      },
    };
  }, []);

  const hemiLabel =
    telemetry.latitudeDeg > 1
      ? 'Northern (Right deflection)'
      : telemetry.latitudeDeg < -1
      ? 'Southern (Left deflection)'
      : 'Equator (Zero horiz. a_C)';

  const leftControls = (
    <>
      <PanelSection title="Reference World">
        <ModeTabs<CoriolisWorld>
          value={world}
          onChange={setWorld}
          options={[
            { id: 'earth', label: 'Earth Globe' },
            { id: 'turntable', label: 'Turntable' },
          ]}
        />
        <div className="pt-1">
          <ToggleChip
            label={splitScreen ? 'Split-Screen: On' : 'Single View'}
            active={splitScreen}
            onClick={() => setSplitScreen((v) => !v)}
            color="cyan"
          />
        </div>
      </PanelSection>

      <PanelSection title="Launch Parameters">
        <SliderControl label="Rotation Rate Ω" value={omega} min={-1.2} max={1.2} step={0.05} unit="rad/s" onChange={setOmega} />
        {world === 'earth' && (
          <SliderControl label="Launch Latitude λ" value={latitudeDeg} min={-85} max={85} step={1} digits={0} unit="°" onChange={setLatitudeDeg} />
        )}
        <SliderControl label="Launch Speed v₀" value={launchSpeed} min={0.8} max={4.5} step={0.1} unit="u/s" onChange={setLaunchSpeed} />
        <SliderControl label="Launch Azimuth" value={azimuthDeg} min={0} max={360} step={5} digits={0} unit="°" onChange={setAzimuthDeg} />
      </PanelSection>

      <PanelSection title="Presets">
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={() => applyPreset('hurricane')} className="py-1.5 px-2 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-cyan-200 cursor-pointer">
            Cyclone (NH)
          </button>
          <button type="button" onClick={() => applyPreset('south')} className="py-1.5 px-2 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-amber-200 cursor-pointer">
            Southern Hem.
          </button>
          <button type="button" onClick={() => applyPreset('foucault')} className="py-1.5 px-2 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-emerald-200 cursor-pointer">
            Foucault
          </button>
          <button type="button" onClick={() => applyPreset('equator')} className="py-1.5 px-2 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-rose-200 cursor-pointer">
            Equator
          </button>
        </div>
      </PanelSection>
    </>
  );

  const rightTelemetry = (
    <>
      <PanelSection title="Frame Comparison">
        <TelemetryRow label="Angular Velocity Ω" value={fmtNum(omega, 2)} unit="rad/s" />
        <TelemetryRow label="Current Latitude λ" value={`${fmtNum(telemetry.latitudeDeg, 1)}°`} tone="cyan" />
        <div className="text-[11px] text-slate-300 py-1">{hemiLabel}</div>
        <TelemetryRow label="Deflection Distance" value={fmtNum(telemetry.deflectionDistance, 3)} unit="u" tone="amber" />
      </PanelSection>

      <PanelSection title="Apparent Accelerations">
        <TelemetryRow label="Coriolis |a_C|" value={fmtNum(telemetry.coriolisMag, 3)} unit="u/s²" tone="rose" />
        <TelemetryRow label="Centrifugal |a_cf|" value={fmtNum(telemetry.centrifugalMag, 3)} unit="u/s²" tone="emerald" />
        <TelemetryRow label="2Ω v sin(λ)" value={fmtNum(telemetry.horizontalCoriolisFactor, 3)} />
        <div className="rounded bg-[#050811] border border-slate-800 px-2.5 py-2 mt-1">
          <BlockMath tex={`\\mathbf{a}_C = -2\\,\\boldsymbol{\\Omega}\\times\\mathbf{v}_{\\text{rel}},\\; |\\mathbf{a}_C|=${fmtNum(telemetry.coriolisMag, 2)}`} />
        </div>
      </PanelSection>
    </>
  );

  return (
    <LabShell
      chamberId="coriolis"
      leftControls={leftControls}
      rightTelemetry={rightTelemetry}
      onReset={resetSim}
      headerBadge={
        <span className="text-xs font-mono text-cyan-300">
          {splitScreen ? 'Dual Frame · Inertial | Co-Rotating' : 'Inertial View'}
        </span>
      }
    >
      <ThreeViewport
        setup={setup}
        showGrid={showGrid && world === 'turntable'}
        showAxes={showAxes}
        cameraPosition={[0, 7.2, 11.8]}
        cameraTarget={[0, 0, 0]}
        splitScreen={splitScreen}
        leftBadge="INERTIAL FRAME (Straight / Geodesic)"
        rightBadge="CO-ROTATING FRAME (Coriolis Deflection)"
      />
    </LabShell>
  );
}
