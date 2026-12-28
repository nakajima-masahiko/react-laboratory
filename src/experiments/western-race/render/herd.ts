/**
 * 相手の馬と騎手。プレイヤーの馬と同じ骨の計算で走り、形だけを粗くする。
 * 1 頭を、馬・騎手・毛・手綱の数枚の面にまとめ、描く回数と三角形の数を抑える。
 */
import * as THREE from 'three';
import type { RunState } from '../motion/gait';
import { poseHorse } from '../motion/horse';
import type { HorsePose } from '../motion/horse';
import { BALL, poseRider } from '../motion/rider';
import type { Build, RiderPose } from '../motion/rider';
import { add, mix, mixV, scale, smooth } from '../motion/vec';
import { EXTRAS } from '../cast';
import type { Extra } from '../cast';
import { Armature, Strands } from './armature';
import { COATS, HorseModel, LITE } from './horse-model';
import { RiderModel } from './rider-model';
import { saddleUp } from './tackle';

/** 粗い形の、ます目の倍率 */
const TACK = 3;
const RIDER = 3.2;
const FOOT = 15;

/** 骨に付いた部品をすべて、色つきの 1 枚の面にまとめる。毛のように毎コマ形の変わる物は入れない */
function flatten(armature: Armature, skip: readonly THREE.Object3D[]): THREE.BufferGeometry {
  const [pos, nor, col, bone, weight, index]: number[][] = [[], [], [], [], [], []];
  const bones = armature.skeleton.bones;
  const P = new THREE.Vector3();
  const N = new THREE.Matrix3();
  armature.group.updateMatrixWorld(true);
  armature.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || skip.includes(o)) return;
    const g = o.geometry as THREE.BufferGeometry;
    const { color } = o.material as THREE.MeshStandardMaterial;
    const [p, n, c, si, sw] = ['position', 'normal', 'color', 'skinIndex', 'skinWeight'].map((k) => g.getAttribute(k) as THREE.BufferAttribute | undefined);
    if (!p || !n) return;
    let owner = -1;
    for (let q = o.parent; q && owner < 0; q = q.parent) owner = bones.indexOf(q as THREE.Bone);
    const base = pos.length / 3;
    N.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      P.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      pos.push(P.x, P.y, P.z);
      P.fromBufferAttribute(n, i).applyMatrix3(N).normalize();
      nor.push(P.x, P.y, P.z);
      if (c) col.push(c.getX(i) * color.r, c.getY(i) * color.g, c.getZ(i) * color.b); else col.push(color.r, color.g, color.b);
      if (si && sw) {
        bone.push(si.getX(i), si.getY(i), si.getZ(i), si.getW(i));
        weight.push(sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i));
      } else {
        bone.push(owner, 0, 0, 0);
        weight.push(1, 0, 0, 0);
      }
    }
    const idx = g.getIndex();
    for (let i = 0; i < (idx ? idx.count : p.count); i++) index.push(base + (idx ? idx.getX(i) : i));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  g.setIndex(index);
  return g;
}
/** まとめた後に残る、ばらの部品を外す */
function strip(armature: Armature, keep: readonly THREE.Object3D[]): void {
  const old: THREE.Mesh[] = [];
  armature.group.traverse((o) => { if (o instanceof THREE.Mesh && !keep.includes(o)) old.push(o); });
  old.forEach((o) => { o.removeFromParent(); o.geometry.dispose(); });
}

