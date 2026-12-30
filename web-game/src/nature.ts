/**
 * Realistic scenery for the forest and desert worlds: photo-scanned CC0 assets from Poly Haven
 * (rocks, logs, stumps, ferns, shrubs, cliffs, quiver trees, crates), simplified and
 * meshopt-compressed, plus full-detail trees pre-rendered into cut-out billboards.
 *
 * Everything is instanced: one draw call per asset variant however many copies stand along the
 * trail, so a dense, realistic roadside costs a few dozen draw calls instead of hundreds.
 * Instances scroll with the run and recycle ahead with a new place, size and turn.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { KIT, litTree, sway } from './realism';
import { archCrossing, duneH, sandstone } from './dunes';
import { CLOCK } from './realism';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Wild = 'forest' | 'desert';
type Part = { geo: THREE.BufferGeometry; mat: THREE.Material };
type Variant = { parts: Part[]; size: THREE.Vector3 };
type Tex2 = { map: THREE.Texture; normal: THREE.Texture };
export type Pack = {
  models: Record<string, Variant[]>;
  imps: Record<string, { tex: THREE.Texture; aspect: number }>;
  ground: Record<'trail' | 'soil', { map: THREE.Texture; normal: THREE.Texture }> & { block?: Tex2; bark?: Tex2; cliff?: Tex2 };
  puffs?: THREE.Texture;
};

const MODELS: Record<Wild, string[]> = {
  forest: ['dead_tree_trunk', 'dead_tree_trunk_02', 'tree_stump_01', 'tree_stump_02', 'fern_02', 'rock_moss_set_01', 'rock_moss_set_02', 'root_cluster_01', 'calathea', 'anthurium', 'philodendron', 'pachira', 'broadleaf', 'periwinkle', 'weed'],
  desert: ['namaqualand_cliff_01', 'namaqualand_cliff_02', 'namaqualand_boulder_02', 'namaqualand_boulder_04', 'namaqualand_boulders_01', 'quiver_tree_01', 'quiver_tree_02', 'dead_quiver_trunk', 'wild_rooibos_bush', 'dry_branches_medium_01', 'moon_rock_02', 'moon_rock_04', 'wooden_crate_01'],
};
const IMPS: Record<Wild, string[]> = { forest: ['tree_a', 'tree_b', 'tree_c'], desert: [] };

/** The loaded pack for this session's world (null in the city, or until it arrives). */
export let NATURE: Pack | null = null;

/** Quantized (meshopt) attributes back to plain floats, so transforms can be baked into them. */
function floats(g: THREE.BufferGeometry) {
  for (const k of Object.keys(g.attributes)) {
    const a = g.getAttribute(k) as THREE.BufferAttribute;
    if (a.array instanceof Float32Array && !a.normalized) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize));
  }
  return g;
}

/** Splits a file into its variants (top-level nodes), bakes their transforms, sits each on the ground. */
export function variants(scene: THREE.Object3D): Variant[] {
  scene.updateMatrixWorld(true);
  const tops = scene.children.length === 1 && scene.children[0].children.length > 1 && !(scene.children[0] as THREE.Mesh).isMesh ? scene.children[0].children : scene.children;
  const out: Variant[] = [];
  for (const top of tops) {
    const meshes: THREE.Mesh[] = [];
    top.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    if (!meshes.length) continue;
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const m of meshes) {
      const g = m.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      floats(g).applyMatrix4(m.matrixWorld);
      const mat = m.material as THREE.Material;
      byMat.set(mat, [...(byMat.get(mat) ?? []), g]);
    }
    const box = new THREE.Box3();
    for (const gs of byMat.values()) for (const g of gs) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
    }
    const c = box.getCenter(new THREE.Vector3());
    const parts: Part[] = [];
    for (const [mat, gs] of byMat) {
      for (const g of gs) g.translate(-c.x, -box.min.y, -c.z);
      const merged = gs.length > 1 ? mergeGeometries(gs) : gs[0];
      const std = mat as THREE.MeshStandardMaterial;
      if (std.alphaTest > 0 || std.transparent) {
        std.transparent = false;
        std.alphaTest = Math.max(std.alphaTest, 0.45);
        std.side = THREE.DoubleSide;
      }
      std.envMapIntensity = 0.8;
      for (const geo of merged ? [merged] : gs) parts.push({ geo, mat });
    }
    out.push({ parts, size: box.getSize(new THREE.Vector3()) });
  }
  return out;
}

