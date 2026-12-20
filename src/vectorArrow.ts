import * as THREE from 'three';

const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

export interface VectorArrowObject {
  group: THREE.Group;
  label: string;
  colorHex: string;
  tipWorld: THREE.Vector3;
  visible: boolean;
  setVector: (
    origin: readonly [number, number, number],
    vec: readonly [number, number, number],
    scale?: number,
    maxLength?: number,
  ) => void;
  setVisible: (v: boolean) => void;
}

/**
 * Reusable composite 3D glowing vector arrow (shaft cylinder + flared collar + cone head).
 * Exposes `tipWorld` so ThreeViewport projects clean HTML math labels without Drei overhead.
 */
export function createVectorArrow(
  label: string,
  colorHex: string,
  shaftRadius = 0.048,
): VectorArrowObject {
  const group = new THREE.Group();
  const color = new THREE.Color(colorHex);

  const shaftGeo = new THREE.CylinderGeometry(shaftRadius, shaftRadius, 1, 10);
  shaftGeo.translate(0, 0.5, 0);
  const headGeo = new THREE.ConeGeometry(shaftRadius * 2.55, 0.36, 12);
  headGeo.translate(0, 0.18, 0);

  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.35,
  });

  const shaft = new THREE.Mesh(shaftGeo, mat);
  const head = new THREE.Mesh(headGeo, mat);
  group.add(shaft, head);

  const tipWorld = new THREE.Vector3();
  let isVisible = true;

  const setVector = (
    origin: readonly [number, number, number],
    vec: readonly [number, number, number],
    scale = 1,
    maxLength = 6.5,
  ) => {
    const rawLen = Math.hypot(vec[0], vec[1], vec[2]);
    if (rawLen < 1e-4) {
      group.visible = false;
      return;
    }
    const len = Math.min(Math.max(rawLen * scale, 0.45), maxLength);
    _dir.set(vec[0] / rawLen, vec[1] / rawLen, vec[2] / rawLen);
    _quat.setFromUnitVectors(_up, _dir);

    group.visible = isVisible;
    group.position.set(origin[0], origin[1], origin[2]);
    group.quaternion.copy(_quat);

    const headLen = Math.min(0.42, len * 0.36);
    const shaftLen = Math.max(0.08, len - headLen);
    shaft.scale.set(1, shaftLen, 1);
    head.position.set(0, shaftLen, 0);
    head.scale.set(1, headLen / 0.36, 1);

    tipWorld.set(
      origin[0] + _dir.x * (len + 0.32),
      origin[1] + _dir.y * (len + 0.32),
      origin[2] + _dir.z * (len + 0.32),
    );
  };

  const setVisible = (v: boolean) => {
    isVisible = v;
    group.visible = v;
  };

  return {
    group,
    label,
    colorHex,
    tipWorld,
    get visible() {
      return isVisible && group.visible;
    },
    setVector,
    setVisible,
  };
}
