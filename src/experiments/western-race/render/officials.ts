/** スタートで空砲を鳴らす人と、ゴールの判定台で旗を振り、着順を告げる人 */
import * as THREE from 'three';
import { build } from '../motion/rider';
import type { Build } from '../motion/rider';
import { EASY, OPEN, mixArm, standing } from '../motion/stand';
import type { ArmPose, StandPose } from '../motion/stand';
import { smooth } from '../motion/vec';
import { halfWidth } from '../race/course';
import type { Look } from '../riders';
import { flatten, strip } from './herd';
import { HAND, PELVIS, RiderModel } from './rider-model';
import { STAND } from './town';
import { puffMesh } from './desert';
import { noise } from './horse-model';

const STARTER: { build: Build; look: Look } = {
  build: build(1.76, 0.38),
  look: {
    skin: '#c08a66', hair: '#4a3626', lips: '#8f5a4c', iris: '#3c4a3a', shirt: '#e6dcc4', vest: '#4a5a48', scarf: '#a5352a',
    trousers: '#5e5346', boots: '#33221a', hat: '#5b4636', band: '#2a1c14', glove: null, wideLegs: false, braid: false, moustache: true, slender: 0, worn: 0.5,
  },
};
/** 町の長老格。黒い長い上着に、白いシャツと灰色の髪 */
const JUDGE: { build: Build; look: Look } = {
  build: build(1.74, 0.385),
  look: {
    skin: '#d2a07e', hair: '#b9b2a6', lips: '#96604f', iris: '#4a5a66', shirt: '#26232a', vest: '#6a2f2a', scarf: '#e9e2d0',
    trousers: '#3a3a42', boots: '#1f1712', hat: '#26211f', band: '#6a2f2a', glove: null, wideLegs: false, braid: false, moustache: true, slender: 0.1, worn: 1, crown: 1.1, brim: 0.9, curl: 0.5,
  },
};

/** 立っている人の体。部品を小分けに作り、できあがったら 1 枚の面にまとめる */
class Townsman {
  readonly group = new THREE.Group();
  ready = false;
  private readonly model: RiderModel;
  private readonly body: Build;
  private readonly props: (m: RiderModel) => void;

  constructor(who: { build: Build; look: Look }, coarse: number, props: (m: RiderModel) => void) {
    this.body = who.build;
    this.model = new RiderModel(who, coarse, true, standing(who.build, OPEN));
    this.props = props;
  }
  /** 部品を 1 つ作る。もう残っていなければ false */
  work(): boolean {
    if (this.ready) return false;
    if (this.model.work()) return true;
    const { armature, streamers } = this.model;
    this.props(this.model);
    const cloth = flatten(armature, streamers);
    strip(armature, []);
    armature.skin(cloth, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
    // まとめ終えるまでは、どこにも置かない。置き場所の分だけ形がずれるため
    this.group.add(armature.group);
    this.ready = true;
    return false;
  }
  complete(): void {
    while (this.work());
  }
  pose(p: StandPose): void {
    this.model.settle(standing(this.body, p));
  }
}
const paint = (color: string) => new THREE.MeshStandardMaterial({ color });
const block = (w: number, h: number, d: number, color: string, x: number, y: number, z: number): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paint(color));
  m.position.set(x, y, z);
  return m;
};

