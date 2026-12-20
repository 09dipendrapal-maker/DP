import { useCallback, useEffect, useRef, useState } from 'react';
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
import { createContactShadow, createFlywheelTexture } from '../three/glUtils';
import { createVectorArrow } from '../three/vectorArrow';
import {
  computeGyroMetrics,
  eulerZXZMatrix,
  getGyroAxesWorld,
  physicsZUpToThreeYUp,
} from '../physics/gyroscope';
import { useLabStore } from '../store/useLabStore';
import { fmtNum } from '../physics/integrators';

type GyroMode = 'momentum' | 'euler' | 'precession' | 'energy';

export function GyroscopeLab() {
  const showGrid = useLabStore((s) => s.showGrid);
  const showAxes = useLabStore((s) => s.showAxes);
  const resetCounter = useLabStore((s) => s.resetCounter);

  const [mode, setMode] = useState<GyroMode>('precession');
  const [spinSpeed, setSpinSpeed] = useState(14);
  const [rotorMass, setRotorMass] = useState(2.2);
  const [rotorRadius, setRotorRadius] = useState(1.4);
  const [tiltDeg, setTiltDeg] = useState(34);
  const [phiDeg, setPhiDeg] = useState(30);
  const [thetaDeg, setThetaDeg] = useState(34);
  const [psiDeg, setPsiDeg] = useState(45);
  const [vecFlags, setVecFlags] = useState({ omega: true, L: true, tau: true, prec: true });

  const stateRef = useRef({
    phi: 0.52,
    psi: 0,
  });

  const cfgRef = useRef({
    mode,
    spinSpeed,
    rotorMass,
    rotorRadius,
    tiltDeg,
    phiDeg,
    thetaDeg,
    psiDeg,
    vecFlags,
  });
  cfgRef.current = {
    mode,
    spinSpeed,
    rotorMass,
    rotorRadius,
    tiltDeg,
    phiDeg,
    thetaDeg,
    psiDeg,
    vecFlags,
  };

  useEffect(() => {
    stateRef.current = { phi: (phiDeg * Math.PI) / 180, psi: (psiDeg * Math.PI) / 180 };
  }, [resetCounter]);

  const metrics = computeGyroMetrics({
    spinSpeed,
    rotorMass,
    rotorRadius,
    axleLength: 1.65,
    tiltAngleDeg: mode === 'euler' ? thetaDeg : tiltDeg,
    gravity: 9.81,
  });

  const [livePhi, setLivePhi] = useState(phiDeg);
  const [livePsi, setLivePsi] = useState(psiDeg);

  const setup = useCallback((ctx: ThreeViewportContext) => {
    const { scene, maxAnisotropy } = ctx;

    // Pedestal base grounded at y = 0
    const pedestal = new THREE.Group();
    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 2.0, 0.28, 36),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.34 }),
    );
    baseDisc.position.y = 0.14;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.3, 2.5, 20),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.92, roughness: 0.22 }),
    );
    stem.position.y = 1.45;
    const pivotCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 18, 18),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.88, roughness: 0.24 }),
    );
    pivotCap.position.y = 2.75;
    pedestal.add(baseDisc, stem, pivotCap);
    scene.add(pedestal, createContactShadow(2.8, 0.015));

    // Precession yaw group centered at pivot (0, 2.75, 0)
    const outerGimbalGroup = new THREE.Group();
    outerGimbalGroup.position.set(0, 2.75, 0);
    scene.add(outerGimbalGroup);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.075, 16, 64),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9, roughness: 0.25 }),
    );
    outerRing.rotation.y = Math.PI / 2;
    outerGimbalGroup.add(outerRing);

    // Inner gimbal pitch/nutation group
    const innerGimbalGroup = new THREE.Group();
    outerGimbalGroup.add(innerGimbalGroup);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.9, 0.06, 14, 56),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.72, roughness: 0.32 }),
    );
    innerGimbalGroup.add(innerRing);

    // Central spin axle aligned with local +Y (the symmetry axis)
    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 3.85, 18),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.16 }),
    );
    innerGimbalGroup.add(axle);

    // Spinning flywheel rotor assembly (solid machined disc + heavy brass rim + hub + calibration spokes)
    const rotorGroup = new THREE.Group();
    innerGimbalGroup.add(rotorGroup);
    const wheelTex = createFlywheelTexture(maxAnisotropy);
    const flywheelDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.36, 1.36, 0.24, 48),
      new THREE.MeshStandardMaterial({
        map: wheelTex,
        color: 0xffffff,
        metalness: 0.45,
        roughness: 0.38,
      }),
    );
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.14, 16, 48),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.92, roughness: 0.2 }),
    );
    rim.rotation.x = Math.PI / 2;
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.38, 24),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.94, roughness: 0.18 }),
    );
    const spokeA = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.31, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, metalness: 0.65, roughness: 0.3 }),
    );
    const spokeB = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.31, 2.55),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.65, roughness: 0.3 }),
    );
    rotorGroup.add(flywheelDisc, rim, hub, spokeA, spokeB);

    // Translucent inertia ellipsoid (visible in Rotational Energy mode)
    const inertiaEllipsoid = new THREE.Mesh(
      new THREE.SphereGeometry(1, 28, 22),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.24,
        wireframe: true,
      }),
    );
    innerGimbalGroup.add(inertiaEllipsoid);

    // Vectors anchored at pivot (0, 2.75, 0)
    const arrowW = createVectorArrow('ω', '#22d3ee', 0.055);
    const arrowL = createVectorArrow('L', '#10b981', 0.065);
    const arrowT = createVectorArrow('τ', '#f43f5e', 0.055);
    const arrowP = createVectorArrow('Ω_p', '#f59e0b', 0.05);
    const arrowNode = createVectorArrow('N', '#c084fc', 0.04);
    scene.add(arrowW.group, arrowL.group, arrowT.group, arrowP.group, arrowNode.group);

    let uiTimer = 0;

    return {
      onFrame: (dt: number) => {
        const { playing, speed } = useLabStore.getState();
        const cfg = cfgRef.current;
        const m = computeGyroMetrics({
          spinSpeed: cfg.spinSpeed,
          rotorMass: cfg.rotorMass,
          rotorRadius: cfg.rotorRadius,
          axleLength: 1.65,
          tiltAngleDeg: cfg.mode === 'euler' ? cfg.thetaDeg : cfg.tiltDeg,
          gravity: 9.81,
        });

        let phi = stateRef.current.phi;
        let psi = stateRef.current.psi;
        let theta = (cfg.tiltDeg * Math.PI) / 180;

        if (cfg.mode === 'euler') {
          phi = (cfg.phiDeg * Math.PI) / 180;
          theta = (cfg.thetaDeg * Math.PI) / 180;
          psi = (cfg.psiDeg * Math.PI) / 180;
        } else if (playing) {
          phi += m.precessionRate * dt * speed;
          psi += cfg.spinSpeed * dt * speed * 0.45;
          stateRef.current.phi = phi;
          stateRef.current.psi = psi;
        }

        // Update rotor physical radius
        const scaleR = cfg.rotorRadius / 1.38;
        rotorGroup.scale.set(scaleR, 1, scaleR);

        outerGimbalGroup.rotation.set(0, phi, 0);
        innerGimbalGroup.rotation.set(0, 0, -theta);
        rotorGroup.rotation.set(0, psi, 0);

        inertiaEllipsoid.visible = cfg.mode === 'energy';
        if (cfg.mode === 'energy') {
          inertiaEllipsoid.scale.set(
            Math.max(0.8, 2.2 / Math.sqrt(Math.max(m.I1, 0.2))),
            Math.max(0.8, 2.2 / Math.sqrt(Math.max(m.I3, 0.2))),
            Math.max(0.8, 2.2 / Math.sqrt(Math.max(m.I2, 0.2))),
          );
        }

        // Compute world vectors from Euler angles
        const pivot: [number, number, number] = [0, 2.75, 0];
        const axes = getGyroAxesWorld(phi, theta, psi);
        const e3 = axes.zBody;
        const nHat = axes.lineOfNodes;

        const omegaVec: [number, number, number] = [
          e3[0] * cfg.spinSpeed * 0.25,
          e3[1] * cfg.spinSpeed * 0.25 + m.precessionRate * 0.4,
          e3[2] * cfg.spinSpeed * 0.25,
        ];
        const LVec: [number, number, number] = [
          e3[0] * m.Lmag * 0.08,
          e3[1] * m.Lmag * 0.08,
          e3[2] * m.Lmag * 0.08,
        ];
        const tauRaw = physicsZUpToThreeYUp([
          Math.cos(phi) * m.torqueMag,
          Math.sin(phi) * m.torqueMag,
          0,
        ]);

        arrowW.setVisible(cfg.vecFlags.omega);
        arrowW.setVector(pivot, omegaVec, 1.0, 4.2);
        arrowL.setVisible(cfg.vecFlags.L);
        arrowL.setVector(pivot, LVec, 1.0, 4.8);
        arrowT.setVisible(cfg.vecFlags.tau && cfg.mode !== 'euler');
        arrowT.setVector(pivot, tauRaw, 0.09, 3.6);
        arrowP.setVisible(cfg.vecFlags.prec);
        arrowP.setVector(pivot, [0, Math.sign(m.precessionRate || 1) * 3.0, 0], 1, 3.8);
        arrowNode.setVisible(cfg.mode === 'euler');
        arrowNode.setVector(pivot, nHat, 2.8, 3.2);

        ctx.setLabels([
          { id: 'w', text: 'ω', color: '#22d3ee', worldPos: arrowW.tipWorld, visible: arrowW.visible },
          { id: 'L', text: 'L', color: '#34d399', worldPos: arrowL.tipWorld, visible: arrowL.visible },
          { id: 't', text: 'τ', color: '#fb7185', worldPos: arrowT.tipWorld, visible: arrowT.visible },
          { id: 'p', text: 'Ω_p', color: '#fbbf24', worldPos: arrowP.tipWorld, visible: arrowP.visible },
          { id: 'n', text: 'N (line of nodes)', color: '#d8b4fe', worldPos: arrowNode.tipWorld, visible: arrowNode.visible },
        ]);

        uiTimer += dt;
        if (uiTimer > 0.14) {
          uiTimer = 0;
          setLivePhi((((phi * 180) / Math.PI) % 360 + 360) % 360);
          setLivePsi((((psi * 180) / Math.PI) % 360 + 360) % 360);
        }
      },
    };
  }, []);

  const Rmat = eulerZXZMatrix(
    ((mode === 'euler' ? phiDeg : livePhi) * Math.PI) / 180,
    ((mode === 'euler' ? thetaDeg : tiltDeg) * Math.PI) / 180,
    ((mode === 'euler' ? psiDeg : livePsi) * Math.PI) / 180,
  );

  const matrixTex = `\\begin{bmatrix} ${fmtNum(Rmat[0][0], 2)} & ${fmtNum(Rmat[0][1], 2)} & ${fmtNum(Rmat[0][2], 2)} \\\\ ${fmtNum(Rmat[1][0], 2)} & ${fmtNum(Rmat[1][1], 2)} & ${fmtNum(Rmat[1][2], 2)} \\\\ ${fmtNum(Rmat[2][0], 2)} & ${fmtNum(Rmat[2][1], 2)} & ${fmtNum(Rmat[2][2], 2)} \\end{bmatrix}`;

  const leftControls = (
    <>
      <PanelSection title="Visualization Mode">
        <div className="grid grid-cols-2 gap-1 p-1 rounded bg-[#050811] border border-slate-800/90">
          {([
            { id: 'momentum', label: 'Momentum' },
            { id: 'euler', label: 'Euler ZXZ' },
            { id: 'precession', label: 'Precession' },
            { id: 'energy', label: 'Inertia' },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id)}
              className={`px-2 py-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === opt.id
                  ? 'bg-cyan-600/90 text-white'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </PanelSection>

      {mode === 'euler' ? (
        <PanelSection title="Euler Angles (Z-X-Z)">
          <SliderControl label="Precession φ" value={phiDeg} min={0} max={360} step={1} digits={0} unit="°" onChange={setPhiDeg} />
          <SliderControl label="Nutation θ" value={thetaDeg} min={0} max={90} step={1} digits={0} unit="°" onChange={setThetaDeg} />
          <SliderControl label="Spin ψ" value={psiDeg} min={0} max={360} step={1} digits={0} unit="°" onChange={setPsiDeg} />
        </PanelSection>
      ) : (
        <PanelSection title="Rotor & Gravity">
          <SliderControl label="Spin Speed ω_s" value={spinSpeed} min={3} max={32} step={0.5} unit="rad/s" onChange={setSpinSpeed} />
          <SliderControl label="Rotor Mass M" value={rotorMass} min={0.8} max={5.0} step={0.1} unit="kg" onChange={setRotorMass} />
          <SliderControl label="Rotor Radius R" value={rotorRadius} min={0.9} max={1.9} step={0.05} unit="m" onChange={setRotorRadius} />
          <SliderControl label="Tilt Angle θ" value={tiltDeg} min={8} max={78} step={1} digits={0} unit="°" onChange={setTiltDeg} />
        </PanelSection>
      )}

      <PanelSection title="3D Vectors">
        <div className="flex flex-wrap gap-1.5">
          <ToggleChip label="ω" active={vecFlags.omega} onClick={() => setVecFlags((v) => ({ ...v, omega: !v.omega }))} color="cyan" />
          <ToggleChip label="L" active={vecFlags.L} onClick={() => setVecFlags((v) => ({ ...v, L: !v.L }))} color="emerald" />
          <ToggleChip label="τ" active={vecFlags.tau} onClick={() => setVecFlags((v) => ({ ...v, tau: !v.tau }))} color="rose" />
          <ToggleChip label="Ω_p" active={vecFlags.prec} onClick={() => setVecFlags((v) => ({ ...v, prec: !v.prec }))} color="amber" />
        </div>
      </PanelSection>
    </>
  );

  const rightTelemetry = (
    <>
      <PanelSection title="Rotational Dynamics">
        <TelemetryRow label="Angular Velocity ω_s" value={fmtNum(spinSpeed, 2)} unit="rad/s" tone="cyan" />
        <TelemetryRow label="Angular Mom. |L|" value={fmtNum(metrics.Lmag, 2)} unit="kg·m²/s" tone="emerald" />
        <TelemetryRow label="Torque |τ|" value={fmtNum(metrics.torqueMag, 2)} unit="N·m" tone="rose" />
        <TelemetryRow label="Precession Rate Ω_p" value={fmtNum(metrics.precessionRate, 3)} unit="rad/s" tone="amber" />
        <TelemetryRow label="Rotational KE" value={fmtNum(metrics.rotationalKE, 1)} unit="J" />
      </PanelSection>

      <PanelSection title="Principal Moments">
        <TelemetryRow label="I₁ = I₂" value={fmtNum(metrics.I1, 3)} unit="kg·m²" />
        <TelemetryRow label="I₃ (Spin Axis)" value={fmtNum(metrics.I3, 3)} unit="kg·m²" tone="emerald" />
        <div className="rounded bg-[#050811] border border-slate-800 px-2.5 py-2 mt-1">
          <BlockMath tex={`\\Omega_p = \\frac{Mgr}{I_3\\omega_s} = ${fmtNum(metrics.precessionRate, 3)}`} />
        </div>
      </PanelSection>

      <PanelSection title="Euler Rotation Matrix R(φ,θ,ψ)">
        <TelemetryRow
          label="φ, θ, ψ"
          value={`${fmtNum(mode === 'euler' ? phiDeg : livePhi, 0)}°, ${fmtNum(mode === 'euler' ? thetaDeg : tiltDeg, 0)}°, ${fmtNum(mode === 'euler' ? psiDeg : livePsi, 0)}°`}
        />
        <div className="rounded bg-[#050811] border border-slate-800 px-2 py-2 mt-1 text-[11px]">
          <BlockMath tex={matrixTex} />
        </div>
      </PanelSection>
    </>
  );

  return (
    <LabShell
      chamberId="gyroscope"
      leftControls={leftControls}
      rightTelemetry={rightTelemetry}
      headerBadge={
        <span className="text-xs font-mono text-emerald-300">
          Ω_p = {fmtNum(metrics.precessionRate, 2)} rad/s
        </span>
      }
    >
      <ThreeViewport
        setup={setup}
        showGrid={showGrid}
        showAxes={showAxes}
        cameraPosition={[6.2, 5.2, 6.8]}
        cameraTarget={[0, 2.5, 0]}
      />
    </LabShell>
  );
}