export async function loadNature(world: Wild): Promise<Pack> {
  const base = `nature/${world}/`;
  const v = `?v=${__BUILD__}`;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const tl = new THREE.TextureLoader();
  const tex = (f: string, color: boolean) =>
    tl.loadAsync(base + f + v).then((t) => {
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      return t;
    });
  const pack: Pack = { models: {}, imps: {}, ground: {} as Pack['ground'] };
  await Promise.all([
    ...MODELS[world].map((n) =>
      loader
        .loadAsync(base + n + '.glb' + v)
        .then((g) => void (pack.models[n] = variants(g.scene)))
        .catch(() => void (pack.models[n] = [])),
    ),
    ...IMPS[world].map((n) =>
      tex('imp_' + n + '.webp', true).then((t) => {
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        const img = t.image as { width: number; height: number };
        pack.imps[n] = { tex: t, aspect: img.width / img.height };
      }),
    ),
    ...(world === 'forest' ? [tex('puffs.webp', true).then((t) => void (pack.puffs = t))] : []),
    ...(world === 'forest' ? (['trail', 'soil', 'block', 'bark'] as const) : (['trail', 'cliff'] as const)).map(async (k) => {
      const f = k === 'trail' ? (world === 'forest' ? 'path' : 'sand') : k; // a mossy stone causeway, or packed sand
      const [map, normal] = await Promise.all([tex(`${f}_diff.webp`, true), tex(`${f}_nor.webp`, false)]);
      pack.ground[k] = { map, normal };
    }),
  ]);
  if (world === 'desert') pack.ground.soil = pack.ground.trail;
  NATURE = pack;
  return pack;
}

// ---- Scatter --------------------------------------------------------------------------------

type Band = { side: -1 | 1; x0: number; x1: number };
export type Layer = {
  /** Model files (every variant of each is used) or billboard images. */
  models?: string[];
  imps?: string[];
  count: number;
  bands: Band[];
  /** Height range in metres (models are scaled to it, uniformly). */
  h: [number, number];
  /** Scale by the longest side instead of the height (logs, cliffs lying down). */
  byLength?: boolean;
  shadow?: boolean;
  /** How far to sink into the ground, as a share of the height (hides flat model bases). */
  sink?: number;
  tint?: number;
  /** Wind: how far the tips lean, as a share of the height. */
  sway?: number;
  /** Radius that must stay off the lanes, when it isn't the whole footprint (a tree's trunk, m at full size). */
  foot?: number;
  /** Built to face the trail (+x points at it): turned to match its side, not at random. */
  face?: boolean;
  /** Shows in the river mirror. */
  reflect?: boolean;
};

type Inst = { x: number; z: number; y: number; s: number; yaw: number; flip: number; band: Band; layer: Layer; sp: Species; slot: number; base: number };
type Species = { meshes: THREE.InstancedMesh[]; imp: boolean; height: number; /** Radius of its footprint (model units). */ reach: number; cap: number; used: number };

export type Block = { z0: number; z1: number; side: number; reach: number };