/** 合図の空砲。腕をまっすぐ上げて撃ち、煙が風に流れる */
const PUFFS = 16;
export class Starter {
  readonly group = new THREE.Group();
  readonly man = new Townsman(STARTER, 2.3, ({ armature }) => {
    // 銃身は腕の先へ、握りは手の中へ
    armature.fix(HAND(1), block(0.022, 0.03, 0.2, '#3b3d42', 0, 0.045, -0.13), block(0.036, 0.042, 0.06, '#54575e', 0, 0.04, -0.035), block(0.026, 0.1, 0.036, '#5a3320', 0, 0, 0.01));
  });
  private readonly smoke = puffMesh(PUFFS, '#f1e7da');
  private readonly flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), new THREE.MeshBasicMaterial({ color: '#fff0c0' }));
  private side = 1;

  constructor() {
    const box = new THREE.MeshStandardMaterial({ color: '#8a6442', roughness: 0.9 });
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 1.1), box);
    step.position.y = 0.275;
    step.receiveShadow = true;
    step.castShadow = true;
    this.man.group.position.y = 0.55;
    this.smoke.renderOrder = 8;
    this.group.add(step, this.man.group, this.smoke, this.flash);
  }
  /** 立つ所。side は道のどちら側か。走る人に近い側に立つ */
  stand(side: number): void {
    this.side = side;
    this.group.position.set(side * STARTER_AT.x, 0, -STARTER_AT.s);
    // 馬の並ぶ方を向く
    this.man.group.rotation.y = side * 2.2;
  }
  get x(): number {
    return this.side * STARTER_AT.x;
  }
  /** t は号砲からの秒 */
  update(t: number): void {
    const up = smooth(-1.9, -1.2, t) * (1 - smooth(1.6, 2.6, t));
    const kick = t > 0 ? Math.exp(-t * 9) : 0;
    const gun: ArmPose = { hand: [0.12, 0.98 - 0.16 * kick, 0.02 + 0.2 * kick], thumb: [0, 0, 1] };
    this.man.pose({ arms: [EASY(-1), mixArm(EASY(1), gun, up)], lean: 0, chin: 6 * up, breath: 0.004 * Math.sin(t * 2) });
    this.flash.visible = t >= 0 && t < 0.07;
    this.flash.position.set(0, 2.98, 0);
    this.smoke.visible = t >= 0 && t < 5;
    if (!this.smoke.visible) return;
    const { spot, fade } = this.smoke.geometry.attributes as Record<'spot' | 'fade', THREE.InstancedBufferAttribute>;
    for (let i = 0; i < PUFFS; i++) {
      const [a, b, c] = [noise(i * 3), noise(i * 3 + 1), noise(i * 3 + 2)];
      const out = 1 - Math.exp(-t * 3.4);
      spot.setXYZW(i, (a - 0.5) * 0.7 * out - 0.28 * t, 3.02 + (0.2 + 0.7 * b) * out + 0.12 * t, (c - 0.5) * 0.7 * out + 0.12 * t, 0.16 + 0.85 * out * (0.5 + 0.5 * c) + 0.2 * t);
      fade.setX(i, 0.62 * smooth(0, 0.04, t) * Math.max(0, 1 - t / (3 + 2 * a)) ** 1.6);
    }
    spot.needsUpdate = true;
    fade.needsUpdate = true;
  }
}
export const STARTER_AT = { x: halfWidth(14) + 1.2, s: 14 } as const;

