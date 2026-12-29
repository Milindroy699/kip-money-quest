/**
 * Kip as a rigged 3D model (Meshy via Higgsfield, Mixamo skeleton) with real clips: run, runFast,
 * jump, hit, idle, cheer. Opt-in with ?kip3d=1 while it's being tested; the flipbook sprite stays
 * the default. The procedural motion layer (lean, squash, knock-back) still sits on top.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const KIP3D = new URLSearchParams(location.search).has('kip3d');

type Clip = 'run' | 'runFast' | 'jump' | 'hit' | 'idle' | 'cheer';

export class Kip3D {
  readonly root = new THREE.Group();
  ready = false;
  private body = new THREE.Group(); // lean/squash pivot at the feet
  private mixer?: THREE.AnimationMixer;
  private acts = new Map<Clip, THREE.AnimationAction>();
  private mats: THREE.MeshStandardMaterial[] = [];
  private hitT = 0;

  constructor(height: number) {
    this.root.add(this.body);
    new GLTFLoader().load(`models/kip3d.glb?v=${__BUILD__}`, (g) => {
      const m = g.scene;
      const box = new THREE.Box3().setFromObject(m);
      const s = height / (box.max.y - box.min.y);
      m.scale.setScalar(s);
      m.position.y = -box.min.y * s;
      m.rotation.y = Math.PI; // the model faces +Z; the run goes toward -Z
      m.traverse((o) => {
        const mesh = o as THREE.SkinnedMesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.frustumCulled = false; // skinned bounds don't follow the animation
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.roughness = 0.75;
        mat.metalness = 0;
        mat.userData.curved = true; // Kip stands at z≈0 where the road bend is zero
        this.mats.push(mat);
      });
      this.body.add(m);
      this.mixer = new THREE.AnimationMixer(m);
      for (const c of g.animations) {
        // In-place: drop the hips' forward/sideways travel, keep the bounce.
        for (const t of c.tracks) {
          if (t.name.endsWith('Hips.position')) {
            const v = t.values;
            for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
          }
        }
        const a = this.mixer.clipAction(c);
        a.enabled = true;
        a.setEffectiveWeight(0);
        a.play();
        this.acts.set(c.name as Clip, a);
      }
      this.ready = true;
    });
  }

  private w: Record<Clip, number> = { run: 1, runFast: 0, jump: 0, hit: 0, idle: 0, cheer: 0 };

  /**
   * speed: m/s; air: 0..1 jump progress or -1 on the ground; hit: true on the frame Kip is hit.
   */
  update(dt: number, o: { speed: number; air: number; hit: boolean; idle: boolean; hurt: boolean; flash: boolean }) {
    if (!this.mixer) return;
    if (o.hit) this.hitT = 0.55;
    this.hitT = Math.max(0, this.hitT - dt);
    const fast = THREE.MathUtils.smoothstep(o.speed, 24, 34);
    const target: Record<Clip, number> = { run: 0, runFast: 0, jump: 0, hit: 0, idle: 0, cheer: 0 };
    if (o.idle) target.idle = 1;
    else if (o.air >= 0) target.jump = 1;
    else if (this.hitT > 0) target.hit = 1;
    else { target.run = 1 - fast; target.runFast = fast; }
    const k = 1 - Math.exp(-dt * 14); // ~0.1 s cross-fades
    for (const [name, a] of this.acts) {
      this.w[name] += (target[name] - this.w[name]) * k;
      a.setEffectiveWeight(this.w[name]);
    }
    // Stride warping: the cycle speeds up with the run so feet keep pace with the ground.
    const sp = o.speed / 16;
    this.acts.get('run')?.setEffectiveTimeScale(1.25 * Math.pow(sp, 0.6));
    this.acts.get('runFast')?.setEffectiveTimeScale(1.0 * Math.pow(sp / 2, 0.6));
    const hit = this.acts.get('hit');
    if (hit) { hit.time = (0.55 - this.hitT) * 1.6; hit.setEffectiveTimeScale(0); }
    // The jump clip is driven by the game's jump progress, not by time: take-off, tuck, landing.
    const jump = this.acts.get('jump');
    if (jump) {
      jump.setEffectiveTimeScale(0);
      if (o.air >= 0) jump.time = jump.getClip().duration * (0.3 + o.air * 0.42);
    }
    this.mixer.update(dt);
    for (const m of this.mats) m.emissive.setHex(o.flash ? 0x661111 : 0x000000);
  }

  /** Procedural layer from World.kipMotion: lean, squash/stretch, knock-back. */
  pose(roll: number, sx: number, sy: number) {
    this.body.rotation.z = roll * 0.5; // a solid body reads a tilt more strongly than the flat drawing
    this.body.scale.set(sx, sy, sx);
  }
}
