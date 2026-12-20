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
import { createGlowTexture, createStarfield, updateLinePoints } from '../three/glUtils';
import { createVectorArrow } from '../three/vectorArrow';
import {
  computeCoulombForce,
  computeRutherfordMetrics,
  createAlphaParticle,
  stepAlphaParticle,
  type AlphaParticleState,
} from '../physics/rutherford';
import { useLabStore } from '../store/useLabStore';
import { fmtNum } from '../physics/integrators';

const K_COUPLING = 0.22;

function buildNucleus(): THREE.Group {
  const g = new THREE.Group();
  const protonMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.4,
  });
  const neutronMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.55,
    metalness: 0.35,
  });
  const offsets: [number, number, number, boolean][] = [
    [0.24, 0.16, 0.12, true],
    [-0.22, -0.14, 0.15, true],
    [0.12, -0.22, -0.18, true],
    [-0.18, 0.2, -0.16, true],
    [0, 0.26, 0.14, false],
    [0.22, -0.12, 0.2, false],
    [-0.24, -0.1, -0.14, false],
    [0.05, 0.02, -0.26, false],
  ];
  const sGeo = new THREE.SphereGeometry(0.28, 18, 18);
  for (const [x, y, z, isProton] of offsets) {
    const m = new THREE.Mesh(sGeo, isProton ? protonMat : neutronMat);
    m.position.set(x, y, z);
    g.add(m);
  }
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture('rgba(251, 113, 133, 0.85)', 'rgba(244, 63, 94, 0.28)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.scale.set(3.4, 3.4, 1);
  g.add(glow);

  // Subtle radial electric field equipotential rings
  for (const rad of [2.0, 3.8, 5.8]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rad, 0.015, 8, 72),
      new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.18 }),
    );
    g.add(ring);
  }
  return g;
}

