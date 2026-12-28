/**
 * 騎手の体。骨格は共通で、体格・顔・髪・衣装だけを差し替える。
 * 衣装は、走っている姿勢で一着ずつ形を起こすので、膝や腰の深い曲がりでも崩れない。
 */
import * as THREE from 'three';
import { GALLOP, settled } from '../motion/gait';
import { poseHorse } from '../motion/horse';
import { BALL, poseRider } from '../motion/rider';
import type { Build, RiderPose } from '../motion/rider';
import { add, at, mix, mixV, norm, place, scale, sub } from '../motion/vec';
import type { Frame, Vec3 } from '../motion/vec';
import type { Rider } from '../riders';
import { Armature, Strands, shadowed } from './armature';
import { headParts } from './face';
import { Shape, polygonize, skinned } from './sculpt';
import type { Paint } from './sculpt';

/** 足首から親指の付け根までの前後の長さ */
const BALLF = -BALL[2];

/** 骨の並び */
export const PELVIS = 0;
const BELLY = 1;
const CHEST = 2;
const NECK = 3;
const HEAD = 4;
const ARM = (i: number) => 5 + i;
const FORE = (i: number) => 7 + i;
export const HAND = (i: number) => 9 + i;
const THIGH = (i: number) => 11 + i;
const SHIN = (i: number) => 13 + i;
const FOOT = (i: number) => 15 + i;
const bonesOf = (p: RiderPose): Frame[] => [p.pelvis, p.belly, p.chest, p.neck, p.head, ...p.upperArm, ...p.foreArm, ...p.hand, ...p.thigh, ...p.shin, ...p.foot];

const SOFT = (b: number): number => (b <= CHEST ? 0.05 : b === NECK || b === HEAD ? 0.02 : b < HAND(0) ? 0.018 : b < THIGH(0) ? 0.006 : b < FOOT(0) ? 0.022 : 0.012);

/** 襲歩で走っているときの、真ん中の姿勢 */
function riding(b: Build): RiderPose {
  const run = settled(16);
  const horse = poseHorse({ ...run, g: GALLOP }, true);
  return poseRider(b, run, horse, horse);
}

export class RiderModel {
  readonly armature: Armature;
  private readonly scarf: Strands;
  private readonly braid: Strands | null;
  private readonly head = new THREE.Group();
  /** まだ作っていない部品。重いので、小分けに進められるようにする */
  private readonly rest: (() => void)[] = [];

