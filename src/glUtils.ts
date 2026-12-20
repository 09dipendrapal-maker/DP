import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

let cachedSoftwareGl: boolean | null = null;

/**
 * Detect software WebGL rasterizers (SwiftShader, llvmpipe, WARP) from the GPU renderer string.
 * Used strictly for rendering cost tuning (pixelRatio, shadows, post-processing, frame pacing)
 * while keeping scene geometry, layout, and lighting identical across devices.
 */
export function isSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = true;
    return true;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    cachedSoftwareGl = true;
  }
  return cachedSoftwareGl;
}

export function createLabRenderer(width: number, height: number): THREE.WebGLRenderer {
  const sw = isSoftwareGl();
  const renderer = new THREE.WebGLRenderer({
    antialias: !sw,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(sw ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = !sw;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x050811, 1);
  return renderer;
}

export function setupStudioEnv(renderer: THREE.WebGLRenderer, scene: THREE.Scene): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();
  return envTex;
}

export function setupLabLighting(scene: THREE.Scene): void {
  const hemi = new THREE.HemisphereLight(0x9bd3ff, 0x162038, 0.72);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff1dc, 1.9);
  key.position.set(14, 18, 12);
  if (!isSoftwareGl()) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -16;
    key.shadow.camera.right = 16;
    key.shadow.camera.top = 16;
    key.shadow.camera.bottom = -16;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
  }
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
  rim.position.set(-14, 10, -16);
  scene.add(rim);
}

/**
 * Pace loops cleanly on software WebGL via WebGL2 sync fence + 80ms pause
 * so headless browsers never stall or starve UI interactions.
 */
export function afterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  setTimer: (id: number) => void,
): void {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (!gl || typeof gl.fenceSync !== 'function') {
    setTimer(window.setTimeout(cb, 80));
    return;
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
    if (state === gl.UNSIGNALED) {
      setTimer(window.setTimeout(poll, 5));
    } else {
      if (sync) gl.deleteSync(sync);
      setTimer(window.setTimeout(cb, 80));
    }
  };
  setTimer(window.setTimeout(poll, 5));
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        for (const key of ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'emissiveMap'] as const) {
          const tex = (m as unknown as Record<string, THREE.Texture | undefined>)[key];
          if (tex && typeof tex.dispose === 'function') tex.dispose();
        }
        m.dispose();
      }
    }
  });
}