/** 全頭で共有する材質。solid は普段、ghost はカメラの前をふさぐとき */
interface Look { solid: THREE.Material; ghost: THREE.Material }
const look = (options: THREE.MeshStandardMaterialParameters): Look => ({
  solid: new THREE.MeshStandardMaterial(options),
  ghost: new THREE.MeshStandardMaterial({ ...options, transparent: true, opacity: 0.16 }),
});
export interface Looks { horse: Look; rider: Look; hair: Look; strap: Look }
/** 色を塗らず、影だけを落とす材質 */
export function unseen(): Looks {
  const none = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  const l: Look = { solid: none, ghost: none };
  return { horse: l, rider: l, hair: l, strap: l };
}
const looks = (): Looks => ({
  horse: look({ vertexColors: true, roughness: 0.58 }),
  rider: look({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
  hair: look({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }),
  strap: look({ color: '#54301a', roughness: 0.55 }),
});

export class Rival {
  readonly group = new THREE.Group();
  private readonly horse: HorseModel;
  private readonly rider: Armature;
  private readonly build: Build;
  private readonly lines = new Strands(4, 5, new THREE.MeshStandardMaterial(), undefined, 4);
  private readonly parts: [THREE.Mesh, Look][];
  private readonly riderBones: (p: RiderPose) => void;
  private faded = false;

  constructor(id: string, extra: Extra, mold: HorseModel, set: Looks) {
    this.build = extra.build;
    // --- 馬: 形は共通、毛色と敷物の色だけを変える ---
    this.horse = new HorseModel(COATS[id], LITE, mold);
    saddleUp(this.horse, TACK, extra.silk);
    const hair = this.horse.hair.map((h) => h.mesh);
    const hide = flatten(this.horse.armature, hair);
    strip(this.horse.armature, hair);
    const horse = this.horse.armature.skin(hide, set.horse.solid);

    // --- 騎手: あぶみは足に付ける ---
    const model = new RiderModel(extra, RIDER);
    const wood = new THREE.MeshStandardMaterial({ color: '#6b4a2c' });
    for (const i of [0, 1]) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.02, 0.07), wood);
      tread.position.set(BALL[0], BALL[1] - 0.01, BALL[2]);
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.011, 3, 7, Math.PI), wood);
      bow.scale.set(1, 1.95, 2);
      bow.position.set(BALL[0], BALL[1], BALL[2]);
      model.armature.fix(FOOT + i, tread, bow);
    }
    const flying = model.streamers;
    const cloth = flatten(model.armature, flying);
    strip(model.armature, []);
    this.rider = model.armature;
    this.riderBones = (p) => model.settle(p);
    const rider = this.rider.skin(cloth, set.rider.solid);

    this.lines.mesh.material = set.strap.solid;
    this.parts = [[horse, set.horse], [rider, set.rider], ...hair.map((m): [THREE.Mesh, Look] => [m, set.hair]), [this.lines.mesh, set.strap]];
    this.parts.forEach(([m, l]) => { m.material = l.solid; });
    this.group.add(this.horse.armature.group, this.rider.group, this.lines.mesh);
  }

  /** カメラの前をふさぐあいだは、透かして見せる */
  fade(on: boolean): void {
    if (on === this.faded) return;
    this.faded = on;
    this.parts.forEach(([m, l]) => { m.material = on ? l.ghost : l.solid; });
  }
  owns(o: THREE.Object3D): boolean {
    return this.parts.some(([m]) => m === o);
  }
  shadow(on: boolean): void {
    this.parts.forEach(([m]) => { m.castShadow = on; });
  }

  update(run: RunState): void {
    const horse = poseHorse(run);
    this.pose(run, horse, poseRider(this.build, run, horse, poseHorse(run, true)));
  }
  pose(run: RunState, horse: HorsePose, rider: RiderPose): void {
    this.horse.update(horse, run);
    this.riderBones(rider);
    this.tie(horse, rider);
  }
  /** 手綱と、あぶみ革 */
  private tie(horse: HorsePose, rider: RiderPose): void {
    for (const i of [0, 1]) {
      const [bit, hand, s] = [horse.bit[i], rider.hand[i].o, rider.stirrup[i]];
      this.lines.set(i, Array.from({ length: 5 }, (_, k) => mixV(bit, hand, k / 4)), horse.trunk.x, () => 0.011, () => 0.005);
      const [top, end] = [rider.hanger[i], add(s.o, scale(s.y, 0.12))];
      this.lines.set(2 + i, Array.from({ length: 5 }, (_, k) => mixV(top, end, k / 4)), s.x, (t) => mix(0.05, 0.085, Math.sin(Math.PI * t)) * (1 - 0.5 * smooth(0.75, 1, t)), () => 0.006);
    }
    this.lines.commit();
  }
}

/** 相手の馬を、画面を止めないように 1 頭ずつ用意する。mold は形の型 */
export async function gather(ids: readonly string[], mold: HorseModel, pause: () => Promise<void>, gone: () => boolean): Promise<Rival[]> {
  const set = looks();
  const out: Rival[] = [];
  for (const id of ids) {
    await pause();
    if (gone()) return out;
    out.push(new Rival(id, EXTRAS[id], mold, set));
  }
  return out;
}

/** 遠くの馬の足もとの影。夕日の本当の影が届かない所だけに、薄い丸を置く */
export class Contacts {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly M = new THREE.Matrix4();
  constructor(most = 8) {
    const disc = new THREE.CircleGeometry(1, 20);
    disc.rotateX(-Math.PI / 2);
    const p = disc.getAttribute('position');
    const alpha = Array.from({ length: p.count }, (_, i) => [0.2, 0.08, 0.06, i === 0 ? 0.6 : 0]).flat();
    disc.setAttribute('color', new THREE.Float32BufferAttribute(alpha, 4));
    this.mesh = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), most);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  begin(): void { this.n = 0; }
  add(x: number, z: number, heading: number, strong: number): void {
    if (strong <= 0) return;
    this.M.makeRotationY(-heading).scale(new THREE.Vector3(0.75 * strong, 1, 1.55 * strong)).setPosition(x - 0.35, 0.006, z + 0.3);
    this.mesh.setMatrixAt(this.n, this.M);
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
