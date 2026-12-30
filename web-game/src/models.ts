/**
 * Real 3D props: shape models painted with their soft-clay renders (projected from the render's
 * own camera angle, which `models/manifest.json` records), meshopt-compressed. Loaded once,
 * cloned per use, scaled to a real-world height, and turned to show their best side.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const MODEL_HEIGHT = {
  taxi: 1.85, car: 1.72, auto: 2.15, bus: 3.3, moto: 1.95, rider: 1.95, dog: 0.95,
  lamp: 5.6, signal: 4.6, planter: 1.3, planters: 1.0, chai_cart: 2.7, kiosk: 3.4, bus_stop: 3.2,
  tree_flower: 6.5, tree_palm: 8.5, tree_street: 7.5, tree_compact: 5.8, bank: 13, casino: 14,
  flyover_break: 0, gate_bank: 4.32, fee_casino: 1.19, overpass: 0, ropeway: 0, gondola: 3.8, xmas_tree: 3.6, snowman: 1.7, gifts: 1.0, xmas_tree_big: 6.5, rider_xmas: 2.1,
  gate_fd: 4.32, gate_mf: 4.32, gate_bond: 4.32, gate_equity: 4.32, gate_reit: 4.32, gate_fno: 4.32, gate_aif: 4.32,
} as const;
/** Set pieces built to the game's own layout in Blender: loaded at their real size and place. */
const RAW = new Set<string>(['flyover_break', 'overpass', 'ropeway']);
export type ModelName = keyof typeof MODEL_HEIGHT;

const loaded = new Map<ModelName, { scene: THREE.Object3D; yaw: number; fwd?: number }>();
let ready = false;

/** Starts loading every model (counts toward the loader bar). */
/** Forest and desert only use the invest gates and the Christmas props: skip the city's models. */
export async function loadModels(cityOnly = true): Promise<void> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const wanted = (n: string) => cityOnly || n.startsWith('gate_') || ['xmas_tree', 'xmas_tree_big', 'snowman', 'gifts'].includes(n);
  const man: Record<string, { yaw: number; fwd?: number }> = await fetch(`models/manifest.json?v=${__BUILD__}`).then((r) => r.json()).catch(() => ({}));
  await Promise.all(
    (Object.keys(MODEL_HEIGHT) as ModelName[]).filter(wanted).map(
      (n) =>
        new Promise<void>((resolve) =>
          loader.load(
            `models/${n}.glb?v=${__BUILD__}`,
            (g) => {
              // Normalise: base on the ground, centred, scaled to its real height.
              const box = new THREE.Box3().setFromObject(g.scene);
              const size = box.getSize(new THREE.Vector3());
              if (!RAW.has(n)) {
                const k = MODEL_HEIGHT[n] / size.y;
                g.scene.scale.setScalar(k);
                const c = box.getCenter(new THREE.Vector3());
                g.scene.position.set(-c.x * k, -box.min.y * k, -c.z * k);
              }
              const wrap = new THREE.Group();
              wrap.add(g.scene);
              wrap.traverse((o) => {
                const m = o as THREE.Mesh;
                if (m.isMesh) {
                  m.castShadow = true;
                  m.receiveShadow = true;
                  // Blender-built clay models (blender/): palette colours x baked soft shadows, with a
                  // velvety sheen on the edges like real modelling clay.
                  const std = m.material as THREE.MeshStandardMaterial;
                  if (std.name === 'clay_palette') {
                    // Phones: the plain standard material (the velvet sheen costs a lot per pixel);
                    // the clay shader's rim light keeps the soft edges.
                    const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
                    const base = { name: 'clay_palette', map: std.map, vertexColors: !!m.geometry.getAttribute('color'), roughness: 0.62, envMapIntensity: 0.9 };
                    m.material = phone
                      ? new THREE.MeshStandardMaterial(base)
                      : new THREE.MeshPhysicalMaterial({ ...base, sheen: 0.8, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xfff1e2) });
                    return;
                  }
                  // Projection-painted models (material 'clay') read dull in shade: let their paint glow a little.
                  const mat = m.material as THREE.MeshStandardMaterial;
                  if (mat.name === 'clay' && mat.map) {
                    mat.emissive = new THREE.Color(0xffffff);
                    mat.emissiveMap = mat.map;
                    mat.emissiveIntensity = 0.35;
                  }
                }
              });
              loaded.set(n, { scene: wrap, yaw: man[n]?.yaw ?? 0, fwd: man[n]?.fwd });
              resolve();
            },
            undefined,
            () => resolve(),
          ),
        ),
    ),
  );
  ready = true;
}

