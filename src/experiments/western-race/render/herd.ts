/**
 * 相手の馬と騎手。プレイヤーの馬と同じ骨の計算で走り、形だけを粗くする。
 * 1 頭を、馬・騎手・毛・手綱の数枚の面にまとめ、描く回数と三角形の数を抑える。
 * プレイヤーの組と同じ馬は、影だけを落とす型として使う。
 */
import * as THREE from 'three';
import type { RunState } from '../motion/gait';
import { poseHorse } from '../motion/horse';
import type { HorsePose } from '../motion/horse';
import { BALL, poseRider } from '../motion/rider';
import type { Build, RiderPose } from '../motion/rider';
import { add, mix, mixV, scale, smooth } from '../motion/vec';
import { HORSES } from '../race/horses';
import type { Horse } from '../race/horses';
import type { JockeyId } from '../race/jockeys';
import type { Pair } from '../race/pair';
import { EVERYONE } from '../riders';
import type { Rider } from '../riders';
import { Armature, Strands } from './armature';
import { COATS, HorseModel, LITE } from './horse-model';
import { RiderModel } from './rider-model';
import { saddleUp } from './tackle';

/** 粗い形の、ます目の倍率 */
const TACK = 3;
const RIDER = 3.2;
const FOOT = 15;

/** 骨に付いた部品をすべて、色つきの 1 枚の面にまとめる。毛のように毎コマ形の変わる物は入れない */
export function flatten(armature: Armature, skip: readonly THREE.Object3D[]): THREE.BufferGeometry {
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
export function strip(armature: Armature, keep: readonly THREE.Object3D[]): void {
  const old: THREE.Mesh[] = [];
  armature.group.traverse((o) => { if (o instanceof THREE.Mesh && !keep.includes(o)) old.push(o); });
  old.forEach((o) => { o.removeFromParent(); o.geometry.dispose(); });
}

/** 全頭で共有する材質。solid は普段、ghost はカメラの前をふさぐとき、shade は影だけを落とすとき */
type Dress = 'solid' | 'ghost' | 'shade';
type Look = Record<Dress, THREE.Material>;
const look = (options: THREE.MeshStandardMaterialParameters, shade: THREE.Material): Look => ({
  solid: new THREE.MeshStandardMaterial(options),
  ghost: new THREE.MeshStandardMaterial({ ...options, transparent: true, opacity: 0.16 }),
  shade,
});
interface Looks { horse: Look; rider: Look; hair: Look; strap: Look }
const looks = (): Looks => {
  const none = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  return {
    horse: look({ vertexColors: true, roughness: 0.58 }, none),
    rider: look({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }, none),
    hair: look({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }, none),
    strap: look({ color: '#54301a', roughness: 0.55 }, none),
  };
};

/** 粗い形の騎手。どの馬にも乗れる。あぶみは足に付ける */
class Figure {
  readonly build: Build;
  readonly mesh: THREE.SkinnedMesh;
  readonly group: THREE.Group;
  private readonly model: RiderModel;

  constructor(rider: Rider, material: THREE.Material) {
    this.build = rider.build;
    this.model = new RiderModel(rider, RIDER);
    const { armature, streamers } = this.model;
    const wood = new THREE.MeshStandardMaterial({ color: '#6b4a2c' });
    for (const i of [0, 1]) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.02, 0.07), wood);
      tread.position.set(BALL[0], BALL[1] - 0.01, BALL[2]);
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.011, 3, 7, Math.PI), wood);
      bow.scale.set(1, 1.95, 2);
      bow.position.set(BALL[0], BALL[1], BALL[2]);
      armature.fix(FOOT + i, tread, bow);
    }
    const cloth = flatten(armature, streamers);
    strip(armature, []);
    this.mesh = armature.skin(cloth, material);
    this.group = armature.group;
  }
  settle(p: RiderPose): void {
    this.model.settle(p);
  }
}

export class Rival {
  readonly group = new THREE.Group();
  private readonly horse: HorseModel;
  private figure: Figure | null = null;
  private readonly lines = new Strands(4, 5, new THREE.MeshStandardMaterial(), undefined, 4);
  private readonly parts: [THREE.Mesh, Look][];
  private readonly set: Looks;
  private dressed: Dress = 'solid';

  constructor({ id, silk }: Horse, mold: HorseModel, set: Looks) {
    this.set = set;
    // 形は共通の型から作り、毛色と体つきと敷物の色を変える
    this.horse = new HorseModel(COATS[id], LITE, mold);
    saddleUp(this.horse, COATS[id], silk, TACK);
    const hair = this.horse.hair.map((h) => h.mesh);
    const hide = flatten(this.horse.armature, hair);
    strip(this.horse.armature, hair);
    const horse = this.horse.armature.skin(hide, set.horse.solid);
    this.parts = [[horse, set.horse], ...hair.map((m): [THREE.Mesh, Look] => [m, set.hair]), [this.lines.mesh, set.strap]];
    this.parts.forEach(([m, l]) => { m.material = l.solid; });
    this.group.add(this.horse.armature.group, this.lines.mesh);
  }

  /** 騎手を乗せる。前の馬からは、自動で降りる */
  seat(figure: Figure): void {
    if (figure === this.figure && figure.group.parent === this.group) return;
    if (this.figure?.group.parent === this.group) this.group.remove(this.figure.group);
    this.figure = figure;
    this.group.add(figure.group);
    figure.mesh.material = this.set.rider[this.dressed];
  }
  /** 見せ方を変える */
  dress(as: Dress): void {
    if (as === this.dressed) return;
    this.dressed = as;
    this.parts.forEach(([m, l]) => { m.material = l[as]; });
    if (this.figure) this.figure.mesh.material = this.set.rider[as];
  }
  shadow(on: boolean): void {
    this.parts.forEach(([m]) => { m.castShadow = on; });
    if (this.figure) this.figure.mesh.castShadow = on;
  }

  update(run: RunState): void {
    if (!this.figure) return;
    const horse = poseHorse(run);
    this.pose(run, horse, poseRider(this.figure.build, run, horse, poseHorse(run, true)));
  }
  pose(run: RunState, horse: HorsePose, rider: RiderPose): void {
    this.horse.update(horse, run);
    this.figure?.settle(rider);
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

/** 粗い形の 8 頭と 8 人。組み合わせは、レースごとに乗せ替えるだけで変えられる */
export class Herd {
  readonly group = new THREE.Group();
  private readonly set = looks();
  private readonly horses = new Map<string, Rival>();
  private readonly figures = new Map<JockeyId, Figure>();

  /** 画面を止めないように 1 つずつ用意する。mold は形の型 */
  async gather(mold: HorseModel, pause: () => Promise<void>, gone: () => boolean): Promise<void> {
    for (const h of HORSES) {
      await pause();
      if (gone()) return;
      const rival = new Rival(h, mold, this.set);
      this.horses.set(h.id, rival);
      this.group.add(rival.group);
    }
    for (const r of EVERYONE) {
      await pause();
      if (gone()) return;
      this.figures.set(r.id, new Figure(r, this.set.rider.solid));
    }
  }
  /** その馬を、今の組の騎手を乗せて返す */
  of({ horse, jockey }: Pair): Rival {
    const [rival, figure] = [this.horses.get(horse.id), this.figures.get(jockey.id)];
    if (!rival || !figure) throw new Error(`用意していない組: ${horse.id} ${jockey.id}`);
    rival.seat(figure);
    return rival;
  }
  /** 全頭に同じことをする */
  each(f: (r: Rival) => void): void {
    this.horses.forEach(f);
  }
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