  /** coarse は、ます目の倍率。2 より大きいと、離れて見る相手の騎手用の粗い形になる。later なら部品は work で作る。p は形を起こす姿勢 */
  constructor(rider: Pick<Rider, 'build' | 'look'>, coarse = 1, later = false, p = riding(rider.build)) {
    const { build: b, look } = rider;
    this.armature = new Armature(bonesOf(p));
    const J = p.joints;
    const sw = b.shoulderWide;
    const hw = b.hipWide;
    const [k, slim] = [b.chest / 0.37, look.slender];

    const make = (s: Shape, color: string, cell: number, roughness = 0.88, paint?: Paint) => {
      const surface = polygonize(s.at, ...s.box(), cell * coarse);
      const c = new THREE.Color(color);
      const shade: Paint = paint ?? ((x, y, z) => {
        // 布のしわの、ごく薄い濃淡
        const w = 1 + 0.07 * Math.sin(y * 70 + 4 * Math.sin(x * 23 + z * 17)) * Math.sin(z * 31 + x * 19);
        return [c.r * w, c.g * w, c.b * w];
      });
      return this.armature.skin(skinned(surface, s, SOFT, shade), new THREE.MeshStandardMaterial({ vertexColors: true, roughness }));
    };
    const inP = (f: number, h: number, x = 0) => place(p.pelvis, at(f, h, x));
    const inC = (f: number, h: number, x = 0) => place(p.chest, at(f, h, x));

    const depth = mix(0.108, 0.098, slim) * k;
    // --- シャツ: 胸、肩、袖 ---
    this.rest.push(() => {
      const shirt = new Shape();
      shirt.ball(BELLY, place(p.belly, at(0.005, 0.02)), [hw * 1.42, 0.13 * k, depth * 0.92], 0.07, p.belly);
      shirt.ball(CHEST, inC(0.0, 0.1 * k), [sw * 0.86, 0.17 * k, depth], 0.07, p.chest);
      shirt.ball(CHEST, inC(-0.012, 0.185 * k), [sw * 0.92, 0.1 * k, depth * 0.86], 0.06, p.chest);
      if (slim > 0.5) shirt.rod(CHEST, inC(0.062, 0.115 * k, -0.062), inC(0.062, 0.115 * k, 0.062), 0.05, 0.05, 0.05);
      [0, 1].forEach((i) => {
        const [s, e, w] = [J.shoulder[i], J.elbow[i], J.wrist[i]];
        const r = mix(1.08, 0.88, slim) * k;
        shirt.rod(CHEST, inC(-0.015, 0.235 * k), s, 0.04 * r, 0.044 * r, 0.05);
        shirt.rod(ARM(i), s, e, 0.05 * r, 0.042 * r, 0.04);
        shirt.rod(FORE(i), e, mixV(e, w, 0.55), 0.045 * r, 0.043 * r, 0.015);
        shirt.rod(FORE(i), mixV(e, w, 0.55), mixV(e, w, 0.93), 0.043 * r, 0.032 * r, 0.02);
      });
      make(shirt, look.shirt, 0.0085);
    });

    // --- チョッキ: 胴だけを少し外側で包み、前を開ける ---
    this.rest.push(() => {
      const torso = new Shape();
      torso.ball(BELLY, place(p.belly, at(0.005, 0.02)), [hw * 1.42 + 0.012, 0.13 * k, depth * 0.92 + 0.012], 0.07, p.belly);
      torso.ball(CHEST, inC(0.0, 0.1 * k), [sw * 0.86 + 0.012, 0.17 * k, depth + 0.012], 0.07, p.chest);
      torso.ball(CHEST, inC(-0.012, 0.185 * k), [sw * 0.92 + 0.006, 0.1 * k + 0.008, depth * 0.86 + 0.012], 0.06, p.chest);
      if (slim > 0.5) torso.rod(CHEST, inC(0.062, 0.115 * k, -0.062), inC(0.062, 0.115 * k, 0.062), 0.062, 0.062, 0.05);
      [0, 1].forEach((i) => torso.rod(CHEST, inC(-0.015, 0.235 * k), J.shoulder[i], 0.046, 0.05, 0.05));
      const cutArm = (i: number) => {
        const s = add(J.shoulder[i], scale(p.chest.x, (i ? 1 : -1) * 0.045));
        torso.carve(new Shape().ball(0, s, [0.075, 0.1, 0.085], 0.01, p.chest).at, 0.01, s, 0.1);
      };
      cutArm(0);
      cutArm(1);
      const front = inC(0.16, 0.13 * k);
      torso.carve(new Shape().ball(0, front, [0.03 + 0.012 * (1 - slim), 0.3, 0.12], 0.01, p.chest).at, 0.008, front, 0.3);
      make(torso, look.vest, 0.0085, 0.75);
    });

    // --- ズボンと帯 ---
    this.rest.push(() => {
      const pants = new Shape();
      pants.ball(PELVIS, inP(-0.012, 0.02), [hw * 1.72, 0.115 * k, 0.115 * k], 0.06, p.pelvis);
      pants.ball(PELVIS, inP(-0.052, -0.014), [hw * 1.66, 0.084 * k, 0.094 * k], 0.05, p.pelvis);
      [0, 1].forEach((i) => {
        const [h, n, a] = [J.hipJoint[i], J.knee[i], J.ankle[i]];
        const r = mix(1, 0.93, slim) * k;
        pants.rod(THIGH(i), h, n, 0.094 * r, 0.064 * r, 0.06);
        pants.rod(SHIN(i), n, mixV(n, a, 0.4), 0.06 * r, 0.058 * r, 0.03);
        if (look.wideLegs) pants.rod(SHIN(i), mixV(n, a, 0.12), mixV(n, a, 0.52), 0.062 * r, 0.082 * r, 0.03);
      });
      make(pants, look.trousers, 0.009);
      const belt = new Shape();
      belt.ball(PELVIS, inP(0.0, 0.1 * k), [hw * 1.52 + 0.006, 0.022, depth + 0.004], 0.01, p.pelvis);
      make(belt, '#3b2415', 0.007, 0.5);
    });

    // --- 長靴 ---
    this.rest.push(() => {
      const boots = new Shape();
      [0, 1].forEach((i) => {
        const [n, a, f] = [J.knee[i], J.ankle[i], p.foot[i]];
        const q = (fw: number, up: number, x = 0) => place(f, at(fw, up, x));
        const r = mix(1, 0.92, slim) * k;
        const low = look.wideLegs ? 0.46 : 0.34;
        boots.rod(SHIN(i), mixV(n, a, low), mixV(n, a, 0.62), 0.061 * r, 0.058 * r, 0.02);
        boots.rod(SHIN(i), mixV(n, a, 0.6), a, 0.057 * r, 0.04 * r, 0.03);
        boots.rod(FOOT(i), q(0, -0.02), q(-0.028, -0.045), 0.04, 0.034, 0.03);
        boots.rod(FOOT(i), q(-0.02, -0.052), q(BALLF, -0.054), 0.032, 0.036, 0.03);
        boots.rod(FOOT(i), q(BALLF, -0.056), q(BALLF + 0.075, -0.062), 0.034, 0.02, 0.03);
        // 底を平らにして、踏み面に乗せる
        const under = (x: number, y: number, z: number) => {
          const d = sub([x, y, z], f.o);
          return (d[0] * f.y[0] + d[1] * f.y[1] + d[2] * f.y[2]) - BALL[1];
        };
        boots.carve((x, y, z) => Math.max(under(x, y, z), Math.hypot(x - f.o[0], z - f.o[2]) - 0.3), 0.004, q(0.05, -0.15), 0.32);
        boots.rod(FOOT(i), q(-0.035, -0.07), q(-0.038, -0.1), 0.029, 0.026, 0.008);
      });
      make(boots, look.boots, 0.0075, 0.42);
    });

    // --- 首と手 ---
    this.rest.push(() => {
      const skin = new Shape();
      skin.rod(NECK, place(p.neck, at(-0.005, -0.03)), place(p.neck, at(0.004, b.neck + 0.03)), 0.056 * mix(1, 0.86, slim), 0.052 * mix(1, 0.86, slim), 0.02);
      skin.rod(CHEST, inC(0.02, 0.24 * k), place(p.neck, at(0, 0.0)), 0.06, 0.055, 0.03);
      make(skin, look.skin, 0.0075, 0.6);
      const hands = new Shape();
      [0, 1].forEach((i) => {
        const f = p.hand[i];
        const sd = i ? 1 : -1;
        const q = (x: number, y: number, z: number) => place(f, [x * sd, y, z]);
        hands.rod(HAND(i), J.wrist[i], q(0.006, 0, 0.03), 0.025, 0.03, 0.02);
        hands.ball(HAND(i), q(0.012, 0, 0.012), [0.022, 0.04, 0.036], 0.015, f);
        if (coarse > 2) {
          hands.ball(HAND(i), q(0.0, 0.002, -0.008), [0.024, 0.046, 0.032], 0.015, f);
          if (look.glove) hands.rod(HAND(i), J.wrist[i], mixV(J.wrist[i], J.elbow[i], 0.24), 0.034, 0.045, 0.012);
          return;
        }
        // 手綱を握り込む四本の指と、上から押さえる親指
        for (let n = 0; n < 4; n++) {
          const y = 0.027 - n * 0.0185;
          hands.rod(HAND(i), q(0.016, y, -0.016), q(-0.012, y, -0.026), 0.0098, 0.0094, 0.004);
          hands.rod(HAND(i), q(-0.012, y, -0.026), q(-0.018, y, 0.0), 0.0092, 0.0084, 0.004);
        }
        hands.rod(HAND(i), q(0.004, 0.036, 0.022), q(-0.012, 0.042, -0.014), 0.0115, 0.0095, 0.008);
        if (look.glove) hands.rod(HAND(i), J.wrist[i], mixV(J.wrist[i], J.elbow[i], 0.24), 0.034, 0.045, 0.012);
      });
      make(hands, look.glove ?? look.skin, 0.0046, look.glove ? 0.7 : 0.6);
    });

    this.armature.fix(HEAD, this.head);
    this.rest.push(() => { this.head.add(headParts(look, coarse)); shadowed(this.head); });

    // --- スカーフと三つ編み ---
    const cloth = new THREE.Color(look.scarf);
    this.rest.push(() => {
      const knot = new Shape();
      const ring = Array.from({ length: 11 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return place(p.neck, [0.062 * Math.sin(a), 0.012 + 0.02 * Math.cos(a), -0.066 * Math.cos(a) + 0.002]);
      });
      ring.slice(1).forEach((q, i) => knot.rod(NECK, ring[i], q, 0.019, 0.019, 0.012));
      knot.ball(NECK, place(p.neck, at(0.075, -0.006)), [0.02, 0.018, 0.016], 0.012);
      make(knot, look.scarf, 0.006, 0.9);
    });
    const cm = new THREE.MeshStandardMaterial({ color: cloth, roughness: 0.9, side: THREE.DoubleSide });
    this.scarf = new Strands(2, 7, cm, undefined, 6);
    this.armature.group.add(this.scarf.mesh);
    this.braid = look.braid ? new Strands(1, 22, new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.6 }), undefined, 8) : null;
    if (this.braid) this.armature.group.add(this.braid.mesh);
    if (!later) this.complete();
  }

  /** 部品を 1 つ作る。もう残っていなければ false */
  work(): boolean {
    this.rest.shift()?.();
    return this.rest.length > 0;
  }
  complete(): void {
    while (this.work());
  }

  /** 騎手の目から見るときは、自分の顔と帽子を描かない。影には残す */
  hideHead(on: boolean): void {
    this.head.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.Material;
      m.colorWrite = !on;
      m.depthWrite = !on;
    });
  }

  /** 風になびく物 */
  get streamers(): THREE.Object3D[] {
    return this.braid ? [this.scarf.mesh, this.braid.mesh] : [this.scarf.mesh];
  }
  /** 骨だけを動かす。なびく物は動かさない */
  settle(p: RiderPose): void {
    this.armature.update(bonesOf(p));
  }

  /** wind は 0..1、beat は完歩の通し番号 */
  update(p: RiderPose, wind: number, beat: number): void {
    this.armature.update(bonesOf(p));
    const side = p.chest.x;
    const stream = (root: Vec3, n: number, length: number, hang: Vec3, lag: number, flutter: number, most = 1): Vec3[] => {
      const line = [root];
      for (let i = 1; i < n; i++) {
        const t = i / (n - 1);
        const w = Math.sin(Math.PI * 2 * (beat - lag - 0.35 * t));
        const blown: Vec3 = [flutter * 0.4 * Math.sin(Math.PI * 2 * (beat * 2 - t)) * t, 0.05 + w * flutter * t - 0.25 * t, 1];
        line.push(add(line[i - 1], scale(norm(mixV(hang, norm(blown), wind * most)), length / (n - 1))));
      }
      return line;
    };
    const tie = place(p.neck, at(0.092, -0.014));
    [-1, 1].forEach((s, i) => {
      // 風が弱いと胸へ垂れ、速いと肩の横へ流れる
      const root = add(tie, scale(side, 0.008 * s));
      const hang = norm(add(scale(p.chest.y, -1), add(scale(side, 0.35 * s), scale(p.chest.z, -0.3))));
      const line = stream(root, 7, 0.14, hang, 0.1 + 0.07 * i, 0.45, 0.42);
      const out = line.map((q, j) => add(q, add(scale(side, s * 0.07 * wind * (j / 6)), scale(p.chest.z, -0.055 * wind * Math.min(1, j / 3)))));
      this.scarf.set(i, out, p.chest.z, (t) => 0.012 + 0.026 * Math.sin(Math.PI * Math.min(1, t * 0.95)), () => 0.0035);
    });
    this.scarf.commit();
    if (this.braid) {
      const root = place(p.head, [0, 0.03, 0.082]);
      const line = stream(root, 22, 0.36, norm(add(scale(p.chest.y, -1), scale(p.chest.z, 0.12))), 0.3, 0.3).map((q, j) => add(q, scale(p.chest.z, 0.05 * Math.sin(Math.PI * Math.min(1, j / 21)))));
      this.braid.set(0, line, side, (t) => (0.0135 + 0.0045 * Math.abs(Math.sin(t * Math.PI * 8))) * (t > 0.93 ? 0.6 : 1), (t) => 0.0125 + 0.004 * Math.abs(Math.cos(t * Math.PI * 8)));
      this.braid.commit();
    }
  }
}