export const modelsReady = () => ready;
export const hasModel = (n: ModelName) => loaded.has(n);

/**
 * A copy of a model. `turn` adds to the render's best angle: 0 shows the side it was painted from
 * to a camera looking down the road; ±0.55 angles it toward the road from the kerb.
 */
export function model(n: ModelName, turn = 0): THREE.Group | null {
  const m = loaded.get(n);
  if (!m) return null;
  const g = new THREE.Group();
  const inner = m.scene.clone(true);
  inner.rotation.y = m.yaw + turn;
  g.add(inner);
  return g;
}

/** Paint jobs: palette cell -> colour (cells 12 on are each model's own; see build_clay_vehicles.py). */
const PAINT: Partial<Record<ModelName, Record<number, string>[]>> = {
  car: [{}, { 12: '#5fb7a6', 13: '#5fb7a6' }, { 12: '#f4c04a', 13: '#fff1d6' }, { 12: '#6f93d8', 13: '#fff1d6' }, { 12: '#fff1d6', 13: '#d9694f' }],
  rider: [{}, { 12: '#ff8f6b', 15: '#7fc4e8', 16: '#3b4a7a' }, { 12: '#7ccf9a', 15: '#f39ab0', 16: '#f4c04a' }],
  moto: [{}, { 12: '#e4574c', 15: '#fff1d6', 16: '#34343c' }, { 12: '#2f9aa0', 15: '#f4c04a', 16: '#ef7a4c' }],
};
const painted = new Map<string, THREE.Material>();
function repaint(o: THREE.Object3D, n: ModelName) {
  const jobs = PAINT[n];
  const k = jobs ? Math.floor(Math.random() * jobs.length) : 0;
  if (!jobs || !k) return;
  o.traverse((c) => {
    const m = c as THREE.Mesh, mat = m.material as THREE.MeshStandardMaterial;
    const img = m.isMesh && (mat.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined);
    if (!img) return;
    const key = `${n}${k}${mat.uuid}`;
    let out = painted.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!out) {
      const cv = document.createElement('canvas');
      cv.width = img.width;
      cv.height = img.height;
      const g = cv.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const cells = CELLS[n]!, w = img.width / cells;
      for (const [cell, colour] of Object.entries(jobs[k])) {
        g.fillStyle = colour;
        g.fillRect(Math.round(+cell * w), 0, Math.max(1, Math.round(w)), img.height);
      }
      const map = mat.map!.clone();
      map.image = cv;
      map.needsUpdate = true;
      out = mat.clone() as THREE.MeshStandardMaterial;
      out.userData = {}; // the clone gets its own world-curve shader hook
      out.map = map;
      painted.set(key, out);
    }
    m.material = out;
  });
}
const CELLS: Partial<Record<ModelName, number>> = { car: 15, rider: 18, moto: 18 };

/** A vehicle lined up with the road, its nose pointing down the road (-z, the way Kip runs). */
export function vehicle(n: ModelName): THREE.Group | null {
  const m = loaded.get(n);
  if (!m) return null;
  const g = new THREE.Group();
  const inner = m.scene.clone(true);
  inner.rotation.y = m.fwd ?? m.yaw + Math.PI;
  repaint(inner, n);
  g.add(inner);
  return g;
}