/** Create procedural instanced starfield with varied subtle tints. */
export function createStarfield(count = 1400, radiusMin = 48, radiusMax = 110): THREE.Points {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  // Deterministic LCG PRNG so visuals are crisp and consistent
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const palette = [
    new THREE.Color(0xe2f1ff),
    new THREE.Color(0x9bd3ff),
    new THREE.Color(0xfff1d6),
    new THREE.Color(0xcbd5e1),
  ];
  for (let i = 0; i < count; i++) {
    const u = rand() * 2 - 1;
    const phi = rand() * Math.PI * 2;
    const r = radiusMin + rand() * (radiusMax - radiusMin);
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    positions[i * 3] = r * s * Math.cos(phi);
    positions[i * 3 + 1] = r * u;
    positions[i * 3 + 2] = r * s * Math.sin(phi);
    const col = palette[Math.floor(rand() * palette.length)];
    const bright = 0.55 + rand() * 0.45;
    colors[i * 3] = col.r * bright;
    colors[i * 3 + 1] = col.g * bright;
    colors[i * 3 + 2] = col.b * bright;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.34,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

/** Soft radial glow sprite texture (procedural star corona / Coulomb halo). */
export function createGlowTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.28, midHex);
  grad.addColorStop(0.62, 'rgba(6, 182, 212, 0.08)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial contact shadow disc for grounding apparatus props. */
export function createContactShadow(radius = 3.2, y = 0.015): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 36),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

/** Procedural Earth texture with continents, ocean gradients, polar caps, and lat/lon gridlines. */
export function createEarthTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep ocean gradient
  const ocean = ctx.createLinearGradient(0, 0, 0, 512);
  ocean.addColorStop(0, '#10243d');
  ocean.addColorStop(0.5, '#0b2f52');
  ocean.addColorStop(1, '#10243d');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, 1024, 512);

  // Stylized continent silhouettes (equirectangular approximation)
  ctx.fillStyle = '#1f5e4b';
  const blobs: [number, number, number, number, number][] = [
    [220, 150, 95, 58, -0.25], // North America
    [290, 325, 48, 82, 0.2], // South America
    [520, 145, 72, 42, 0.05], // Europe
    [535, 270, 68, 86, 0.08], // Africa
    [680, 155, 138, 62, -0.08], // Asia
    [810, 345, 52, 34, 0.12], // Australia
    [390, 75, 40, 22, -0.2], // Greenland
  ];
  for (const [cx, cy, rx, ry, rot] of blobs) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b7a5e';
    ctx.beginPath();
    ctx.ellipse(rx * 0.18, -ry * 0.12, rx * 0.62, ry * 0.56, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f5e4b';
    ctx.restore();
  }

  // Polar ice caps
  ctx.fillStyle = 'rgba(226, 238, 248, 0.72)';
  ctx.fillRect(0, 0, 1024, 34);
  ctx.fillRect(0, 476, 1024, 36);

  // Crisp latitude & longitude gridlines
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.32)';
  ctx.lineWidth = 1.2;
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * 512;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }
  for (let lon = 0; lon < 360; lon += 30) {
    const x = (lon / 360) * 1024;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  // Highlight equator in amber
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(1024, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Procedural laboratory turntable texture with polar degree rings and spokes. */
export function createTurntableTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const cx = 256;
  const cy = 256;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concentric rings
  for (let r = 48; r <= 240; r += 48) {
    ctx.strokeStyle = r === 240 ? 'rgba(6, 182, 212, 0.65)' : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = r === 240 ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Radial spokes every 30 deg
  for (let deg = 0; deg < 360; deg += 30) {
    const a = (deg * Math.PI) / 180;
    ctx.strokeStyle = deg % 90 === 0 ? 'rgba(245, 158, 11, 0.7)' : 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = deg % 90 === 0 ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 244, cy + Math.sin(a) * 244);
    ctx.stroke();
  }

  // Reference marker wedge at 0° so rotation is unmistakable
  ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
  ctx.beginPath();
  ctx.moveTo(cx + 215, cy);
  ctx.lineTo(cx + 245, cy - 10);
  ctx.lineTo(cx + 245, cy + 10);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Procedural planetary surface texture for Chamber 1 orbiting planet. */
export function createPlanetTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1e3a5f');
  grad.addColorStop(0.28, '#2563eb');
  grad.addColorStop(0.5, '#0ea5e9');
  grad.addColorStop(0.76, '#1d4ed8');
  grad.addColorStop(1, '#1e3a5f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Cloud / continent bands
  ctx.fillStyle = 'rgba(224, 242, 254, 0.35)';
  for (let i = 0; i < 14; i++) {
    const x = (i * 83) % 512;
    const y = 30 + ((i * 57) % 196);
    ctx.beginPath();
    ctx.ellipse(x, y, 42 + (i % 3) * 18, 9 + (i % 2) * 6, 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(16, 185, 129, 0.36)';
  for (let i = 0; i < 6; i++) {
    const x = (i * 97 + 40) % 512;
    const y = 70 + ((i * 41) % 116);
    ctx.beginPath();
    ctx.ellipse(x, y, 28, 16, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Procedural brushed flywheel face texture so gyroscope spin speed reads clearly. */
export function createFlywheelTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const cx = 256;
  const cy = 256;

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 512);

  // Brushed radial shading
  for (let r = 20; r < 252; r += 3) {
    const shade = 52 + Math.floor(Math.sin(r * 0.28) * 14);
    ctx.strokeStyle = `rgb(${shade}, ${shade + 10}, ${shade + 24})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // High-contrast angular calibration marks
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    ctx.strokeStyle = i === 0 ? '#f59e0b' : i % 3 === 0 ? '#06b6d4' : '#cbd5e1';
    ctx.lineWidth = i === 0 ? 14 : i % 3 === 0 ? 8 : 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 90, cy + Math.sin(a) * 90);
    ctx.lineTo(cx + Math.cos(a) * 218, cy + Math.sin(a) * 218);
    ctx.stroke();
  }

  // Outer amber tracking sector
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(cx + 150, cy, 20, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Update a BufferGeometry Line smoothly from an array of [x,y,z] points with zero allocations. */
export function updateLinePoints(
  line: THREE.Line,
  pts: readonly [number, number, number][],
): void {
  const geo = line.geometry as THREE.BufferGeometry;
  let pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  const maxVerts = pos ? pos.count : 0;
  if (!pos || pts.length > maxVerts) {
    const cap = Math.max(pts.length, 420);
    pos = new THREE.BufferAttribute(new Float32Array(cap * 3), 3);
    geo.setAttribute('position', pos);
  }
  const arr = pos.array as Float32Array;
  for (let i = 0; i < pts.length; i++) {
    arr[i * 3] = pts[i][0];
    arr[i * 3 + 1] = pts[i][1];
    arr[i * 3 + 2] = pts[i][2];
  }
  pos.needsUpdate = true;
  geo.setDrawRange(0, pts.length);
  geo.computeBoundingSphere();
}

/** Build a helical spring Curve between X=0 and X=1 (unit length) for dynamic scaling in Chamber 6. */
export function createHelixGeometry(coils = 9, radius = 0.22, tube = 0.032): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const total = coils * 14;
  pts.push(new THREE.Vector3(0, 0, 0));
  pts.push(new THREE.Vector3(0.06, 0, 0));
  for (let i = 0; i <= total; i++) {
    const u = i / total;
    const x = 0.06 + u * 0.88;
    const angle = u * coils * Math.PI * 2;
    pts.push(new THREE.Vector3(x, Math.cos(angle) * radius, Math.sin(angle) * radius));
  }
  pts.push(new THREE.Vector3(0.94, 0, 0));
  pts.push(new THREE.Vector3(1, 0, 0));
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, total + 12, tube, 7, false);
}
