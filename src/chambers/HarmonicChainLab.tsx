import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { LabShell } from '../components/layout/LabShell';
import {
  ModeTabs,
  PanelSection,
  SliderControl,
  TelemetryRow,
} from '../components/controls/LabControls';
import { BlockMath } from '../components/math/MathBlock';
import { ThreeViewport, type ThreeViewportContext } from '../three/ThreeViewport';
import { createContactShadow, createHelixGeometry } from '../three/glUtils';
import {
  computeChainTelemetry,
  createChainState,
  initCoupledMode,
  initNormalMode,
  normalModeFrequency,
  stepChain,
  type ChainMode,
  type ChainParams,
  type ChainState,
} from '../physics/harmonicChain';
import { useLabStore } from '../store/useLabStore';
import { fmtNum } from '../physics/integrators';

const BENCH_WIDTH = 16; // X from -8 to +8
const MAX_MASSES = 20;

export function HarmonicChainLab() {
  const showGrid = useLabStore((s) => s.showGrid);
  const showAxes = useLabStore((s) => s.showAxes);
  const resetCounter = useLabStore((s) => s.resetCounter);
  const stepCounter = useLabStore((s) => s.stepCounter);

  const [mode, setMode] = useState<ChainMode>('chain');
  const [chainN, setChainN] = useState<5 | 10 | 20>(10);
  const [normalN, setNormalN] = useState<2 | 3>(3);
  const [activeModeP, setActiveModeP] = useState(2);
  const [mass, setMass] = useState(1.0);
  const [k, setK] = useState(14.0);
  const [kc, setKc] = useState(4.0);
  const [damping, setDamping] = useState(0.0);

  const effectiveN =
    mode === 'single' ? 1 : mode === 'coupled' ? 2 : mode === 'normal23' ? normalN : chainN;
  const uniformChain = mode !== 'coupled';

  const paramsRef = useRef<ChainParams>({
    N: effectiveN,
    m: mass,
    k,
    kc,
    damping,
    uniformChain,
  });
  paramsRef.current = { N: effectiveN, m: mass, k, kc, damping, uniformChain };

  const stateRef = useRef<ChainState>(createChainState(initNormalMode(10, 2, 0.9).x));
  const [telemetry, setTelemetry] = useState(() =>
    computeChainTelemetry(stateRef.current, paramsRef.current),
  );
  const [history, setHistory] = useState<{ t: number; x0: number; v0: number; e1: number; e2: number }[]>([]);

  const initializeMode = useCallback(
    (mMode: ChainMode, nCount: number, modeP: number) => {
      if (mMode === 'single') {
        stateRef.current = createChainState([1.35], [0]);
      } else if (mMode === 'coupled') {
        const init = initCoupledMode('beating', 1.15);
        stateRef.current = createChainState(init.x, init.v);
      } else {
        const safeP = Math.max(1, Math.min(nCount, modeP));
        const init = initNormalMode(nCount, safeP, nCount >= 10 ? 0.72 : 0.95);
        stateRef.current = createChainState(init.x, init.v);
      }
      setTelemetry(computeChainTelemetry(stateRef.current, paramsRef.current));
      setHistory([]);
    },
    [],
  );

  useEffect(() => {
    const safeP = Math.min(activeModeP, effectiveN);
    if (safeP !== activeModeP) setActiveModeP(safeP);
    initializeMode(mode, effectiveN, safeP);
  }, [resetCounter, mode, effectiveN, initializeMode]);

  useEffect(() => {
    if (stepCounter > 0) {
      stateRef.current = stepChain(stateRef.current, paramsRef.current, 0.03);
      setTelemetry(computeChainTelemetry(stateRef.current, paramsRef.current));
    }
  }, [stepCounter]);

  const selectNormalMode = (p: number) => {
    setActiveModeP(p);
    initializeMode(mode, effectiveN, p);
  };

  const pluckMass = () => {
    const s = stateRef.current;
    const idx = Math.floor(s.x.length / 3);
    s.v[idx] += 4.8;
  };

  const setup = useCallback((ctx: ThreeViewportContext) => {
    const { scene } = ctx;

    // Optical bench rail base
    const benchGroup = new THREE.Group();
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(BENCH_WIDTH + 1.4, 0.35, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.38 }),
    );
    rail.position.y = -0.18;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.28 });
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.8, 2.2), wallMat);
    leftWall.position.set(-BENCH_WIDTH / 2 - 0.21, 1.4, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.8, 2.2), wallMat);
    rightWall.position.set(BENCH_WIDTH / 2 + 0.21, 1.4, 0);
    const guideRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, BENCH_WIDTH, 12),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9, roughness: 0.22 }),
    );
    guideRod.rotation.z = Math.PI / 2;
    guideRod.position.y = 1.4;
    benchGroup.add(rail, leftWall, rightWall, guideRod);
    scene.add(benchGroup, createContactShadow(9.0, -0.34));

    // Pre-allocate mass spheres & dynamic helical springs
    const massGeo = new THREE.SphereGeometry(0.45, 22, 22);
    const helixGeo = createHelixGeometry(7, 0.2, 0.032);
    const springMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.88,
      roughness: 0.24,
    });

    const massMeshes: THREE.Mesh[] = [];
    const springMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < MAX_MASSES; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.55,
        metalness: 0.55,
        roughness: 0.25,
      });
      const mesh = new THREE.Mesh(massGeo, mat);
      mesh.position.y = 1.4;
      scene.add(mesh);
      massMeshes.push(mesh);
    }
    for (let i = 0; i < MAX_MASSES + 1; i++) {
      const sp = new THREE.Mesh(helixGeo, springMat);
      sp.position.y = 1.4;
      scene.add(sp);
      springMeshes.push(sp);
    }

    const _colNeg = new THREE.Color(0x06b6d4); // cyan
    const _colZero = new THREE.Color(0x94a3b8); // neutral steel
    const _colPos = new THREE.Color(0xf59e0b); // amber
    const _tmpCol = new THREE.Color();

    let uiTimer = 0;

    return {
      onFrame: (dt: number) => {
        const { playing, speed } = useLabStore.getState();
        const p = paramsRef.current;

        if (playing) {
          stateRef.current = stepChain(stateRef.current, p, dt * speed * 0.85);
        }

        const N = stateRef.current.x.length;
        const spacing = BENCH_WIDTH / (N + 1);
        const visualScale = N >= 15 ? 0.55 : N >= 8 ? 0.78 : 1.0;
        const radiusScale = N >= 15 ? 0.52 : N >= 8 ? 0.72 : 1.0;

        // Compute world X of each mass (longitudinal + subtle transverse wave cue for N>=5)
        const massX: number[] = [];
        for (let i = 0; i < MAX_MASSES; i++) {
          if (i < N) {
            const eqX = -BENCH_WIDTH / 2 + (i + 1) * spacing;
            const disp = stateRef.current.x[i] * visualScale;
            // Longitudinal wave displacement along bench X AND slight vertical visual amplification for N>=5 so normal modes pop visually!
            const wx = eqX + disp * (N >= 5 ? 0.35 : 0.9);
            const wy = 1.4 + (N >= 5 ? disp * 1.1 : 0);
            massX.push(wx);
            const mMesh = massMeshes[i];
            mMesh.visible = true;
            mMesh.position.set(wx, wy, 0);
            mMesh.scale.setScalar(radiusScale);

            const tCol = Math.max(-1, Math.min(1, stateRef.current.x[i] / 0.85));
            if (tCol >= 0) {
              _tmpCol.copy(_colZero).lerp(_colPos, tCol);
            } else {
              _tmpCol.copy(_colZero).lerp(_colNeg, -tCol);
            }
            const mMat = mMesh.material as THREE.MeshStandardMaterial;
            mMat.color.copy(_tmpCol);
            mMat.emissive.copy(_tmpCol);
            mMat.emissiveIntensity = 0.25 + Math.abs(tCol) * 0.78;
          } else {
            massMeshes[i].visible = false;
          }
        }

        // Stretch dynamic helical springs cleanly between adjacent endpoints
        for (let i = 0; i < MAX_MASSES + 1; i++) {
          const sp = springMeshes[i];
          if (i <= N) {
            const x0 = i === 0 ? -BENCH_WIDTH / 2 : massX[i - 1];
            const y0 = i === 0 ? 1.4 : massMeshes[i - 1].position.y;
            const x1 = i === N ? BENCH_WIDTH / 2 : massX[i];
            const y1 = i === N ? 1.4 : massMeshes[i].position.y;
            const dx = x1 - x0;
            const dy = y1 - y0;
            const len = Math.max(Math.hypot(dx, dy), 0.12);
            sp.visible = true;
            sp.position.set(x0, y0, 0);
            sp.rotation.z = Math.atan2(dy, dx);
            sp.scale.set(len, N >= 12 ? 0.55 : 0.85, N >= 12 ? 0.55 : 0.85);
          } else {
            sp.visible = false;
          }
        }

        ctx.setLabels([]);

        uiTimer += dt;
        if (uiTimer > 0.1) {
          uiTimer = 0;
          setTelemetry(computeChainTelemetry(stateRef.current, p));
          setHistory(stateRef.current.history.slice());
        }
      },
    };
  }, []);

  const activeOmegaP = normalModeFrequency(
    Math.min(activeModeP, effectiveN),
    effectiveN,
    k,
    mass,
  );
  const maxModeE = Math.max(...telemetry.modeEnergies, 0.01);

  const leftControls = (
    <>
      <PanelSection title="Simulation Mode">
        <ModeTabs<ChainMode>
          value={mode}
          onChange={setMode}
          options={[
            { id: 'single', label: 'Single' },
            { id: 'coupled', label: 'Coupled 2' },
            { id: 'normal23', label: '2/3 Modes' },
            { id: 'chain', label: 'Chain N' },
          ]}
        />
      </PanelSection>

      {mode === 'chain' && (
        <PanelSection title="Chain Size (N)">
          <div className="grid grid-cols-3 gap-1.5">
            {([5, 10, 20] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setChainN(n)}
                className={`py-1.5 rounded text-xs font-mono border cursor-pointer ${
                  chainN === n
                    ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                N = {n}
              </button>
            ))}
          </div>
        </PanelSection>
      )}

      {mode === 'normal23' && (
        <PanelSection title="System Size">
          <div className="grid grid-cols-2 gap-1.5">
            {([2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setNormalN(n)}
                className={`py-1.5 rounded text-xs font-mono border cursor-pointer ${
                  normalN === n
                    ? 'bg-cyan-500/20 border-cyan-500/60 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                {n}-Mass System
              </button>
            ))}
          </div>
        </PanelSection>
      )}

      {(mode === 'chain' || mode === 'normal23') && (
        <PanelSection title="Normal Mode Selector (p)">
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: effectiveN }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => selectNormalMode(p)}
                className={`min-w-[30px] px-1.5 py-1 rounded text-[11px] font-mono border cursor-pointer ${
                  activeModeP === p
                    ? 'bg-cyan-600 border-cyan-400 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-cyan-500/50'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </PanelSection>
      )}

      {mode === 'coupled' && (
        <PanelSection title="Coupled Presets">
          <div className="space-y-1.5">
            <button type="button" onClick={() => { const i = initCoupledMode('symmetric', 1.0); stateRef.current = createChainState(i.x, i.v); }} className="w-full py-1.5 px-2.5 rounded text-xs bg-slate-800 hover:bg-slate-700 text-cyan-200 text-left cursor-pointer">
              Symmetric (In-Phase)
            </button>
            <button type="button" onClick={() => { const i = initCoupledMode('antisymmetric', 1.0); stateRef.current = createChainState(i.x, i.v); }} className="w-full py-1.5 px-2.5 rounded text-xs bg-slate-800 hover:bg-slate-700 text-amber-200 text-left cursor-pointer">
              Antisymmetric (Out-of-Phase)
            </button>
            <button type="button" onClick={() => { const i = initCoupledMode('beating', 1.15); stateRef.current = createChainState(i.x, i.v); }} className="w-full py-1.5 px-2.5 rounded text-xs bg-slate-800 hover:bg-slate-700 text-emerald-200 text-left cursor-pointer">
              Energy Beating Transfer
            </button>
          </div>
        </PanelSection>
      )}

      <PanelSection title="Physical Parameters">
        <SliderControl label="Mass m" value={mass} min={0.4} max={3.0} step={0.1} unit="kg" onChange={setMass} />
        <SliderControl label="Spring Constant k" value={k} min={4} max={36} step={1} digits={0} unit="N/m" onChange={setK} />
        {mode === 'coupled' && (
          <SliderControl label="Coupling Spring k_c" value={kc} min={0.5} max={18} step={0.5} unit="N/m" onChange={setKc} />
        )}
        {mode === 'single' && (
          <SliderControl label="Damping γ" value={damping} min={0} max={1.5} step={0.05} onChange={setDamping} />
        )}
      </PanelSection>

      <PanelSection title="Excitation">
        <button
          type="button"
          onClick={pluckMass}
          className="w-full py-2 px-3 rounded text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white cursor-pointer"
        >
          Pluck / Impulse Mass
        </button>
      </PanelSection>
    </>
  );

  const rightTelemetry = (
    <>
      <PanelSection title="Active Mode & Energy">
        <TelemetryRow label="Dominant Mode p" value={`${telemetry.dominantMode} / ${effectiveN}`} tone="cyan" />
        <TelemetryRow label="Mode Frequency ω_p" value={fmtNum(activeOmegaP, 3)} unit="rad/s" tone="amber" />
        <TelemetryRow label="Kinetic Energy T" value={fmtNum(telemetry.kineticEnergy, 3)} unit="J" />
        <TelemetryRow label="Potential Energy V" value={fmtNum(telemetry.potentialEnergy, 3)} unit="J" />
        <TelemetryRow label="Total Energy E" value={fmtNum(telemetry.totalEnergy, 3)} unit="J" tone="emerald" />
        <div className="rounded bg-[#050811] border border-slate-800 px-2.5 py-1.5 mt-1">
          <BlockMath tex={`\\omega_{${Math.min(activeModeP, effectiveN)}} = 2\\sqrt{\\frac{${fmtNum(k, 0)}}{${fmtNum(mass, 1)}}}\\sin\\!\\left(\\frac{${Math.min(activeModeP, effectiveN)}\\pi}{${2 * (effectiveN + 1)}}\\right) = ${fmtNum(activeOmegaP, 2)}`} />
        </div>
      </PanelSection>

      <PanelSection title="Mode Energy Spectrum E_p">
        <div className="flex items-end gap-1 h-20 p-2 rounded bg-[#050811] border border-slate-800">
          {telemetry.modeEnergies.map((en, idx) => {
            const pct = Math.max(4, Math.min(100, (en / maxModeE) * 100));
            return (
              <div
                key={idx}
                className="flex-1 rounded-t transition-all duration-100"
                style={{
                  height: `${pct}%`,
                  background: idx + 1 === telemetry.dominantMode ? '#06b6d4' : '#334155',
                }}
                title={`Mode ${idx + 1}: ${fmtNum(en, 2)} J`}
              />
            );
          })}
        </div>
      </PanelSection>

      {mode === 'single' && history.length > 2 && (
        <PanelSection title="Phase Space (x vs p)">
          <svg viewBox="0 0 220 110" className="w-full h-28 rounded bg-[#050811] border border-slate-800">
            <line x1="110" y1="6" x2="110" y2="104" stroke="#334155" strokeWidth="1" />
            <line x1="6" y1="55" x2="214" y2="55" stroke="#334155" strokeWidth="1" />
            <path
              d={history
                .map((h, i) => {
                  const px = 110 + h.x0 * 52;
                  const py = 55 - h.v0 * 9;
                  return `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
                })
                .join(' ')}
              fill="none"
              stroke="#06b6d4"
              strokeWidth="1.5"
            />
          </svg>
        </PanelSection>
      )}

      {mode === 'coupled' && history.length > 2 && (
        <PanelSection title="Dual Energy Beating (E₁ vs E₂)">
          <svg viewBox="0 0 220 96" className="w-full h-24 rounded bg-[#050811] border border-slate-800">
            <path
              d={history
                .map((h, i) => `${i === 0 ? 'M' : 'L'} ${((i / history.length) * 210 + 5).toFixed(1)} ${(90 - Math.min(h.e1, 14) * 5.8).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#06b6d4"
              strokeWidth="1.6"
            />
            <path
              d={history
                .map((h, i) => `${i === 0 ? 'M' : 'L'} ${((i / history.length) * 210 + 5).toFixed(1)} ${(90 - Math.min(h.e2, 14) * 5.8).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="1.6"
            />
          </svg>
        </PanelSection>
      )}
    </>
  );

  return (
    <LabShell
      chamberId="chain"
      leftControls={leftControls}
      rightTelemetry={rightTelemetry}
      onReset={() => initializeMode(mode, effectiveN, Math.min(activeModeP, effectiveN))}
      headerBadge={
        <span className="text-xs font-mono text-amber-300">
          N = {effectiveN} · Mode p = {telemetry.dominantMode}
        </span>
      }
    >
      <ThreeViewport
        setup={setup}
        showGrid={showGrid}
        showAxes={showAxes}
        cameraPosition={[0, 6.2, 23.5]}
        cameraTarget={[0, 1.4, 0]}
      />
    </LabShell>
  );
}
