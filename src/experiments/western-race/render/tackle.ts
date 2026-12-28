/** 馬具。鞍の敷物と革のすそは、馬の体の形をそのまま外へふくらませて作るので、体に沿う */
import * as THREE from 'three';
import { BIT, HEAD_BONE } from '../motion/horse';
import type { HorsePose } from '../motion/horse';
import { seatHeight } from '../motion/tack';
import type { RiderPose } from '../motion/rider';
import { add, at, clamp, curve, mix, mixV, norm, place, scale, smooth, sub } from '../motion/vec';
import type { Frame, Vec3 } from '../motion/vec';
import { Strands, matrixOf, shadowed, strapAround, toBone } from './armature';
import type { Coat, HorseModel } from './horse-model';
import { Shape, polygonize, rigid, skinned } from './sculpt';
import type { Field, Surface } from './sculpt';

const leather = (color: string, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, roughness });

const softMax = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};

/** 同じ形の馬どうしで、起こした面を使い回す */
const made = new WeakMap<Shape, Map<string, Surface>>();
function shared(shape: Shape, key: string, make: () => Surface): Surface {
  const all = made.get(shape) ?? new Map<string, Surface>();
  made.set(shape, all);
  const s = all.get(key) ?? make();
  all.set(key, s);
  return { position: s.position.slice(), normal: s.normal.slice(), index: s.index };
}

