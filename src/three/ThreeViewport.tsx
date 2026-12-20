import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  afterDraw,
  createLabRenderer,
  disposeObject3D,
  isSoftwareGl,
  setupLabLighting,
  setupStudioEnv,
} from './glUtils';

export interface ProjectedLabel {
  id: string;
  text: string;
  color: string;
  worldPos: THREE.Vector3;
  visible: boolean;
  viewport?: 'left' | 'right' | 'full';
}

export interface CameraPreset {
  position: [number, number, number];
  target: [number, number, number];
  id: number;
}

export interface ThreeViewportContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  grid: THREE.GridHelper;
  axes: THREE.AxesHelper;
  maxAnisotropy: number;
  setLabels: (labels: ProjectedLabel[]) => void;
  setSecondaryCamera?: (cam: THREE.PerspectiveCamera | null) => void;
  setSecondaryScene?: (scene: THREE.Scene | null) => void;
}

export interface ThreeViewportProps {
  /** Called once after scene creation to build all procedural 3D meshes and return tick/dispose hooks. */
  setup: (ctx: ThreeViewportContext) => {
    onFrame: (dt: number, elapsed: number) => void;
    onDispose?: () => void;
  };
  showGrid?: boolean;
  showAxes?: boolean;
  cameraPosition?: [number, number, number];
  cameraTarget?: [number, number, number];
  cameraPreset?: CameraPreset | null;
  splitScreen?: boolean;
  leftBadge?: string;
  rightBadge?: string;
  className?: string;
  testId?: string;
}

const _proj = new THREE.Vector3();

/**
 * Isolated WebGL host component: mounts WebGLRenderer once per chamber,
 * uses RoomEnvironment + ACES Filmic tone mapping, software-WebGL pacing via afterDraw(),
 * optional single-renderer split-screen scissor view, and zero-re-render projected HTML labels.
 */
