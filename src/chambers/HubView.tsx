import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ArrowRight } from 'lucide-react';
import { CHAMBERS, type ChamberId } from '../data/chambers';
import { useLabStore } from '../store/useLabStore';
import { BlockMath } from '../components/math/MathBlock';
import { afterDraw, createLabRenderer, createStarfield, disposeObject3D, isSoftwareGl } from '../three/glUtils';

const accentRing: Record<string, string> = {
  cyan: 'hover:border-cyan-400/65 text-cyan-300',
  amber: 'hover:border-amber-400/65 text-amber-300',
  emerald: 'hover:border-emerald-400/65 text-emerald-300',
  rose: 'hover:border-rose-400/65 text-rose-300',
};

const accentText: Record<string, string> = {
  cyan: 'text-cyan-400',
  amber: 'text-amber-400',
  emerald: 'text-emerald-400',
  rose: 'text-rose-400',
};

export function HubView() {
  const setActiveView = useLabStore((s) => s.setActiveView);
  const bgRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = bgRef.current;
    if (!el) return;
    const sw = isSoftwareGl();
    const w = Math.max(el.clientWidth, 320);
    const h = Math.max(el.clientHeight, 240);
    const renderer = createLabRenderer(w, h);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050811);
    scene.fog = new THREE.FogExp2(0x050811, 0.014);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 200);
    camera.position.set(0, 7.5, 21);
    camera.lookAt(0, -1, 0);

    const stars = createStarfield(1200, 26, 85);
    scene.add(stars);

    // Subtle deep-space spherical coordinate grid
    const grid = new THREE.GridHelper(64, 32, 0x0e7490, 0x0f1f38);
    grid.position.y = -4.5;
    scene.add(grid);

    // Subtle inclined Keplerian ring sculptures in background
    const ringGroup = new THREE.Group();
    const ringMatA = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.22,
    });
    const ringMatB = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.18,
    });
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.035, 8, 96), ringMatA);
    r1.rotation.set(Math.PI * 0.42, 0.2, 0.15);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(11.6, 0.028, 8, 96), ringMatB);
    r2.rotation.set(Math.PI * 0.46, -0.35, -0.2);
    ringGroup.add(r1, r2);
    ringGroup.position.set(0, 1.5, -6);
    scene.add(ringGroup);

    const onResize = () => {
      if (!el) return;
      const nw = Math.max(el.clientWidth, 1);
      const nh = Math.max(el.clientHeight, 1);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    let frameId = 0;
    let timerId = 0;
    let disposed = false;
    const t0 = performance.now();

    const tick = () => {
      if (disposed) return;
      const t = (performance.now() - t0) * 0.001;
      stars.rotation.y = t * 0.022;
      ringGroup.rotation.y = t * 0.06;
      grid.position.z = (t * 0.45) % 2;
      renderer.render(scene, camera);
      if (sw) {
        afterDraw(renderer, tick, (id) => {
          timerId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(timerId);
      ro.disconnect();
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, []);

  const enterChamber = (id: ChamberId) => {
    setActiveView(id);
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#050811] text-slate-100 flex flex-col">
      {/* 3D Starfield & Coordinate Grid Background */}
      <div
        ref={bgRef}
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none bg-gradient-to-b from-[#050811]/35 via-[#050811]/55 to-[#050811]/92"
      />

      {/* Minimal Top Bar */}
      <header className="relative z-10 h-16 shrink-0 flex items-center justify-between gap-8 px-6 md:px-10 border-b border-slate-800/70 bg-[#050811]/75">
        <span className="font-display text-lg font-bold tracking-[0.14em] text-slate-100 whitespace-nowrap shrink-0">
          MECHANICA
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm text-slate-300">
          {CHAMBERS.slice(0, 4).map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => enterChamber(ch.id)}
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {ch.shortTitle}
            </button>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => enterChamber('orbital')}
          className="px-4 py-2 rounded text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Open Orbital Lab
        </button>
      </header>

      {/* Main Hub Content */}
      <main className="relative z-10 flex-1 flex flex-col justify-center w-full max-w-6xl mx-auto px-6 md:px-10 py-10">
        <section className="max-w-2xl mb-10 space-y-3">
          <p className="text-xs font-mono text-cyan-400 tracking-wide">
            Classical Mechanics · Six Interactive 3D Laboratories
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-50 leading-[1.08] [text-wrap:balance]">
            Numerical Physics, Rendered in Real Time
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
            Every trajectory, precession loop, and normal mode integrates genuine differential equations with RK4 and Velocity Verlet solvers paired with live KaTeX telemetry and complete derivations.
          </p>
        </section>

        {/* 6 Chamber Grid */}
        <section
          aria-label="Simulation chambers"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {CHAMBERS.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => enterChamber(ch.id)}
              className={`group text-left flex flex-col justify-between p-5 rounded-md border border-slate-800/90 bg-[#080e1c]/90 transition-all duration-150 hover:-translate-y-0.5 cursor-pointer ${accentRing[ch.accent]}`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-mono">
                  <span className={`tabular-nums font-semibold ${accentText[ch.accent]}`}>
                    Chamber {ch.number}
                  </span>
                  <span className="text-slate-400">{ch.integrator}</span>
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-100 group-hover:text-white leading-snug">
                    {ch.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    {ch.subtitle}
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-3">
                <div className="text-[13px] overflow-x-auto">
                  <BlockMath tex={ch.keyEquation} />
                </div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-300 group-hover:text-cyan-300">
                  <span>{ch.domain}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </div>
            </button>
          ))}
        </section>
      </main>
    </div>
  );
}