/** 判定人。1 着がゴールした瞬間に旗を振り下ろし、その後で着順を告げる */
const FLAG = { cols: 9, rows: 6, long: 0.72, tall: 0.5 };
export class Judge {
  readonly group = new THREE.Group();
  readonly man = new Townsman(JUDGE, 1.5, ({ armature }) => {
    // 長い上着のすそ。前は開けておく
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.29, 0.62, 22, 3, true, Math.PI + 0.32, Math.PI * 2 - 0.64), paint('#26232a'));
    skirt.scale.z = 0.8;
    skirt.position.set(0, -0.17, 0.01);
    armature.fix(PELVIS, skirt);
    armature.fix(HAND(1), rod(0.011, 1.0, '#7b5638', 0.36));
    armature.fix(HAND(0), block(0.17, 0.23, 0.004, '#efe3c6', 0.03, 0.08, -0.05));
    armature.fix(HAND(0), ...[0, 1, 2, 3, 4].map((i) => block(0.12, 0.008, 0.002, '#5a4636', 0.03, 0.15 - i * 0.032, -0.0535)), ...[0, 1, 2, 3, 4].map((i) => block(0.12, 0.008, 0.002, '#5a4636', 0.03, 0.15 - i * 0.032, -0.0465)));
  });
  private readonly cloth: THREE.Mesh<THREE.PlaneGeometry>;
  private face = -Math.PI / 2;

  constructor() {
    const g = new THREE.PlaneGeometry(1, 1, FLAG.cols - 1, FLAG.rows - 1);
    const n = g.getAttribute('position').count;
    const [red, pale] = [new THREE.Color('#b5352a'), new THREE.Color('#f1e6cc')];
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => (Math.floor(i / FLAG.cols) < FLAG.rows / 2 ? red : pale).toArray()).flat(), 3));
    this.cloth = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    this.cloth.castShadow = true;
    this.cloth.frustumCulled = false;
    this.group.position.set(STAND.x, STAND.y, -STAND.s);
    this.group.add(this.man.group, this.cloth);
  }
  /** won は 1 着のゴールからの秒（まだなら負）。calling は着順を告げ始めてからの秒（まだなら負） */
  update(now: number, won: number, calling: number): void {
    const call = smooth(0, 0.8, calling);
    const wave = 0.16 * Math.sin(now * 3);
    // 走ってくる馬を待つ間は旗を高く上げ、1 着で振り下ろし、着順を告げるときは紙を読む
    const high: ArmPose = { hand: [0.42 + wave * 0.4, 0.84, -0.1], thumb: [0.35 + wave, 1, 0] };
    const low: ArmPose = { hand: [0.55, -0.1, -0.72], thumb: [0.35, 0.35, -1] };
    const rest: ArmPose = { hand: [0.42, -0.55, -0.35], thumb: [0.35, 1, -0.1] };
    const swing = won < 0 ? 0 : smooth(0, 0.22, won) * (0.86 + 0.14 * Math.cos(won * 9) * Math.exp(-won * 2));
    const flag = mixArm(mixArm(high, low, swing), rest, Math.max(call, smooth(1.5, 2.4, won)));
    const nod = calling > 0 ? Math.max(0, Math.sin(calling * 1.6)) : 0;
    const read: ArmPose = { hand: [-0.12 + 0.05 * Math.sin(now * 1.3), -0.16, -0.6], thumb: [0, 1, 0.3] };
    const pose: StandPose = { arms: [mixArm(EASY(-1), read, call), flag], lean: 5 * swing * (1 - call) + 2 * nod, chin: -13 * call * (1 - nod) + 4 * nod, breath: 0.005 * Math.sin(now * 2.1) };
    this.man.pose(pose);
    const to = won > 0.8 || calling > 0 ? -Math.PI / 2 - 0.35 : -Math.PI / 2 - 0.85;
    this.face += (to - this.face) * 0.06;
    this.man.group.rotation.y = this.face;
    this.wave(now, pose);
  }
  /** 旗の布。竿の上の端から、風下へなびく */
  private wave(now: number, pose: StandPose): void {
    this.cloth.visible = this.man.ready;
    const hand = standing(JUDGE.build, pose).hand[1];
    const M = new THREE.Vector3(...hand.o);
    const up = new THREE.Vector3(...hand.y);
    const turn = new THREE.Euler(0, this.face, 0);
    M.applyEuler(turn);
    up.applyEuler(turn);
    const p = this.cloth.geometry.getAttribute('position');
    // 夕風は、コースの手前へ吹く
    const wind = new THREE.Vector3(0.25, -0.12, 1).normalize();
    for (let r = 0; r < FLAG.rows; r++) for (let c = 0; c < FLAG.cols; c++) {
      const [u, v] = [c / (FLAG.cols - 1), r / (FLAG.rows - 1)];
      const w = Math.sin(now * 6.5 - u * 6 + v * 0.8) * 0.075 * u;
      const h = 0.84 - v * FLAG.tall;
      p.setXYZ(r * FLAG.cols + c, M.x + up.x * h + wind.x * u * FLAG.long + w, M.y + up.y * h + wind.y * u * FLAG.long * (1 + u) + w * 0.3, M.z + up.z * h + wind.z * u * FLAG.long * 0.95);
    }
    p.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
  }
}
/** 手の中を通る竿 */
const rod = (r: number, long: number, color: string, y: number): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, long, 7), paint(color));
  m.position.y = y;
  return m;
};