export function ThreeViewport({
  setup,
  showGrid = true,
  showAxes = true,
  cameraPosition = [10, 8, 12],
  cameraTarget = [0, 0, 0],
  cameraPreset = null,
  splitScreen = false,
  leftBadge,
  rightBadge,
  className = '',
  testId = 'lab-canvas-container',
}: ThreeViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelLayerRef = useRef<HTMLDivElement | null>(null);
  const labelNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const setupRef = useRef(setup);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const axesRef = useRef<THREE.AxesHelper | null>(null);
  const splitRef = useRef(splitScreen);
  const targetPresetRef = useRef<{ pos: THREE.Vector3; tgt: THREE.Vector3 } | null>(null);

  useEffect(() => {
    splitRef.current = splitScreen;
  }, [splitScreen]);

  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid;
  }, [showGrid]);

  useEffect(() => {
    if (axesRef.current) axesRef.current.visible = showAxes;
  }, [showAxes]);

  useEffect(() => {
    if (cameraPreset) {
      targetPresetRef.current = {
        pos: new THREE.Vector3(...cameraPreset.position),
        tgt: new THREE.Vector3(...cameraPreset.target),
      };
    }
  }, [cameraPreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const sw = isSoftwareGl();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    const renderer = createLabRenderer(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050811);
    const envTex = setupStudioEnv(renderer, scene);
    setupLabLighting(scene);

    const grid = new THREE.GridHelper(32, 32, 0x1e3a5f, 0x0f172a);
    grid.position.y = -0.02;
    grid.visible = showGrid;
    scene.add(grid);
    gridRef.current = grid;

    const axes = new THREE.AxesHelper(4.5);
    axes.visible = showAxes;
    scene.add(axes);
    axesRef.current = axes;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 300);
    camera.position.set(...cameraPosition);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...cameraTarget);
    controls.enableDamping = !sw;
    controls.dampingFactor = 0.06;
    controls.maxDistance = 85;
    controls.minDistance = 2.2;
    controls.update();

    const onControlStart = () => {
      targetPresetRef.current = null;
    };
    controls.addEventListener('start', onControlStart);

    let labels: ProjectedLabel[] = [];
    let secondaryCam: THREE.PerspectiveCamera | null = null;
    let secondaryScene: THREE.Scene | null = null;

    const ctx: ThreeViewportContext = {
      scene,
      camera,
      renderer,
      controls,
      grid,
      axes,
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      setLabels: (list) => {
        labels = list;
      },
      setSecondaryCamera: (cam) => {
        secondaryCam = cam;
      },
      setSecondaryScene: (sc) => {
        secondaryScene = sc;
      },
    };

    const hooks = setupRef.current(ctx);

    if (!sw) {
      renderer.compile(scene, camera);
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let frameId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTime = performance.now();
    const startTime = lastTime;

    const resize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      renderer.setSize(w, h, false);
      if (splitRef.current) {
        camera.aspect = w / 2 / h;
        camera.updateProjectionMatrix();
        if (secondaryCam) {
          secondaryCam.aspect = w / 2 / h;
          secondaryCam.updateProjectionMatrix();
        }
      } else {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    const syncLabels = (w: number, h: number, isSplit: boolean) => {
      const layer = labelLayerRef.current;
      if (!layer) return;
      const map = labelNodesRef.current;
      const activeIds = new Set<string>();

      for (const lbl of labels) {
        if (!lbl.visible) continue;
        activeIds.add(lbl.id);
        let node = map.get(lbl.id);
        if (!node) {
          node = document.createElement('div');
          node.className =
            'absolute pointer-events-none px-1.5 py-0.5 text-[11px] font-mono font-semibold whitespace-nowrap rounded border';
          node.style.background = 'rgba(5, 8, 17, 0.82)';
          node.style.transform = 'translate(-50%, -50%)';
          layer.appendChild(node);
          map.set(lbl.id, node);
        }
        node.textContent = lbl.text;
        node.style.color = lbl.color;
        node.style.borderColor = `${lbl.color}66`;

        const useCam =
          isSplit && lbl.viewport === 'right' && secondaryCam ? secondaryCam : camera;
        _proj.copy(lbl.worldPos).project(useCam);

        if (_proj.z < -1 || _proj.z > 1) {
          node.style.display = 'none';
          continue;
        }
        let px: number;
        if (isSplit) {
          const half = w * 0.5;
          px =
            lbl.viewport === 'right'
              ? half + (_proj.x * 0.5 + 0.5) * half
              : (_proj.x * 0.5 + 0.5) * half;
        } else {
          px = (_proj.x * 0.5 + 0.5) * w;
        }
        const py = (-_proj.y * 0.5 + 0.5) * h;
        if (px < 10 || px > w - 10 || py < 10 || py > h - 10) {
          node.style.display = 'none';
        } else {
          node.style.display = 'block';
          node.style.left = `${px}px`;
          node.style.top = `${py}px`;
        }
      }

      for (const [id, node] of map.entries()) {
        if (!activeIds.has(id)) {
          node.style.display = 'none';
        }
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) * 0.001, 0.05);
      lastTime = now;
      const elapsed = (now - startTime) * 0.001;

      if (targetPresetRef.current) {
        const k = 1 - Math.exp(-8 * dt);
        camera.position.lerp(targetPresetRef.current.pos, k);
        controls.target.lerp(targetPresetRef.current.tgt, k);
        if (
          camera.position.distanceTo(targetPresetRef.current.pos) < 0.05 &&
          controls.target.distanceTo(targetPresetRef.current.tgt) < 0.05
        ) {
          targetPresetRef.current = null;
        }
      }

      controls.update();
      hooks.onFrame(dt, elapsed);

      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      const isSplit = Boolean(splitRef.current && secondaryCam && secondaryScene);

      if (isSplit && secondaryCam && secondaryScene) {
        const half = Math.floor(w / 2);
        camera.aspect = half / h;
        camera.updateProjectionMatrix();
        secondaryCam.aspect = (w - half) / h;
        secondaryCam.updateProjectionMatrix();

        renderer.setScissorTest(true);
        // Left: Inertial Frame
        renderer.setViewport(0, 0, half, h);
        renderer.setScissor(0, 0, half, h);
        renderer.render(scene, camera);

        // Right: Co-Rotating Frame
        renderer.setViewport(half, 0, w - half, h);
        renderer.setScissor(half, 0, w - half, h);
        renderer.render(secondaryScene, secondaryCam);
        renderer.setScissorTest(false);
      } else {
        if (Math.abs(camera.aspect - w / h) > 0.001) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        renderer.setViewport(0, 0, w, h);
        renderer.setScissorTest(false);
        renderer.render(scene, camera);
      }

      syncLabels(w, h, isSplit);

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
      observer.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      hooks.onDispose?.();
      envTex.dispose();
      disposeObject3D(scene);
      if (secondaryScene) disposeObject3D(secondaryScene);
      renderer.dispose();
      labelNodesRef.current.clear();
      if (labelLayerRef.current) labelLayerRef.current.innerHTML = '';
    };
  }, []);

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#050811] ${className}`}>
      <div ref={mountRef} data-testid={testId} className="w-full h-full" />
      <div ref={labelLayerRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
      {splitScreen && (
        <>
          <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-cyan-500/40" />
          {leftBadge && (
            <div className="pointer-events-none absolute top-4 left-4 px-2.5 py-1 text-[11px] font-mono text-cyan-200 border border-cyan-500/35 bg-[#050811]/85 rounded">
              {leftBadge}
            </div>
          )}
          {rightBadge && (
            <div className="pointer-events-none absolute top-4 left-[calc(50%+16px)] px-2.5 py-1 text-[11px] font-mono text-amber-200 border border-amber-500/35 bg-[#050811]/85 rounded">
              {rightBadge}
            </div>
          )}
        </>
      )}
    </div>
  );
}