export function RutherfordLab() {
  const showGrid = useLabStore((s) => s.showGrid);
  const showAxes = useLabStore((s) => s.showAxes);
  const resetCounter = useLabStore((s) => s.resetCounter);
  const stepCounter = useLabStore((s) => s.stepCounter);

  const [shotMode, setShotMode] = useState<'single' | 'beam'>('single');
  const [b, setB] = useState(2.2);
  const [v0, setV0] = useState(4.2);
  const [Z, setZ] = useState(79);
  const [showOverlays, setShowOverlays] = useState(true);

  const paramsRef = useRef({ b, v0, Z, kCoupling: K_COUPLING });
  const shotModeRef = useRef(shotMode);
  const showOverlaysRef = useRef(showOverlays);
  paramsRef.current = { b, v0, Z, kCoupling: K_COUPLING };
  shotModeRef.current = shotMode;
  showOverlaysRef.current = showOverlays;

  const particlesRef = useRef<AlphaParticleState[]>([]);
  const metrics = computeRutherfordMetrics({ b, v0, Z, kCoupling: K_COUPLING });

  const [snap, setSnap] = useState({
    r: 14,
    v: v0,
    forceMag: 0,
    rMin: 14,
    simAngleDeg: 0,
    activeCount: 1,
  });

  const fireSimulation = useCallback(() => {
    const p = paramsRef.current;
    if (shotModeRef.current === 'single') {
      particlesRef.current = [createAlphaParticle(0, p.b, p.v0, -14, 0)];
    } else {
      const bs = [-5.2, -3.6, -2.4, -1.5, -0.85, -0.35, 0.35, 0.85, 1.5, 2.4, 3.6, 5.2];
      particlesRef.current = bs.map((bi, idx) => createAlphaParticle(idx, bi, p.v0, -14, 0));
    }
  }, []);

  useEffect(() => {
    fireSimulation();
  }, [resetCounter, b, v0, Z, shotMode, fireSimulation]);

  useEffect(() => {
    if (stepCounter > 0) {
      const K = K_COUPLING * paramsRef.current.Z;
      particlesRef.current = particlesRef.current.map((pt) => stepAlphaParticle(pt, K, 0.08, 17));
    }
  }, [stepCounter]);

  const applyPreset = (preset: 'small' | 'large' | 'back') => {
    setShotMode('single');
    if (preset === 'small') {
      setB(4.6);
      setV0(5.2);
      setZ(79);
    } else if (preset === 'large') {
      setB(1.4);
      setV0(3.8);
      setZ(79);
    } else {
      setB(0.18);
      setV0(3.6);
      setZ(79);
    }
  };

  const setup = useCallback((ctx: ThreeViewportContext) => {
    const { scene } = ctx;
    scene.add(createStarfield(600, 38, 82));

    const nucleus = buildNucleus();
    scene.add(nucleus);

    const maxParticles = 12;
    const alphaMeshes: THREE.Mesh[] = [];
    const trailLines: THREE.Line[] = [];
    const alphaGeo = new THREE.SphereGeometry(0.19, 16, 16);
    const alphaMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });

    for (let i = 0; i < maxParticles; i++) {
      const m = new THREE.Mesh(alphaGeo, alphaMat);
      m.visible = false;
      scene.add(m);
      alphaMeshes.push(m);

      const ln = new THREE.Line(
        new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({
          color: i === 0 ? 0x22d3ee : 0x38bdf8,
          transparent: true,
          opacity: i === 0 ? 0.95 : 0.72,
        }),
      );
      ln.visible = false;
      scene.add(ln);
      trailLines.push(ln);
    }

    // Repulsive Coulomb force arrow on primary alpha particle
    const forceArrow = createVectorArrow('F_c', '#f43f5e', 0.055);
    scene.add(forceArrow.group);

    // Impact parameter line b, incident axis, and r_min marker
    const axisLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-15, 0, 0),
        new THREE.Vector3(15, 0, 0),
      ]),
      new THREE.LineDashedMaterial({ color: 0x64748b, dashSize: 0.4, gapSize: 0.3 }),
    );
    axisLine.computeLineDistances();

    const bLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xf59e0b }),
    );
    const asymptoteLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: 0x10b981, dashSize: 0.35, gapSize: 0.25 }),
    );
    const rMinSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
    );
    scene.add(axisLine, bLine, asymptoteLine, rMinSphere);

    let uiTimer = 0;

    return {
      onFrame: (dt: number) => {
        const { playing, speed } = useLabStore.getState();
        const scaledDt = dt * speed;
        const p = paramsRef.current;
        const K = K_COUPLING * p.Z;
        nucleus.rotation.y += dt * 0.45;

        if (playing) {
          let allDone = true;
          particlesRef.current = particlesRef.current.map((pt) => {
            const next = stepAlphaParticle(pt, K, scaledDt, 17);
            if (!next.escaped) allDone = false;
            return next;
          });
          // Loop cleanly once particles leave the chamber
          if (allDone && particlesRef.current.length > 0) {
            fireSimulation();
          }
        }

        const list = particlesRef.current;
        for (let i = 0; i < maxParticles; i++) {
          if (i < list.length) {
            const pt = list[i];
            alphaMeshes[i].visible = true;
            alphaMeshes[i].position.set(pt.y[0], pt.y[1], pt.y[2]);
            trailLines[i].visible = true;
            updateLinePoints(trailLines[i], pt.trail);
          } else {
            alphaMeshes[i].visible = false;
            trailLines[i].visible = false;
          }
        }

        const hero = list[0];
        let forceMag = 0;
        let rHero = 14;
        let vHero = p.v0;
        if (hero) {
          const pos: [number, number, number] = [hero.y[0], hero.y[1], hero.y[2]];
          rHero = Math.hypot(pos[0], pos[1], pos[2]);
          vHero = Math.hypot(hero.y[3], hero.y[4], hero.y[5]);
          const fVec = computeCoulombForce(pos, K);
          forceMag = Math.hypot(fVec[0], fVec[1], fVec[2]);
          forceArrow.setVisible(shotModeRef.current === 'single');
          forceArrow.setVector(pos, fVec, 0.25, 4.8);
        } else {
          forceArrow.setVisible(false);
        }

        const showOv = showOverlaysRef.current && shotModeRef.current === 'single';
        axisLine.visible = showOv;
        bLine.visible = showOv;
        asymptoteLine.visible = showOv;
        rMinSphere.visible = showOv;
        if (showOv) {
          updateLinePoints(bLine, [
            [-14, 0, 0],
            [-14, p.b, 0],
          ]);
          const m = computeRutherfordMetrics(p);
          const ang = m.theoreticalAngleRad * (p.b >= 0 ? 1 : -1);
          updateLinePoints(asymptoteLine, [
            [0, 0, 0],
            [Math.cos(ang) * 14, Math.sin(ang) * 14, 0],
          ]);
          asymptoteLine.computeLineDistances();
          const half = ang / 2;
          rMinSphere.position.set(-Math.cos(half) * m.rMinTheoretical, Math.sin(half) * m.rMinTheoretical, 0);
        }

        ctx.setLabels([
          { id: 'fc', text: 'F_c', color: '#fb7185', worldPos: forceArrow.tipWorld, visible: forceArrow.visible },
          { id: 'b', text: `b = ${p.b.toFixed(2)}`, color: '#fbbf24', worldPos: new THREE.Vector3(-13.8, p.b * 0.5, 0.3), visible: showOv && Math.abs(p.b) > 0.3 },
          { id: 'nuc', text: `Z = ${p.Z}`, color: '#fda4af', worldPos: new THREE.Vector3(0, 1.45, 0), visible: true },
        ]);

        uiTimer += dt;
        if (uiTimer > 0.12 && hero) {
          uiTimer = 0;
          const velAngleDeg =
            (Math.atan2(Math.abs(hero.y[4]), hero.y[3]) * 180) / Math.PI;
          setSnap({
            r: rHero,
            v: vHero,
            forceMag,
            rMin: hero.rMin,
            simAngleDeg: velAngleDeg,
            activeCount: list.length,
          });
        }
      },
    };
  }, [fireSimulation]);

  const leftControls = (
    <>
      <PanelSection title="Beam Configuration">
        <ModeTabs<'single' | 'beam'>
          value={shotMode}
          onChange={setShotMode}
          options={[
            { id: 'single', label: 'Single Shot' },
            { id: 'beam', label: 'Beam Mode (12)' },
          ]}
        />
      </PanelSection>

      <PanelSection title="Collision Parameters">
        <SliderControl label="Impact Parameter b" value={b} min={0.05} max={5.5} step={0.05} onChange={setB} unit="fm" />
        <SliderControl label="Initial Velocity v₀" value={v0} min={2.4} max={7.5} step={0.1} onChange={setV0} unit="u/s" />
        <SliderControl label="Nuclear Charge Z" value={Z} min={10} max={118} step={1} digits={0} onChange={setZ} />
      </PanelSection>

      <PanelSection title="Quick Presets">
        <div className="space-y-1.5">
          <button type="button" onClick={() => applyPreset('small')} className="w-full py-1.5 px-3 rounded text-xs bg-slate-800 hover:bg-slate-700 text-cyan-200 text-left cursor-pointer">
            1. Small-Angle Scattering
          </button>
          <button type="button" onClick={() => applyPreset('large')} className="w-full py-1.5 px-3 rounded text-xs bg-slate-800 hover:bg-slate-700 text-amber-200 text-left cursor-pointer">
            2. Large-Angle Scattering (&gt;90°)
          </button>
          <button type="button" onClick={() => applyPreset('back')} className="w-full py-1.5 px-3 rounded text-xs bg-slate-800 hover:bg-slate-700 text-rose-200 text-left cursor-pointer">
            3. Near-Head-On Backscatter
          </button>
        </div>
      </PanelSection>

      <PanelSection title="Geometric Overlays">
        <div className="flex flex-wrap gap-1.5">
          <ToggleChip label="Asymptote & b" active={showOverlays} onClick={() => setShowOverlays((v) => !v)} color="amber" />
          <ToggleChip label="Refire" active={false} onClick={fireSimulation} color="cyan" />
        </div>
      </PanelSection>
    </>
  );

  const rightTelemetry = (
    <>
      <PanelSection title="Scattering Geometry">
        <TelemetryRow label="Distance r(t)" value={fmtNum(snap.r, 3)} unit="fm" />
        <TelemetryRow label="Speed v(t)" value={fmtNum(snap.v, 3)} unit="u/s" tone="cyan" />
        <TelemetryRow label="Coulomb Force |F_c|" value={fmtNum(snap.forceMag, 3)} tone="rose" />
        <TelemetryRow label="Impact Parameter b" value={fmtNum(b, 3)} unit="fm" tone="amber" />
        <TelemetryRow label="Closest Approach r_min" value={fmtNum(metrics.rMinTheoretical, 3)} unit="fm" />
      </PanelSection>

      <PanelSection title="Scattering Angle & Cross-Section">
        <TelemetryRow label="Theoretical θ" value={`${fmtNum(metrics.theoreticalAngleDeg, 1)}°`} tone="emerald" />
        <TelemetryRow label="Simulated θ" value={`${fmtNum(snap.simAngleDeg, 1)}°`} tone="cyan" />
        <TelemetryRow
          label="Cross-Section dσ/dΩ"
          value={Number.isFinite(metrics.differentialCrossSection) ? fmtNum(metrics.differentialCrossSection, 2) : '∞'}
          tone="amber"
        />
        <div className="rounded bg-[#050811] border border-slate-800 px-2.5 py-2 mt-1">
          <BlockMath tex={`b = \\frac{${fmtNum(metrics.distanceOfClosestApproachHeadOn, 2)}}{2}\\cot\\!\\left(\\frac{${fmtNum(metrics.theoreticalAngleDeg, 1)}^\\circ}{2}\\right) = ${fmtNum(b, 2)}`} />
        </div>
      </PanelSection>

      <PanelSection title="Rutherford Formula">
        <div className="rounded bg-[#050811] border border-slate-800 px-2.5 py-2">
          <BlockMath tex={'\\frac{d\\sigma}{d\\Omega} = \\left(\\frac{k Z_1 Z_2 e^2}{4E}\\right)^2 \\csc^4\\!\\left(\\frac{\\theta}{2}\\right)'} />
        </div>
      </PanelSection>
    </>
  );

  return (
    <LabShell
      chamberId="rutherford"
      leftControls={leftControls}
      rightTelemetry={rightTelemetry}
      onReset={fireSimulation}
      headerBadge={
        <span className="text-xs font-mono text-amber-300">
          θ = {fmtNum(metrics.theoreticalAngleDeg, 1)}° · Z = {Z}
        </span>
      }
    >
      <ThreeViewport
        setup={setup}
        showGrid={showGrid}
        showAxes={showAxes}
        cameraPosition={[0, 4, 24]}
        cameraTarget={[0, 0, 0]}
      />
    </LabShell>
  );
}
