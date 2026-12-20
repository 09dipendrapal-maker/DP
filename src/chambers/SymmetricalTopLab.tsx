import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { LabShell } from '../components/layout/LabShell';
import {
  PanelSection,
  SliderControl,
  TelemetryRow,
  ToggleChip,
} from '../components/controls/LabControls';
import { BlockMath } from '../components/math/MathBlock';
import { ThreeViewport, type ThreeViewportContext } from '../three/ThreeViewport';
import { createContactShadow, updateLinePoints } from '../three/glUtils';
import { createVectorArrow } from '../three/vectorArrow';
import {
  applyTorqueImpulse,
  computeTopTelemetry,
  createTopState,
  effectivePotentialTop,
  stepTop,
  type TopParams,
  type TopState,
} from '../physics/symmetricalTop';
import { useLabStore } from '../store/useLabStore';
import { fmtNum } from '../physics/integrators';

function buildTopMesh(): THREE.Group {
  const g = new THREE.Group();
  // Lathe profile from pivot tip (0,0) upward along local +Y
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.06, 0.25),
    new THREE.Vector2(0.18, 0.9),
    new THREE.Vector2(1.05, 1.48),
    new THREE.Vector2(1.22, 1.72),
    new THREE.Vector2(1.12, 1.98),
    new THREE.Vector2(0.24, 2.2),
    new THREE.Vector2(0.12, 2.85),
    new THREE.Vector2(0.0, 3.0),
  ];
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 40),
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.86,
      roughness: 0.24,
    }),
  );
  const crown = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.06, 12, 42),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.72, roughness: 0.28 }),
  );
  crown.rotation.x = Math.PI / 2;
  crown.position.y = 1.72;

  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.015, 0.5, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.15 }),
  );
  pin.position.y = 0.25;

  const cmSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 18, 18),
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );
  cmSphere.position.y = 1.72;

  // Calibration stripe to reveal spin psi
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.28, 1.24),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.35 }),
  );
  stripe.position.set(0, 1.72, 0.55);

  g.add(body, crown, pin, cmSphere, stripe);
  return g;
}