/** 鞍を付け、馬の毛色と体つきに合わせる。形は一度だけ作り、胴の骨に固定する */
export function saddleUp(horse: HorseModel, coat: Coat, silk: string, coarse = 1): void {
  const { trunk, head } = horse.bind;
  const body = horse.shape.at;
  const base = trunk.o[1];

  // --- 敷物と、革のすそ ---
  const pad = (thick: number, f0: number, f1: number, low: number, round: number): Field => (x, y, z) => {
    const f = -z;
    const [cf, hf] = [(f0 + f1) / 2, (f1 - f0) / 2];
    // 横から見た角丸の四角
    const a = Math.abs(f - cf) - hf + round;
    const b = low - y + round;
    const box = Math.hypot(Math.max(0, a), Math.max(0, b)) + Math.min(0, Math.max(a, b)) - round;
    const d = body(x, y, z);
    return softMax(Math.max(d - thick, -0.012 - d), box, 0.016);
  };
  const cut = (name: string, field: Field, lo: Vec3, hi: Vec3, cell: number) => shared(horse.shape, `${name}${coarse}`, () => polygonize(field, lo, hi, cell * coarse, true));
  const cloth = cut('cloth', pad(0.02, -0.42, 0.21, 1.1, 0.05), [-0.4, 1.02, -0.3], [0.4, 1.62, 0.5], 0.009);
  const weave = (silk: string) => (_x: number, y: number, z: number): Vec3 => {
    const f = -z;
    const edge = Math.min(f + 0.42, 0.21 - f, y - 1.1);
    const c = new THREE.Color(edge < 0.028 ? '#e0c9a0' : edge < 0.066 ? '#2f3b4a' : silk);
    return [c.r, c.g, c.b];
  };
  const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  // 敷物は背中の皮といっしょに動く
  const blanket = skinned(cloth, horse.shape, () => 0.05, undefined, (w, _x, _y, z) => {
    w.clear();
    const front = smooth(-0.36, -0.06, -z);
    w.set(0, Math.max(front, 0.55));
    w.set(1, 1 - Math.max(front, 0.55));
  });
  horse.cover(blanket, fabric, weave);

  const tan = leather('#7a4523', 0.48);
  const darkTan = leather('#5c3118', 0.5);
  const fixed = (s: Surface, m: THREE.Material) => horse.strap(new THREE.Mesh(toBone(rigid(s), trunk), m));
  fixed(cut('skirt', pad(0.034, -0.33, 0.14, 1.2, 0.09), [-0.4, 1.12, -0.24], [0.4, 1.62, 0.42], 0.0095), tan);

  // --- 座る面、前橋、後橋 ---
  const seat = new Shape(true);
  const saddle: Field = (x, y, z) => {
    const f = -z;
    const top = base + seatHeight(clamp(f, -0.27, 0.1)) + 0.42 * x * x * smooth(0.1, -0.2, f) - 1.5 * x * x * smooth(-0.24, -0.05, f);
    const wide = curve([[-0.33, 0.1], [-0.26, 0.19], [-0.12, 0.175], [0.02, 0.13], [0.12, 0.12]], f, true);
    // わきは下へ広がって、革のすそへ流れ込む
    const flank = (x - wide - 0.55 * Math.max(0, top - y)) * 0.8;
    const hug = body(x, y, z) - mix(0.042, 0.4, smooth(1.4, 1.52, y));
    return softMax(softMax((y - top) * 0.9, softMax(flank, hug, 0.02), 0.03), Math.max(-0.285 - f, f - 0.12, 1.24 - y), 0.02);
  };
  seat.add(saddle, 0, 0.02, at(-0.08, 1.47), 0.4);
  // 後橋の立ち上がり
  const back = norm(at(-0.42, 1));
  seat.ball(0, at(-0.262, base + 0.355), [0.178, 0.098, 0.024], 0.04, { x: [1, 0, 0], y: back, z: [0, -back[2], back[1]] });
  // 前橋と角（ホーン）
  seat.rod(0, at(0.115, base + 0.33, 0.12), at(0.13, base + 0.4, 0.03), 0.034, 0.036, 0.04);
  seat.rod(0, at(0.13, base + 0.4), at(0.155, base + 0.475), 0.03, 0.016, 0.03);
  seat.ball(0, at(0.158, base + 0.487), [0.029, 0.011, 0.029], 0.008);
  fixed(cut('seat', seat.at, [-0.36, 1.2, -0.24], [0.36, 1.74, 0.36], 0.008), tan);

  // --- 腹帯と胸がい、頭絡 ---
  const strap = (bone: number, frame: Frame, g: THREE.BufferGeometry, m = darkTan) => {
    const mesh = new THREE.Mesh(toBone(g, frame), m);
    if (bone === 0) horse.strap(mesh); else horse.armature.fix(bone, mesh);
  };
  strap(0, trunk, strapAround(body, at(0.1, 1.12), [1, 0, 0], [0, 1, 0], 0.036, 0.007, Math.PI - 0.2, 2 * Math.PI + 0.2));
  strap(0, trunk, strapAround(body, at(-0.2, 1.12), [1, 0, 0], [0, 1, 0], 0.022, 0.006, Math.PI - 0.2, 2 * Math.PI + 0.2));
  // 胸がいは肩の動きに押されるので、皮と同じ重みで動かす
  horse.wear(strapAround(body, at(0.1, 1.2), [1, 0, 0], norm(at(1, -0.12)), 0.017, 0.012, 0.02, Math.PI - 0.02, 0.75), darkTan);

  const H = (u: number, w: number): Vec3 => place(head, [0, -u, -w]);
  const across: Vec3 = [1, 0, 0];
  const line = (a: Vec3, b: Vec3) => ({ c: mixV(a, b, 0.5), v: norm(sub(b, a)) });
  const ring = (a: Vec3, b: Vec3, half: number, from = 0, to = Math.PI * 2) => {
    const { c, v } = line(a, b);
    strap(HEAD_BONE, head, strapAround(body, c, across, v, half, 0.004, from, to, 0.16));
  };
  ring(H(0.31, -0.1), H(0.33, 0.06), 0.009);
  ring(H(0.075, -0.1), H(0.075, 0.05), 0.008, -0.5, Math.PI + 0.5);
  // 頬革: 頭頂からはみまで、頭の横の面に沿わせる
  for (const side of [-1, 1]) {
    const pts = Array.from({ length: 12 }, (_, i) => {
      const t = i / 11;
      const c = H(mix(0.06, -BIT(1)[1], t), mix(0.03, -BIT(1)[2], t) + 0.02 * Math.sin(t * 3));
      let r = 0.14;
      for (let k = 0; k < 40; k++) r -= body(c[0] + r, c[1], c[2]) * 0.8;
      return new THREE.Vector3(...add(c, [side * (r + 0.004), 0, 0]));
    });
    strap(HEAD_BONE, head, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), coarse > 2 ? 7 : 24, 0.0055, coarse > 2 ? 3 : 5));
    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0038, coarse > 2 ? 3 : 8, coarse > 2 ? 8 : 22), new THREE.MeshStandardMaterial({ color: '#b9b2a4', metalness: 0.85, roughness: 0.32 }));
    ringMesh.rotation.y = Math.PI / 2;
    ringMesh.position.set(...BIT(side));
    horse.armature.fix(HEAD_BONE, ringMesh);
  }
  horse.fit(coat, silk);
}