const LEN = 230;
let DUNES = false;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export class Scatter {
  group = new THREE.Group();
  private insts: Inst[] = [];
  private species: Species[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private sc = new THREE.Vector3();

  constructor(pack: Pack, layers: Layer[], density = 1) {
    for (const L of layers) {
      const count = Math.max(1, Math.round(L.count * density));
      const sps: Species[] = [];
      for (const n of L.models ?? []) for (const vr of pack.models[n] ?? []) sps.push(this.meshSpecies(vr, L));
      for (const n of L.imps ?? []) if (pack.imps[n]) sps.push(this.impSpecies(pack.imps[n], L));
      if (!sps.length) continue;
      // Hand out instances across the layer's variants, then size each InstancedMesh to its share.
      const picks = Array.from({ length: count }, (_, i) => sps[i % sps.length]);
      for (const sp of sps) sp.cap = picks.filter((p) => p === sp).length;
      for (const sp of sps) {
        sp.meshes.forEach((m, i) => {
          const im = new THREE.InstancedMesh(m.geometry, m.material, Math.max(1, sp.cap));
          im.frustumCulled = false;
          im.userData.noShadow = !L.shadow;
          im.castShadow = !!L.shadow;
          im.receiveShadow = !sp.imp;
          im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          im.userData.reflect = sp.imp || !!L.reflect; // trees show in the river mirror; small props don't
          sp.meshes[i] = im;
          this.group.add(im);
        });
      }
      picks.forEach((sp) => {
        const band = L.bands[(Math.random() * L.bands.length) | 0];
        const inst: Inst = { x: 0, z: rand(-LEN + 14, 14), y: 0, s: 1, yaw: 0, flip: 1, band, layer: L, sp, slot: sp.used++, base: 0 };
        this.place(inst, false);
        this.insts.push(inst);
      });
      this.species.push(...sps);
    }
  }

  private meshSpecies(v: Variant, L: Layer): Species {
    const meshes = v.parts.map((p) => {
      const mat = L.tint ? (p.mat as THREE.MeshStandardMaterial).clone() : p.mat;
      if (L.tint) (mat as THREE.MeshStandardMaterial).color.multiplyScalar(L.tint);
      if (L.sway) sway(mat, v.size.y, L.sway);
      return new THREE.InstancedMesh(p.geo, mat, 1);
    });
    return { meshes, imp: false, height: L.byLength ? Math.max(v.size.x, v.size.z) : v.size.y, reach: Math.hypot(v.size.x, v.size.z) / 2, cap: 0, used: 0 };
  }

  private impSpecies(im: { tex: THREE.Texture; aspect: number }, L: Layer): Species {
    const geo = new THREE.PlaneGeometry(im.aspect, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({ map: im.tex, alphaTest: 0.42, side: THREE.DoubleSide, color: new THREE.Color(L.tint ?? 1, L.tint ?? 1, L.tint ?? 1) });
    litTree(mat);
    return { meshes: [new THREE.InstancedMesh(geo, mat, 1)], imp: true, height: 1, reach: 0, cap: 0, used: 0 };
  }

  /** New spot (and look) for an instance; `ahead` puts it at the far end of the strip. */
  private place(i: Inst, ahead: boolean) {
    const L = i.layer;
    i.band = L.bands[(Math.random() * L.bands.length) | 0];
    i.x = i.band.side * rand(i.band.x0, i.band.x1);
    if (ahead) i.z -= LEN;
    const h = rand(L.h[0], L.h[1]);
    i.s = h / i.sp.height;
    // Whatever way it's turned, it stays off the lanes (which end 4.4 m out): move it further away,
    // or shrink it where there's no room to move (the strip between trail and river).
    const reach = L.foot ?? i.sp.reach * i.s, room = Math.abs(i.x) - 4.6;
    if (reach > room) {
      if (i.band.x1 - i.band.x0 < 3) i.s *= Math.max(0.15, room / reach);
      else i.x = i.band.side * (4.6 + reach);
    }
    i.y = -(L.sink ?? 0) * h;
    i.yaw = L.face ? (i.band.side < 0 ? 0 : Math.PI) + rand(-0.35, 0.35) : rand(0, Math.PI * 2);
    // Desert: stand on the dunes (bigger things settle on the lowest ground under them).
    if (DUNES) {
      const z = i.z - CLOCK.travel.value, r = Math.min(12, i.sp.reach * i.s * 0.5);
      i.y += Math.min(duneH(i.x, z), duneH(i.x - r, z), duneH(i.x + r, z), duneH(i.x, z - r), duneH(i.x, z + r));
    }
    i.flip = Math.random() < 0.5 ? -1 : 1;
  }

  /** Only the first share of each variant's copies is drawn (lighter tiers draw fewer). */
  setDensity(f: number) {
    for (const sp of this.species) for (const m of sp.meshes) m.count = Math.max(1, Math.round(sp.cap * f));
  }

  update(move: number, cam: THREE.Vector3, blocks: Block[]) {
    for (const i of this.insts) {
      i.z += move;
      if (i.z > 14) this.place(i, true);
      let hidden = false;
      for (const b of blocks) {
        if (i.z > b.z0 && i.z < b.z1 && (b.side === 0 || Math.sign(i.x) === b.side) && Math.abs(i.x) < b.reach) {
          hidden = true;
          break;
        }
      }
      if (hidden) {
        for (const m of i.sp.meshes) m.setMatrixAt(i.slot, ZERO);
        continue;
      }
      const yaw = i.sp.imp ? Math.atan2(cam.x - i.x, cam.z - i.z) : i.yaw;
      this.q.setFromEuler(this.e.set(0, yaw, 0));
      this.p.set(i.x, i.y, i.z);
      this.sc.set(i.s * (i.sp.imp ? i.flip : 1), i.s, i.s);
      this.m.compose(this.p, this.q, this.sc);
      for (const m of i.sp.meshes) m.setMatrixAt(i.slot, this.m);
    }
    for (const sp of this.species) for (const m of sp.meshes) m.instanceMatrix.needsUpdate = true;
  }
}

/** Forest: the plants built in code and the overgrown ruin join the scans. */
export function adoptJungle(plants: Record<string, Variant[]>) {
  if (!NATURE) return;
  Object.assign(NATURE.models, plants);
  if (KIT.fauna.ruin) NATURE.models.ruin = [KIT.fauna.ruin];
}

/** Desert: the sandstone towers and arches. */
export function adoptSandstone(palm?: Variant[]) {
  if (!NATURE?.ground.cliff) return;
  Object.assign(NATURE.models, sandstone(NATURE.ground.cliff), palm ? { palm } : {});
  DUNES = true;
}

/** The cacti come with the animals' pack; list them with the rest of the scans. */
export function adoptCacti() {
  for (const k of ['saguaro', 'pear']) if (NATURE && KIT.fauna[k]) NATURE.models[k] = [KIT.fauna[k]];
}

/** The roadside for each wild world. `rw` = trail width; forest's river sits right of the trail. */
export function natureLayers(world: Wild, rw: number, river: { x0: number; w: number }): Layer[] {
  const e = rw / 2;
  if (world === 'forest') {
    const shore = river.x0 + river.w + 1;
    const L = (x0: number, x1: number): Band => ({ side: -1, x0: e + x0, x1: e + x1 });
    const far: Band = { side: 1, x0: shore, x1: shore + 30 };
    const bank: Band = { side: 1, x0: e + 0.7, x1: river.x0 - 0.3 };
    const shoreBand: Band = { side: 1, x0: shore, x1: shore + 3 };
    return [
      // From the back: a wall of trees, the big trees, leaning ones that close the canopy, then the tangle.
      { imps: ['tree_a', 'tree_b', 'tree_c'], count: 44, bands: [L(24, 48), { side: 1, x0: shore + 14, x1: shore + 34 }], h: [15, 24] },
      { models: ['jtree'], count: 60, bands: [L(5, 8.5), L(8, 22), L(5, 10), { side: 1, x0: shore + 1.5, x1: shore + 7 }, { side: 1, x0: shore + 4, x1: shore + 18 }], h: [12, 19], foot: 1.2, reflect: true },
      { models: ['leaning'], count: 44, bands: [{ side: -1, x0: e + 2.6, x1: e + 3.8 }, { side: 1, x0: e + 1.5, x1: e + 2 }], h: [10.5, 14], foot: 0.7, face: true, reflect: true },
      { models: ['thicket'], count: 112, bands: [L(2, 3.6), L(2.6, 5), L(4, 9), shoreBand, shoreBand], h: [1.9, 4.2], foot: 1.3, reflect: true },
      { models: ['palm'], count: 16, bands: [L(5, 14), far], h: [9, 14], sway: 0.02 },
      { models: ['banana'], count: 26, bands: [L(2, 5), L(3, 9), shoreBand], h: [1.8, 3.6], sway: 0.05 },
      { models: ['philodendron'], count: 60, bands: [L(0.6, 2), L(0.9, 3), bank], h: [0.8, 1.7], sway: 0.05, foot: 0.35 },
      { models: ['broadleaf'], count: 56, bands: [L(0.6, 2.4), bank], h: [0.8, 1.7], sway: 0.06, foot: 0.3 },
      { models: ['pachira'], count: 12, bands: [L(1.6, 5)], h: [1.8, 3.4], sway: 0.05 },
      { models: ['periwinkle'], count: 26, bands: [L(0.4, 1.8), bank], h: [0.6, 1.1], sway: 0.06, foot: 0.15 },
      { models: ['weed'], count: 24, bands: [L(0.3, 1.2), bank], h: [0.25, 0.45], sway: 0.05, foot: 0.1 },
      { models: ['anthurium', 'calathea'], count: 26, bands: [L(0.5, 3), bank], h: [0.6, 1.2], sway: 0.05 },
      { models: ['ruin'], count: 3, bands: [L(20, 32)], h: [10, 16], sink: 0.03 },
      { models: ['fern_02'], count: 66, bands: [L(0.35, 1.4), L(0.5, 4), bank], h: [0.6, 1.25], sink: 0.05, sway: 0.09, foot: 0.5 },
      { models: ['rock_moss_set_01', 'rock_moss_set_02'], count: 34, bands: [L(0.6, 6), bank], h: [0.35, 1.2], shadow: true, sink: 0.12 },
      { models: ['dead_tree_trunk', 'dead_tree_trunk_02'], count: 5, bands: [L(1.5, 8)], h: [5, 9], byLength: true, shadow: true, sink: 0.01 },
      { models: ['tree_stump_01', 'tree_stump_02'], count: 4, bands: [L(1.2, 8)], h: [0.6, 1.1], shadow: true, sink: 0.08 },
      { models: ['root_cluster_01'], count: 6, bands: [L(2, 9)], h: [0.8, 1.5], sink: 0.15 },
    ];
  }
  const B = (x0: number, x1: number): Band[] => [
    { side: -1, x0: e + x0, x1: e + x1 },
    { side: 1, x0: e + x0, x1: e + x1 },
  ];
  return [
    // Sandstone country on the skyline, scanned rock and living things up close, bare sand between.
    { models: ['butte'], count: 15, bands: [...B(46, 70), ...B(62, 104)], h: [20, 44], sink: 0.05 },
    { models: ['arch'], count: 2, bands: B(24, 40), h: [14, 20], sink: 0.08 },
    { models: ['namaqualand_cliff_01', 'namaqualand_cliff_02'], count: 6, bands: B(30, 60), h: [18, 30], byLength: true, sink: 0.12 },
    { models: ['namaqualand_boulder_02', 'namaqualand_boulder_04', 'namaqualand_boulders_01'], count: 18, bands: [...B(3, 10), ...B(8, 28)], h: [1, 3.6], shadow: true, sink: 0.2 },
    { models: ['quiver_tree_01', 'quiver_tree_02'], count: 8, bands: B(4, 22), h: [4, 7.5], shadow: true, sink: 0.01 },
    { models: ['dead_quiver_trunk'], count: 4, bands: B(3, 16), h: [2.5, 4.5], shadow: true, sink: 0.01 },
    { models: ['saguaro'], count: 7, bands: B(2.5, 20), h: [3, 6], shadow: true, sink: 0.02 },
    { models: ['palm'], count: 9, bands: B(3, 16), h: [5.5, 9], sway: 0.02, shadow: true, foot: 0.6 },
    { models: ['pear'], count: 7, bands: B(1, 10), h: [0.9, 1.7], shadow: true, sink: 0.05 },
    { models: ['wild_rooibos_bush'], count: 16, bands: B(0.8, 14), h: [0.5, 1.2], sink: 0.08, tint: 2.2, sway: 0.06 },
    { models: ['dry_branches_medium_01'], count: 6, bands: B(0.6, 7), h: [0.25, 0.5], sink: 0.1, tint: 1.6 },
    { models: ['moon_rock_02', 'moon_rock_04'], count: 16, bands: B(0.6, 9), h: [0.2, 0.6], shadow: true, sink: 0.25 },
  ];
}

// ---- Single pieces (set pieces and lane obstacles) -----------------------------------------------

/** A plain copy of one variant (shared geometry and materials), scaled to a height or a length. */
export function piece(name: string, v: number, size: number, byLength = false): THREE.Group | null {
  const vs = NATURE?.models[name];
  if (!vs?.length) return null;
  const vr = vs[Math.abs(v) % vs.length];
  const g = new THREE.Group();
  for (const p of vr.parts) g.add(new THREE.Mesh(p.geo, p.mat));
  g.scale.setScalar(size / (byLength ? Math.max(vr.size.x, vr.size.z) : vr.size.y));
  return g;
}

/** Wraps a piece so it spins about its own centre (rolling logs and boulders). */
function roller(p: THREE.Group, alongX: boolean) {
  const box = new THREE.Box3().setFromObject(p);
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  p.position.sub(c);
  const pivot = new THREE.Group();
  pivot.add(p);
  if (!alongX) pivot.rotation.y = Math.PI / 2;
  const holder = new THREE.Group();
  const spin = new THREE.Group();
  spin.add(pivot);
  spin.position.y = size.y / 2;
  holder.add(spin);
  return { holder, spin, r: size.y / 2 };
}

/**
 * Lane obstacles from the scanned kit, keeping each vehicle's rule: taxi, car and rider can be
 * jumped (rolling logs, tumbling rocks), auto and bus can't (big boulders).
 */
export function natureObstacle(world: Wild, vehicle: string): { obj: THREE.Group; anim?: (t: number, o: THREE.Object3D) => void } | null {
  if (!NATURE) return null;
  const roll = (p: THREE.Group | null, speed: number, alongX = true) => {
    if (!p) return null;
    const { holder, spin } = roller(p, alongX);
    const phase = Math.random() * 6;
    return { obj: holder, anim: (t: number) => void (spin.rotation.x = -(t + phase) * speed) };
  };
  // Every obstacle fits its own lane (2.4 m) and is as round as the scans allow, so it looks as
  // solid as it is: nothing spills into a lane you can run through.
  const rock = (names: string[], tall: number, wide: number) => {
    const all = names.flatMap((n) => (NATURE!.models[n] ?? []).map((v, i) => ({ n, i, s: v.size })));
    if (!all.length) return null;
    const lop = (s: THREE.Vector3) => Math.max(s.x, s.y, s.z) / Math.min(s.x, s.y, s.z);
    all.sort((a, b) => lop(a.s) - lop(b.s));
    const c = all[(Math.random() * Math.min(3, all.length)) | 0];
    const p = piece(c.n, c.i, 1)!;
    p.scale.set(wide / c.s.x, tall / c.s.y, Math.min(tall * 1.1, wide * 1.2) / c.s.z);
    return p;
  };
  if (world === 'forest') {
    if (vehicle === 'taxi' || vehicle === 'rider') {
      const log = piece('dead_tree_trunk_02', 0, 2.25, true) ?? piece('dead_tree_trunk', 0, 2.25, true);
      if (!log) return null;
      // Lay it across the lane (its long side along x), never thinner than a proper log.
      const b = new THREE.Box3().setFromObject(log).getSize(new THREE.Vector3());
      const along = b.x >= b.z, thick = Math.max(1, 0.72 / Math.min(b.y, along ? b.z : b.x));
      log.scale.y *= thick;
      if (along) log.scale.z *= thick;
      else log.scale.x *= thick;
      return roll(log, 3.2, along);
    }
    if (vehicle === 'car') return roll(rock(['rock_moss_set_01', 'rock_moss_set_02'], 0.9, 1.5), 2.2);
    return roll(rock(['rock_moss_set_02', 'rock_moss_set_01'], vehicle === 'bus' ? 2.9 : 2.3, 2.3), vehicle === 'bus' ? 0.8 : 1.3);
  }
  if (vehicle === 'taxi' || vehicle === 'rider') return null; // tumbleweeds stay as they are
  if (vehicle === 'car') return roll(rock(['moon_rock_02', 'moon_rock_04'], 0.9, 1.5), 2.4);
  return roll(rock(['namaqualand_boulder_04', 'namaqualand_boulder_02', 'moon_rock_02', 'moon_rock_04'], vehicle === 'bus' ? 2.9 : 2.3, 2.3), vehicle === 'bus' ? 0.7 : 1.1);
}

/** Over-the-trail crossings: a fallen trunk on mossy rocks (forest), stacked boulders (desert). */
export function natureCrossing(world: Wild, roadW: number): { obj: THREE.Group; len: number; side: number } | null {
  if (!NATURE) return null;
  const g = new THREE.Group();
  if (world === 'desert' && NATURE.ground.cliff) {
    g.add(archCrossing(NATURE.ground.cliff));
    return { obj: g, len: 8, side: 3 };
  }
  const half = roadW / 2 + 5; // clear of the outside lanes
  let top = 0;
  for (const sx of [-1, 1]) {
    const names = world === 'forest' ? ['rock_moss_set_02', 'rock_moss_set_01'] : ['namaqualand_boulder_04', 'namaqualand_boulder_02'];
    const low = piece(names[0], (Math.random() * 7) | 0, world === 'forest' ? 4.2 : 4.6);
    const high = piece(names[1], (Math.random() * 6) | 0, world === 'forest' ? 2.6 : 3.2);
    if (!low || !high) return null;
    low.position.set(sx * half, -0.3, 0);
    low.rotation.y = Math.random() * 6;
    const lh = new THREE.Box3().setFromObject(low).max.y;
    high.position.set(sx * (half - 0.4), lh - 0.6, 0.2);
    high.rotation.y = Math.random() * 6;
    g.add(low, high);
    top = Math.max(top, new THREE.Box3().setFromObject(high).max.y);
  }
  const beam = piece(world === 'forest' ? 'dead_tree_trunk_02' : 'dead_quiver_trunk', 0, half * 2 + 5, world === 'forest');
  if (beam) {
    // Lay it across, its long side along x, resting on the two stacks.
    const b = new THREE.Box3().setFromObject(beam).getSize(new THREE.Vector3());
    if (world === 'desert') beam.rotation.z = Math.PI / 2;
    else if (b.z > b.x) beam.rotation.y = Math.PI / 2;
    const bb = new THREE.Box3().setFromObject(beam);
    const c = bb.getCenter(new THREE.Vector3());
    beam.position.set(-c.x, top - 0.5 - bb.min.y, -c.z);
    beam.rotation.y += 0.08;
    g.add(beam);
  }
  return { obj: g, len: 6, side: 3 };
}

/** A stage-gate post: an upright dead trunk (forest) or stacked boulders (desert). */
export function naturePost(world: Wild, h: number): THREE.Group | null {
  if (!NATURE) return null;
  const g = new THREE.Group();
  if (world === 'forest') {
    const t = piece('dead_tree_trunk_02', 0, h + 0.6, true);
    if (!t) return null;
    const b = new THREE.Box3().setFromObject(t).getSize(new THREE.Vector3());
    if (b.x >= b.z) t.rotation.z = Math.PI / 2;
    else t.rotation.x = Math.PI / 2;
    const bb = new THREE.Box3().setFromObject(t);
    const c = bb.getCenter(new THREE.Vector3());
    t.position.set(-c.x, -bb.min.y - 0.3, -c.z);
    g.add(t);
    const base = piece('rock_moss_set_01', 2, 1.1);
    if (base) g.add(base);
    return g;
  }
  let y = -0.2;
  for (let i = 0; i < 3; i++) {
    const b = piece(i % 2 ? 'namaqualand_boulder_02' : 'namaqualand_boulder_04', 0, h / 3 + 0.4);
    if (!b) return null;
    b.position.y = y;
    b.rotation.y = i * 2.1;
    b.scale.multiplyScalar(1 - i * 0.12);
    const s = new THREE.Box3().setFromObject(b).getSize(new THREE.Vector3()), k = Math.min(1, 2.5 / Math.max(s.x, s.z));
    b.scale.x *= k; // a slim stack: it must not lean into the outside lane
    b.scale.z *= k;
    g.add(b);
    y = new THREE.Box3().setFromObject(g).max.y - 0.35;
  }
  return g;
}