export function SymmetricalTopLab() {
  const showGrid = useLabStore((s) => s.showGrid);
  const showAxes = useLabStore((s) => s.showAxes);
  const resetCounter = useLabStore((s) => s.resetCounter);
  const stepCounter = useLabStore((s) => s.stepCounter);

  const [omega3, setOmega3] = useState(14);
  const [theta0Deg, setTheta0Deg] = useState(32);
  const [phiDot0, setPhiDot0] = useState(0); // 0 = cusped nutation!
  const [gravity, setGravity] = useState(9.81);
  const [I1, setI1] = useState(2.2);
  const [I3, setI3] = useState(1.25);
  const [showLocus, setShowLocus] = useState(true);

  const paramsRef = useRef<TopParams>({ M: 1.5, g: gravity, l: 1.35, I1, I3 });
  paramsRef.current = { M: 1.5, g: gravity, l: 1.35, I1, I3 };

  const stateRef = useRef<TopState>(
    createTopState(paramsRef.current, (theta0Deg * Math.PI) / 180, phiDot0, omega3),
  );
  const locusRef = useRef<[number, number, number][]>([]);
  const showLocusRef = useRef(showLocus);
  showLocusRef.current = showLocus;

  const [telemetry, setTelemetry] = useState(() =>
    computeTopTelemetry(stateRef.current, paramsRef.current),
  );

  const resetTop = useCallback(() => {
    stateRef.current = createTopState(
      paramsRef.current,
      (theta0Deg * Math.PI) / 180,
      phiDot0,
      omega3,
    );
    locusRef.current = [];
    setTelemetry(computeTopTelemetry(stateRef.current, paramsRef.current));
  }, [theta0Deg, phiDot0, omega3]);

  useEffect(() => {
    resetTop();
  }, [resetCounter, omega3, theta0Deg, phiDot0, gravity, I1, I3, resetTop]);

  useEffect(() => {
    if (stepCounter > 0) {
      stateRef.current = stepTop(stateRef.current, paramsRef.current, 0.04);
      setTelemetry(computeTopTelemetry(stateRef.current, paramsRef.current));
    }
  }, [stepCounter]);

  const handleImpulse = useCallback(() => {
    stateRef.current = applyTorqueImpulse(stateRef.current, 1.8, 0.9);
  }, []);

  const applyPreset = (preset: 'cusped' | 'looping' | 'smooth' | 'sleeping') => {
    if (preset === 'cusped') {
      setOmega3(13);
      setTheta0Deg(34);
      setPhiDot0(0);
      setGravity(9.81);
    } else if (preset === 'looping') {
      setOmega3(13);
      setTheta0Deg(34);
      setPhiDot0(-1.1);
      setGravity(9.81);
    } else if (preset === 'smooth') {
      setOmega3(16);
      setTheta0Deg(30);
      setPhiDot0(1.0);
      setGravity(9.81);
    } else {
      setOmega3(28);
      setTheta0Deg(5);
      setPhiDot0(0);
      setGravity(9.81);
    }
  };

  const setup = useCallback((ctx: ThreeViewportContext) => {
    const { scene } = ctx;

    // Laboratory pedestal plane
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.4, 0.2, 48),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.72, roughness: 0.42 }),
    );
    plate.position.y = -0.1;
    scene.add(plate, createContactShadow(2.2, 0.015));

    const pivotMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
    );
    scene.add(pivotMarker);

    // Subtle unit-locus reference dome sphere of radius R = 3.0
    const locusRadius = 3.0;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(locusRadius, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshBasicMaterial({
        color: 0x334155,
        wireframe: true,
        transparent: true,
        opacity: 0.14,
      }),
    );
    scene.add(dome);

    const topMesh = buildTopMesh();
    scene.add(topMesh);

    const locusLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.95 }),
    );
    scene.add(locusLine);

    const arrowL = createVectorArrow('L', '#10b981', 0.055);
    const arrowW = createVectorArrow('ω', '#22d3ee', 0.048);
    const arrowT = createVectorArrow('τ', '#f43f5e', 0.048);
    const arrowG = createVectorArrow('mg', '#f59e0b', 0.042);
    scene.add(arrowL.group, arrowW.group, arrowT.group, arrowG.group);

    const _qPhi = new THREE.Quaternion();
    const _qTheta = new THREE.Quaternion();
    const _qPsi = new THREE.Quaternion();
    const _yAxis = new THREE.Vector3(0, 1, 0);
    const _xAxis = new THREE.Vector3(1, 0, 0);

    let uiTimer = 0;

    return {
      onFrame: (dt: number) => {
        const { playing, speed } = useLabStore.getState();
        const p = paramsRef.current;

        if (playing) {
          stateRef.current = stepTop(stateRef.current, p, dt * speed * 0.72);
        }

        const tel = computeTopTelemetry(stateRef.current, p);

        // Scale oblate/prolate silhouette dynamically from I3 / I1 ratio
        const ratio = Math.max(0.55, Math.min(1.65, p.I3 / Math.max(p.I1, 0.4)));
        topMesh.scale.set(Math.sqrt(ratio) * 1.1, 1 / Math.pow(ratio, 0.2), Math.sqrt(ratio) * 1.1);

        // Map Z-X-Z Euler angles cleanly onto Y-up Three.js top mesh (local +Y = symmetry axis)
        _qPhi.setFromAxisAngle(_yAxis, tel.phi);
        _qTheta.setFromAxisAngle(_xAxis, tel.theta);
        _qPsi.setFromAxisAngle(_yAxis, tel.psi);
        topMesh.quaternion.copy(_qPhi).multiply(_qTheta).multiply(_qPsi);

        // Record locus trail of symmetry axis tip on sphere R = 3.0
        const tip: [number, number, number] = [
          tel.axisWorld[0] * locusRadius,
          tel.axisWorld[1] * locusRadius,
          tel.axisWorld[2] * locusRadius,
        ];
        if (playing) {
          const arr = locusRef.current;
          if (
            arr.length === 0 ||
            Math.hypot(
              tip[0] - arr[arr.length - 1][0],
              tip[1] - arr[arr.length - 1][1],
              tip[2] - arr[arr.length - 1][2],
            ) > 0.03
          ) {
            arr.push(tip);
            if (arr.length > 420) arr.shift();
          }
        }
        locusLine.visible = showLocusRef.current;
        dome.visible = showLocusRef.current;
        if (showLocusRef.current) {
          updateLinePoints(locusLine, locusRef.current);
        }

        arrowL.setVector([0, 0, 0], tel.LWorld, 0.22, 4.4);
        arrowW.setVector([0, 0, 0], tel.omegaWorld, 0.24, 3.8);
        arrowT.setVector([0, 0, 0], tel.torqueWorld, 0.22, 2.8);
        arrowG.setVector(tel.cmWorld, tel.gravityWorld, 0.14, 2.2);

        ctx.setLabels([
          { id: 'L', text: 'L', color: '#34d399', worldPos: arrowL.tipWorld, visible: arrowL.visible },
          { id: 'w', text: 'ω', color: '#22d3ee', worldPos: arrowW.tipWorld, visible: arrowW.visible },
          { id: 'tau', text: 'τ', color: '#fb7185', worldPos: arrowT.tipWorld, visible: arrowT.visible },
          { id: 'mg', text: 'mg', color: '#fbbf24', worldPos: arrowG.tipWorld, visible: arrowG.visible },
        ]);

        uiTimer += dt;
        if (uiTimer > 0.1) {
          uiTimer = 0;
          setTelemetry(tel);
        }
      },
    };
  }, []);

  // Build SVG curve for Effective Potential U_eff(θ)
  const uEffPlot = useMemo(() => {
    const p = paramsRef.current;
    const samples: { th: number; u: number }[] = [];
    for (let i = 0; i <= 50; i++) {
      const th = 0.08 + (i / 50) * (Math.PI * 0.56 - 0.08);
      samples.push({
        th,
        u: effectivePotentialTop(th, p, telemetry.pPhi, telemetry.pPsi),
      });
    }
    const vals = samples.map((s) => s.u).filter(Number.isFinite);
    const minU = Math.min(...vals);
    const maxU = Math.min(Math.max(...vals), minU + 45);
    const W = 240;
    const H = 96;
    const toX = (th: number) => ((th - 0.08) / (Math.PI * 0.56 - 0.08)) * (W - 16) + 8;
    const toY = (u: number) => H - 10 - ((Math.min(u, maxU) - minU) / Math.max(maxU - minU, 1)) * (H - 20);
    const pathD = samples
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(s.th).toFixed(1)} ${toY(s.u).toFixed(1)}`)
      .join(' ');
    const ePrime = telemetry.totalEnergy - (telemetry.pPsi ** 2) / (2 * p.I3);
    const eY = toY(ePrime);
    const curX = toX(telemetry.theta);
    const curY = toY(telemetry.uEff);
    return { W, H, pathD, eY, curX, curY };
  }, [telemetry, I1, I3, gravity]);

  const leftControls = (
    <>
      <PanelSection title="Nutation Presets">
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={() => applyPreset('cusped')} className="py-1.5 px-2 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-cyan-200 cursor-pointer">
            Cusped
          </button>
          <button type="button" onClick={() => applyPreset('looping')} className="py-1.5 px-2 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-amber-200 cursor-pointer">
            Looping
          </button>
          <button type="button" onClick={() => applyPreset('smooth')} className="py-1.5 px-2 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-emerald-200 cursor-pointer">
            Smooth
          </button>
          <button type="button" onClick={() => applyPreset('sleeping')} className="py-1.5 px-2 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-rose-200 cursor-pointer">
            Sleeping Top
          </button>
        </div>
      </PanelSection>

      <PanelSection title="Initial Conditions">
        <SliderControl label="Spin Speed ω₃" value={omega3} min={3} max={32} step={0.5} unit="rad/s" onChange={setOmega3} />
        <SliderControl label="Inclination θ₀" value={theta0Deg} min={4} max={68} step={1} digits={0} unit="°" onChange={setTheta0Deg} />
        <SliderControl label="Initial Precession φ̇₀" value={phiDot0} min={-2.5} max={2.5} step={0.1} unit="rad/s" onChange={setPhiDot0} />
      </PanelSection>

      <PanelSection title="Mass & Gravity">
        <SliderControl label="Gravity g" value={gravity} min={0} max={24.8} step={0.2} unit="m/s²" onChange={setGravity} />
        <SliderControl label="I₁ = I₂ (Transverse)" value={I1} min={0.8} max={4.5} step={0.1} onChange={setI1} />
        <SliderControl label="I₃ (Symmetry Axis)" value={I3} min={0.5} max={3.5} step={0.05} onChange={setI3} />
      </PanelSection>

      <PanelSection title="Perturbation & Trail">
        <button
          type="button"
          onClick={handleImpulse}
          className="w-full py-2 px-3 rounded text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
        >
          Apply External Torque Impulse
        </button>
        <div className="flex pt-1">
          <ToggleChip label="Unit Sphere Locus" active={showLocus} onClick={() => setShowLocus((v) => !v)} color="cyan" />
        </div>
      </PanelSection>
    </>
  );

  const rightTelemetry = (
    <>
      <PanelSection title="Euler Angle Rates">
        <TelemetryRow label="Inclination θ(t)" value={`${fmtNum((telemetry.theta * 180) / Math.PI, 1)}°`} tone="cyan" />
        <TelemetryRow label="Precession φ̇(t)" value={fmtNum(telemetry.phiDot, 3)} unit="rad/s" tone="amber" />
        <TelemetryRow label="Spin ψ̇(t)" value={fmtNum(telemetry.psiDot, 2)} unit="rad/s" tone="emerald" />
        <TelemetryRow label="Total Energy E" value={fmtNum(telemetry.totalEnergy, 2)} unit="J" />
      </PanelSection>

      <PanelSection title="Conserved Canonical Momenta">
        <TelemetryRow label="p_φ (vertical)" value={fmtNum(telemetry.pPhi, 3)} tone="amber" />
        <TelemetryRow label="p_ψ = I₃ ω₃" value={fmtNum(telemetry.pPsi, 3)} tone="emerald" />
        <TelemetryRow
          label="Sleeping Stability"
          value={telemetry.isSleepingStable ? 'Stable' : 'Unstable'}
          tone={telemetry.isSleepingStable ? 'emerald' : 'rose'}
        />
        <div className="rounded bg-[#050811] border border-slate-800 px-2.5 py-1.5 mt-1">
          <BlockMath tex={`I_3^2\\omega_3^2 = ${fmtNum(telemetry.spinTerm, 1)} \\; ${telemetry.isSleepingStable ? '>' : '<'} \\; ${fmtNum(telemetry.sleepingThreshold, 1)} = 4MglI_1`} />
        </div>
      </PanelSection>

      <PanelSection title="Effective Potential U_eff(θ)">
        <svg viewBox={`0 0 ${uEffPlot.W} ${uEffPlot.H}`} className="w-full h-24 rounded bg-[#050811] border border-slate-800">
          <line x1="8" y1={uEffPlot.eY} x2={uEffPlot.W - 8} y2={uEffPlot.eY} stroke="#f59e0b" strokeDasharray="3 3" strokeWidth="1" />
          <path d={uEffPlot.pathD} fill="none" stroke="#06b6d4" strokeWidth="1.8" />
          <circle cx={uEffPlot.curX} cy={uEffPlot.curY} r="4" fill="#10b981" />
        </svg>
        <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
          <span>θ₁ = {fmtNum((telemetry.turningThetaMin * 180) / Math.PI, 1)}°</span>
          <span>θ₂ = {fmtNum((telemetry.turningThetaMax * 180) / Math.PI, 1)}°</span>
        </div>
      </PanelSection>
    </>
  );

  return (
    <LabShell
      chamberId="top"
      leftControls={leftControls}
      rightTelemetry={rightTelemetry}
      onReset={resetTop}
      headerBadge={
        <span className={`text-xs font-mono ${telemetry.isSleepingStable ? 'text-emerald-300' : 'text-rose-300'}`}>
          {telemetry.isSleepingStable ? 'Sleeping Stable' : 'Tumbling Regime'}
        </span>
      }
    >
      <ThreeViewport
        setup={setup}
        showGrid={showGrid}
        showAxes={showAxes}
        cameraPosition={[5.5, 4.6, 5.8]}
        cameraTarget={[0, 1.8, 0]}
      />
    </LabShell>
  );
}