/** 騎手とつながる動く馬具: あぶみ、あぶみ革、手綱 */
export class Links {
  readonly group = new THREE.Group();
  private readonly stirrups: THREE.Group[];
  private readonly fenders: Strands;
  private readonly reins: Strands;

  constructor() {
    const wood = new THREE.MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.65 });
    const hide = new THREE.MeshStandardMaterial({ color: '#6a3b1e', roughness: 0.52 });
    this.stirrups = [-1, 1].map(() => {
      const g = new THREE.Group();
      // 木を曲げたあぶみ。原点が踏み面の上
      const bow = new THREE.CatmullRomCurve3([[-0.062, -0.012], [-0.066, 0.05], [-0.045, 0.115], [0, 0.135], [0.045, 0.115], [0.066, 0.05], [0.062, -0.012]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
      const arch = new THREE.Mesh(new THREE.TubeGeometry(bow, 30, 0.009, 7), wood);
      arch.scale.z = 3;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.016, 0.07), wood);
      tread.position.y = -0.008;
      g.add(arch, tread);
      g.matrixAutoUpdate = false;
      shadowed(g);
      this.group.add(g);
      return g;
    });
    this.fenders = new Strands(2, 8, hide, undefined, 8);
    this.reins = new Strands(3, 14, new THREE.MeshStandardMaterial({ color: '#3d2413', roughness: 0.6 }), undefined, 5);
    this.group.add(this.fenders.mesh, this.reins.mesh);
  }

  update(horse: HorsePose, rider: RiderPose): void {
    [0, 1].forEach((i) => {
      const s = rider.stirrup[i];
      matrixOf(s, this.stirrups[i].matrix);
      this.stirrups[i].matrixWorldNeedsUpdate = true;
      const top = rider.hanger[i];
      const end = add(s.o, scale(s.y, 0.13));
      const out = (i === 0 ? -1 : 1) * 0.02;
      const line = Array.from({ length: 8 }, (_, k) => {
        const t = k / 7;
        return add(mixV(top, end, t), scale(horse.trunk.x, out * Math.sin(Math.PI * t)));
      });
      this.fenders.set(i, line, s.x, (t) => mix(0.05, 0.085, Math.sin(Math.PI * Math.min(1, t * 1.15))) * (1 - 0.55 * smooth(0.75, 1, t)), () => 0.005);
    });
    this.fenders.commit();
    // 手綱: はみから手までは張り、手から先はたるんで首の横へ垂れる
    [0, 1].forEach((i) => {
      const [a, b] = [horse.bit[i], rider.hand[i].o];
      this.reins.set(i, Array.from({ length: 14 }, (_, k) => {
        const t = k / 13;
        return add(mixV(a, b, t), [0, -0.012 * Math.sin(Math.PI * t), 0]);
      }), horse.trunk.x, () => 0.0075, () => 0.003);
    });
    const [l, r] = [rider.hand[0].o, rider.hand[1].o];
    this.reins.set(2, Array.from({ length: 14 }, (_, k) => {
      const t = k / 13;
      const a = Math.sin(Math.PI * t);
      return add(mixV(l, r, t), [0.13 * Math.sin(Math.PI * t) ** 2, -0.19 * a ** 0.7, 0.05 * a]);
    }), [0, 0, 1], () => 0.0075, () => 0.003);
    this.reins.commit();
  }
}
