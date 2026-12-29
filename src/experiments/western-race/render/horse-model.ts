/**
 * 馬の体。骨格に筋肉の塊を付け、1 枚の皮に溶け合わせる。
 * クォーターホース系らしく、尻と胸を厚く、首と脚を短めにする。
 */
import * as THREE from 'three';
import { BONE, CORONET, FACE_BONE, HEAD_BONE, bindHorse, bonesOf } from '../motion/horse';
import type { HorsePose } from '../motion/horse';
import type { RunState } from '../motion/gait';
import { TAU, add, at, clamp, curve, local, mix, mixV, norm, place, scale, smooth, sub, turn } from '../motion/vec';
import type { Curve, Frame, Vec3 } from '../motion/vec';
import { Armature, Strands } from './armature';
import { Shape, polygonize, skinned } from './sculpt';
import type { Paint } from './sculpt';

export interface Coat {
  body: string; dark: string; hair: string; socks: number; blaze: boolean;
  /** 脚の先と鼻先の黒み（鹿毛や河原毛）0..1 */
  points?: number;
  /** 尻の斑点、大きなまだら、銭形の柄 */
  pattern?: 'spots' | 'paint' | 'dapple';
  /** 体つき。胴と首の厚み、たてがみと尾の長さの倍率。骨の長さは共通 */
  girth?: number; mane?: number; tail?: number;
}
export const COATS: Record<string, Coat> = {
  'red-mesa': { body: '#8c4a2a', dark: '#5b2b18', hair: '#7a3b20', socks: 2, blaze: true },
  dusty: { body: '#b98f58', dark: '#6d5233', hair: '#231a14', socks: 0, blaze: false, points: 1, girth: 1.045 },
  starfall: { body: '#7a4a35', dark: '#46291f', hair: '#3a241b', socks: 0, blaze: true, pattern: 'spots', girth: 0.97, mane: 0.62, tail: 0.8 },
  'paint-sky': { body: '#7d4527', dark: '#4c2917', hair: '#6b4a35', socks: 4, blaze: true, pattern: 'paint', girth: 1.02 },
  coyote: { body: '#6e4023', dark: '#2f1c12', hair: '#17110d', socks: 0, blaze: false, points: 1, girth: 1.03, mane: 1.4, tail: 1.12 },
  midnight: { body: '#262327', dark: '#121013', hair: '#0f0d0e', socks: 1, blaze: false, points: 0.1, girth: 0.9, mane: 0.85 },
  honey: { body: '#c8924a', dark: '#94642f', hair: '#eadcbd', socks: 2, blaze: true, mane: 1.2, tail: 1.08 },
  ironside: { body: '#8d8a88', dark: '#4c4a4c', hair: '#c9c4bc', socks: 0, blaze: false, points: 0.6, pattern: 'dapple', girth: 1.03, mane: 1.3, tail: 1.1 },
};
export const RED_MESA = COATS['red-mesa'];

const linear = (hex: string): Vec3 => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

// --- 胴の断面: 前後の位置 f ごとの、背の高さ・腹の高さ・横の厚み ---
const TOP: Curve = [[-0.95, 1.12], [-0.9, 1.25], [-0.82, 1.355], [-0.7, 1.435], [-0.55, 1.485], [-0.4, 1.482], [-0.25, 1.45], [-0.1, 1.432], [0.04, 1.443], [0.16, 1.49], [0.25, 1.512], [0.36, 1.49], [0.48, 1.42], [0.58, 1.31], [0.66, 1.18]];
const BOTTOM: Curve = [[-0.95, 1.08], [-0.9, 1.04], [-0.8, 0.99], [-0.65, 0.95], [-0.5, 0.92], [-0.35, 0.875], [-0.15, 0.82], [0.05, 0.79], [0.22, 0.785], [0.36, 0.81], [0.48, 0.87], [0.58, 0.96], [0.66, 1.1]];
const WIDE: Curve = [[-0.95, 0.02], [-0.9, 0.09], [-0.8, 0.165], [-0.65, 0.235], [-0.5, 0.262], [-0.35, 0.262], [-0.15, 0.284], [0.02, 0.288], [0.16, 0.265], [0.3, 0.235], [0.44, 0.205], [0.56, 0.15], [0.66, 0.03]];
/** 折れ線の角をならして、表にしておく */
const FROM = -0.86;
const STEP = 0.01;
const even = (c: Curve): ((f: number) => number) => {
  const table = Array.from({ length: 142 }, (_, i) => {
    let [sum, total] = [0, 0];
    for (let k = -14; k <= 14; k++) {
      const w = Math.exp(-((k / 6.5) ** 2));
      sum += w * curve(c, FROM + (i + k) * STEP);
      total += w;
    }
    return sum / total;
  });
  return (f) => {
    const u = clamp((f - FROM) / STEP, 0, 140);
    const i = Math.floor(u);
    return mix(table[i], table[i + 1], u - i);
  };
};
const [topOf, bottomOf, wideOf] = [even(TOP), even(BOTTOM), even(WIDE)];

function barrel(x: number, y: number, z: number): number {
  const f = clamp(-z, -0.84, 0.5);
  const [top, bottom] = [topOf(f), bottomOf(f)];
  const b = (top - bottom) / 2;
  const t = (y - (top + bottom) / 2) / b;
  // き甲は薄く、腹は丸い
  const slim = 1 - 0.34 * smooth(0.0, 0.26, f) * smooth(0.1, 1, t) - 0.12 * smooth(0.4, 1, t);
  const a = wideOf(f) * slim;
  const k = Math.hypot(x / a, t);
  const side = k < 0.05 ? -Math.min(a, b) : (k * (k - 1)) / Math.hypot(x / a / a, t / b);
  return Math.hypot(Math.max(0, side), (-z - f) * 1.7) * 0.8 + Math.min(0, side);
}

/** 頭の枠の中の点。u は頭頂から鼻先へ、w は額の側へ */
const headAt = (h: Frame, u: number, w: number, x = 0): Vec3 => place(h, [x, -u, -w]);

function horseShape(p: HorsePose): Shape {
  const s = new Shape(true);
  s.add(barrel, 0, 0.05, [0, 1.15, 0.15], 1.05);

  // 首: 横に薄く、上の縁が立つ。根元ほど太い
  const [n0, n1, n2] = p.neck;
  const h = p.head;
  const N = [n0.o, n1.o, n2.o, h.o];
  s.rod(0, add(N[0], at(-0.1, -0.02)), add(N[0], at(0.05, 0.0)), 0.235, 0.215, 0.1, 0.62);
  s.rod(3, add(N[0], at(0, -0.01)), N[1], 0.212, 0.172, 0.07, 0.56);
  s.rod(4, N[1], N[2], 0.172, 0.14, 0.05, 0.54);
  s.rod(5, N[2], place(n2, [0, -BONE.neck[2] * 0.86, 0.012]), 0.145, 0.132, 0.05, 0.56);
  s.rod(0, at(0.47, 1.1, 0.03), mixV(N[0], N[1], 0.75), 0.15, 0.13, 0.09, 0.66);
  // 気管のふくらみと首すじの筋肉
  s.rod(4, place(n0, [0.045, -0.02, -0.06]), place(n2, [0.03, -0.12, -0.02]), 0.1, 0.07, 0.05, 0.6);

  // 頭
  const H = HEAD_BONE;
  s.ball(H, headAt(h, 0.085, 0.0), [0.074, 0.115, 0.085], 0.06, h);
  s.ball(H, headAt(h, 0.17, -0.085, 0.032), [0.044, 0.118, 0.098], 0.045, h);
  s.rod(H, headAt(h, 0.12, 0.035), headAt(h, 0.5, 0.012), 0.064, 0.041, 0.05, 0.92);
  s.rod(H, headAt(h, 0.24, -0.088, 0.018), headAt(h, 0.49, -0.052, 0.008), 0.043, 0.03, 0.045);
  s.rod(H, headAt(h, 0.21, 0.01, 0.052), headAt(h, 0.34, -0.012, 0.045), 0.024, 0.014, 0.03);
  s.ball(H, headAt(h, 0.545, -0.008), [0.05, 0.052, 0.052], 0.04, h);
  s.ball(H, headAt(h, 0.562, 0.016, 0.031), [0.021, 0.03, 0.027], 0.02, h);
  s.ball(H, headAt(h, 0.53, -0.058), [0.028, 0.034, 0.02], 0.022, h);
  // 目のまわりの骨、鼻の穴、口
  s.ball(H, headAt(h, 0.168, 0.04, 0.066), [0.019, 0.036, 0.024], 0.022, h);
  const cut = (u: number, w: number, x: number, r: Vec3, k: number) => {
    const c = headAt(h, u, w, x);
    const probe = new Shape().ball(0, c, r, 0.01, h);
    s.carve(probe.at, k, c, Math.max(...r));
  };
  cut(0.182, 0.03, 0.09, [0.018, 0.021, 0.014], 0.012);
  cut(0.572, 0.02, 0.05, [0.014, 0.017, 0.011], 0.01);
  cut(0.55, -0.038, 0.04, [0.024, 0.05, 0.0035], 0.006);
  // 耳
  const ear = (u: number, w: number, x: number) => headAt(h, u, w, x);
  s.rod(H, ear(0.0, 0.045, 0.045), ear(-0.075, 0.105, 0.058), 0.026, 0.024, 0.02);
  s.rod(H, ear(-0.075, 0.105, 0.058), ear(-0.135, 0.15, 0.05), 0.024, 0.005, 0.012);
  {
    const [a, b] = [ear(-0.03, 0.105, 0.066), ear(-0.115, 0.158, 0.056)];
    const probe = new Shape().rod(0, a, b, 0.018, 0.006, 0.01);
    s.carve(probe.at, 0.008, mixV(a, b, 0.5), 0.08);
  }

  // --- 後ろ脚（右） ---
  const hind = p.legs[1].joints;
  const [hip, stifle, hock, fet, cor] = hind;
  const out = (v: Vec3, f: number, up: number, x = 0): Vec3 => add(v, at(f, up, x));
  const HB = 12;
  s.ball(2, out(hip, 0.02, 0.17, -0.02), [0.13, 0.17, 0.27], 0.09);
  s.rod(HB, out(hip, -0.08, 0.02, -0.005), out(stifle, -0.045, 0.02, 0.0), 0.2, 0.125, 0.08, 0.6);
  s.rod(HB, out(hip, -0.225, 0.05, -0.05), out(mixV(stifle, hock, 0.4), -0.05, 0.05, 0), 0.15, 0.088, 0.09, 0.66);
  s.ball(HB, out(stifle, 0.012, 0.0, 0), [0.056, 0.072, 0.064], 0.05);
  s.rod(HB + 1, stifle, mixV(stifle, hock, 0.55), 0.098, 0.074, 0.05, 0.72);
  s.rod(HB + 1, mixV(stifle, hock, 0.5), hock, 0.07, 0.041, 0.04, 0.78);
  // 飛節の角とアキレス腱
  const heel = place(p.legs[1].bones[2], [0, 0.055, 0.062]);
  s.rod(HB + 1, mixV(stifle, hock, 0.45), heel, 0.034, 0.015, 0.035);
  s.ball(HB + 2, out(hock, 0.004, -0.012), [0.036, 0.058, 0.044], 0.03);
  s.rod(HB + 2, heel, mixV(hock, fet, 0.16), 0.021, 0.025, 0.025);
  lowerLeg(s, HB + 2, hock, fet, cor, p.legs[1].bones, 0.0295);
  // ひばら
  s.rod(1, at(-0.3, 0.98, 0.1), out(stifle, 0.0, 0.06, -0.04), 0.06, 0.05, 0.09);

  // --- 前脚（右） ---
  const [blade, shoulder, elbow, knee, ffet, fcor] = p.legs[3].joints;
  const FB = 23;
  s.rod(FB, out(blade, -0.02, -0.05, -0.035), out(shoulder, -0.03, 0.02, 0.005), 0.1, 0.105, 0.07, 0.62);
  s.rod(FB + 1, out(blade, -0.07, -0.2, 0.03), out(elbow, -0.03, 0.02, 0.008), 0.105, 0.07, 0.06, 0.66);
  s.ball(FB + 1, out(shoulder, -0.025, 0.0, 0.0), [0.08, 0.11, 0.09], 0.08);
  s.ball(0, at(0.485, 1.03, 0.085), [0.1, 0.15, 0.11], 0.09);
  s.rod(FB + 1, out(shoulder, 0.01, -0.06, -0.05), out(elbow, 0.05, 0.0, -0.045), 0.09, 0.07, 0.06);
  s.rod(FB + 2, elbow, mixV(elbow, knee, 0.45), 0.083, 0.062, 0.05, 0.8);
  s.rod(FB + 2, mixV(elbow, knee, 0.4), knee, 0.062, 0.037, 0.04, 0.86);
  s.ball(FB + 2, out(mixV(elbow, knee, 0.24), 0.03, 0, 0.012), [0.046, 0.11, 0.046], 0.04);
  s.ball(FB + 3, out(knee, 0.004, -0.005), [0.038, 0.052, 0.04], 0.025);
  s.ball(FB + 3, out(knee, -0.03, -0.004), [0.02, 0.03, 0.018], 0.02);
  lowerLeg(s, FB + 3, knee, ffet, fcor, p.legs[3].bones, 0.0265);

  // 尾の付け根
  s.rod(2, at(-0.8, 1.33), at(-0.9, 1.25), 0.045, 0.03, 0.08);
  return s;
}

/** 管骨・腱・球節・つなぎ・蹄。前後で共通 */
function lowerLeg(s: Shape, bone: number, top: Vec3, fetlock: Vec3, coronet: Vec3, bones: Frame[], r: number): void {
  const [cannon, , hoof] = bones.slice(-3);
  const back = (t: number, d: number): Vec3 => add(mixV(top, fetlock, t), scale(cannon.z, d));
  s.rod(bone, mixV(top, fetlock, 0.06), fetlock, r, r * 0.96, 0.02, 0.92);
  s.rod(bone, back(0.12, 0.03), back(0.94, 0.027), 0.0155, 0.016, 0.014);
  s.ball(bone, back(1, 0.006), [0.032, 0.036, 0.036], 0.02);
  s.ball(bone + 1, back(1.03, 0.032), [0.018, 0.02, 0.018], 0.018);
  s.rod(bone + 1, mixV(fetlock, coronet, 0.1), coronet, 0.0285, 0.036, 0.02, 0.98);
  s.add(hoofField(hoof), bone + 2, 0.006, hoof.o, 0.12);
}
/** 蹄: 下へ広がる円すい。前の面が傾き、底は平ら */
const hoofField = (h: Frame) => (x: number, y: number, z: number): number => {
  const up = (y - h.o[1]) + CORONET.up;
  const f = -(z - h.o[2]) - CORONET.back;
  const t = clamp(up / CORONET.up, 0, 1.1);
  const r = mix(0.062, 0.043, t);
  const c = mix(-0.062, -0.055, t);
  const d = Math.hypot((x - h.o[0]) * 1.06, (f - c) * 0.98) - r;
  return Math.max(d * 0.95, -up, up - 0.078);
};

const SOFT = (b: number): number => {
  if (b < 3) return 0.045;
  if (b < 7) return b === HEAD_BONE ? 0.022 : 0.04;
  const leg = b < 17 ? (b - 7) % 5 : (b - 17) % 6 - 1;
  return [0.034, 0.022, 0.012, 0.009, 0.004][Math.max(0, leg)];
};
/** 右の骨を左の骨へ */
const leftBone = (b: number): number => (b >= 23 ? b - 6 : b >= 12 && b < 17 ? b - 5 : b);

/** 形を作る姿勢での頭の枠 */
const HEAD = bindHorse().head;
/** 形を作る姿勢の点を、頭の枠で見る。u は頭頂から鼻先へ、w は額の側へ */
export const onHead = (p: Vec3): { u: number; w: number } => {
  const l = local(HEAD, p);
  return { u: -l[1], w: -l[2] };
};
/** 頭に付く分を、耳とくちびるの骨へ分ける */
function weighFace(w: Map<number, number>, x: number, y: number, z: number): void {
  const all = w.get(HEAD_BONE) ?? 0;
  if (all <= 0) return;
  const { u, w: up } = onHead([x, y, z]);
  const shares: [bone: number, k: number][] = [
    [x < 0 ? 0 : 1, smooth(0.012, -0.03, u) * smooth(0.03, 0.055, up) * smooth(0.02, 0.034, Math.abs(x))],
    [2, smooth(0.5, 0.565, u) * smooth(-0.044, -0.03, up)],
    [3, smooth(0.47, 0.525, u) * smooth(-0.038, -0.052, up)],
  ];
  for (const [bone, k] of shares) if (k > 0) {
    w.set(FACE_BONE + bone, all * k);
    w.set(HEAD_BONE, (w.get(HEAD_BONE) ?? 0) - all * k);
  }
}

function weigh(w: Map<number, number>, x: number, y: number, z: number): void {
  const f = -z;
  const middle = smooth(0, 0.07, Math.abs(x));
  const barrelWeight = w.get(0) ?? 0;
  for (const [b, v] of [...w]) {
    if (b < 7) continue;
    // 体の真ん中では、左右の脚に引っ張られないようにする
    w.delete(b);
    w.set(x < 0 ? leftBone(b) : b, v * middle);
  }
  if (barrelWeight > 0) {
    const front = smooth(-0.36, -0.06, f);
    const rear = smooth(-0.26, -0.56, f);
    w.set(0, barrelWeight * front);
    w.set(1, (w.get(1) ?? 0) + barrelWeight * Math.max(0, 1 - front - rear));
    w.set(2, (w.get(2) ?? 0) + barrelWeight * rear);
  }
  if (w.size === 0) w.set(0, 1);
  weighFace(w, x, y, z);
}

/** 毎回同じになる、なめらかなむら -1..1 */
export const mottle = (x: number, y: number, z: number): number =>
  (Math.sin(x * 7.1 + 3 * Math.sin(y * 4.3 + z * 2.1)) + Math.sin(y * 9.7 + 2 * Math.sin(z * 5.9)) + Math.sin(z * 8.3 + 2.4 * Math.sin(x * 6.7 + y * 3.1))) / 3;

function paintCoat(coat: Coat, p: HorsePose): Paint {
  const [body, dark, hoof, white, nose] = [linear(coat.body), linear(coat.dark), linear('#3b332c'), linear('#e9dfd0'), linear('#4a2a20')];
  const [black, points] = [linear('#15100d'), coat.points ?? 0];
  const h = p.head;
  return (x, y, z, _nx, ny, nz) => {
    let c = mixV(body, dark, clamp(0.16 + 0.12 * mottle(x, y, z), 0, 1));
    // 腹と脚の内側は明るく、脚の先は暗い
    c = mixV(c, scale(body, 1.35), 0.35 * smooth(0.1, -0.9, ny) * smooth(0.6, 0.9, y));
    c = mixV(c, dark, 0.55 * smooth(0.62, 0.3, y));
    const f = -z;
    if (coat.pattern === 'spots') {
      // アパルーサ: 腰から尻が白く、その上に濃い斑点が散る
      const rump = smooth(-0.12, -0.42, f + 0.09 * mottle(x * 2, y * 2, z * 2)) * smooth(0.82, 1.08, y);
      const k = 13;
      const cell = Math.sin(x * k + 1.7 * Math.sin(z * 5)) * Math.sin(y * k + 1.3 * Math.sin(x * 6)) * Math.sin(z * k + 1.5 * Math.sin(y * 5));
      c = mixV(mixV(c, white, 0.92 * rump), dark, rump * smooth(0.3, 0.42, Math.abs(cell)));
    } else if (coat.pattern === 'paint') {
      const patch = Math.sin(z * 4.1 + 1.1 + 1.6 * Math.sin(y * 3.3)) + 0.8 * Math.sin(x * 5.2 + z * 2.2 + 2) + 0.7 * Math.sin(y * 4.7 + 0.6);
      c = mixV(c, white, smooth(0.2, 0.3, patch) * smooth(1.05, 0.9, f));
    } else if (coat.pattern === 'dapple') {
      const ring = Math.sin(x * 26 + 2 * Math.sin(y * 9)) * Math.sin(y * 26 + 2 * Math.sin(z * 9)) * Math.sin(z * 26 + 2 * Math.sin(x * 9));
      c = mixV(c, white, (0.18 + 0.4 * smooth(0.1, 0.5, Math.abs(ring))) * smooth(0.7, 1.1, y));
    }
    c = mixV(c, black, points * 0.85 * smooth(0.68, 0.42, y));
    if (f > 0.8) {
      const d = sub([x, y, z], h.o);
      const [u, w] = [-(d[0] * h.y[0] + d[1] * h.y[1] + d[2] * h.y[2]), -(d[0] * h.z[0] + d[1] * h.z[1] + d[2] * h.z[2])];
      // 耳の内側は暗い
      c = mixV(c, dark, 0.8 * smooth(0, -0.04, u) * smooth(0.02, 0.05, w) * smooth(0.25, 0.75, -nz));
      c = mixV(c, points > 0 ? black : nose, 0.75 * smooth(0.48, 0.58, u));
      if (coat.blaze) {
        const wide = curve([[0.08, 0], [0.13, 0.024], [0.2, 0.03], [0.4, 0.017], [0.5, 0.022], [0.56, 0]], u, true);
        c = mixV(c, white, smooth(0.005, -0.005, Math.abs(x + 0.004 * Math.sin(u * 30)) - wide) * smooth(0.0, 0.03, w));
      }
    }
    if (y < 0.4) {
      const leg = f < 0 ? (x < 0 ? 0 : 1) : (x < 0 ? 2 : 3);
      const sock = leg < coat.socks ? 0.24 + 0.05 * leg : 0;
      c = mixV(c, white, smooth(0.012, -0.012, y - sock - 0.012 * Math.sin(x * 160 + z * 90)));
      c = mixV(c, hoof, smooth(0.076, 0.068, y));
    }
    return c;
  };
}

/** 形と毛の細かさ */
export interface Detail {
  /** 皮のます目（m） */
  cell: number;
  mane: number; lock: number; maneRows: number;
  tail: number; tailRows: number;
  /** 毛の束の太さの倍率と、束の断面の角の数 */
  wide: number; around: number;
}
export const FINE: Detail = { cell: 0.0115, mane: 104, lock: 7, maneRows: 6, tail: 46, tailRows: 10, wide: 1, around: 5 };
/** レース中の自分の馬。観察の画面より少し粗い */
export const RACING: Detail = { ...FINE, cell: 0.014 };
/** 相手の馬。離れて見るので、粗い形にする */
export const LITE: Detail = { cell: 0.034, mane: 26, lock: 3, maneRows: 4, tail: 13, tailRows: 6, wide: 2.1, around: 3 };

/** 胴と首の左右の厚みだけを変える。頭と脚の先はそのまま */
export const widened = (x: number, y: number, z: number, girth: number): number => {
  const f = -z;
  const barrel = smooth(-0.42, -0.28, f) * smooth(0.18, 0.06, f);
  return x * (1 + (girth - 1) * smooth(0.95, 0.75, f) * Math.max(barrel, smooth(0.72, 1, y)));
};
/** 馬に合わせて作り直す面。base は元の形、paint は色の塗り方 */
interface Piece { g: THREE.BufferGeometry; base: Float32Array; paint?: (coat: Coat, silk: string) => Paint }

export class HorseModel {
  readonly armature: Armature;
  readonly bind: HorsePose;
  readonly shape: Shape;
  readonly body: THREE.SkinnedMesh;
  readonly hair: Strands[];
  readonly eyes: THREE.Mesh[] = [];
  /** 毛のもつれ 0..1 と、虫を払うような尾の振り 0..1。レースでは使わない */
  ruffle = 0;
  swish = 0;
  private readonly roots: { t: number; p: Vec3[]; k: number }[];
  private readonly detail: Detail;
  private readonly pieces: Piece[] = [];
  /** 胴の骨に固定した馬具 */
  private readonly tack: THREE.Object3D[] = [];
  private coat: Coat;

  /** like を渡すと、その馬と同じ形を使い回す。馬具を付けた後に fit で毛色と体つきを決める */
  constructor(coat: Coat, detail: Detail = FINE, like?: HorseModel) {
    this.detail = detail;
    this.coat = coat;
    this.bind = bindHorse();
    this.shape = like?.shape ?? horseShape(this.bind);
    this.armature = new Armature(bonesOf(this.bind));
    const skin = like?.body.material as THREE.Material | undefined ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 });
    this.body = this.armature.skin(like ? copied(like.body.geometry)
      : skinned(polygonize(this.shape.at, [-0.46, -0.02, -1.95], [0.46, 2.12, 1.02], detail.cell, true), this.shape, SOFT, paintCoat(coat, this.bind), weigh), skin);

    this.pieces.push({ g: this.body.geometry, base: baseOf(this.body.geometry), paint: (c) => paintCoat(c, this.bind) });

    // 目
    const eye = new THREE.MeshStandardMaterial({ color: '#120a07', roughness: 0.08 });
    for (const side of [-1, 1]) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0205, detail === FINE ? 20 : 7, detail === FINE ? 14 : 5), eye);
      ball.position.set(0.0655 * side, -0.18, -0.031);
      this.armature.fix(HEAD_BONE, ball);
      this.eyes.push(ball);
    }

    const hairMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
    this.hair = [new Strands(detail.mane, detail.maneRows, hairMat, tint(coat, 3), detail.around), new Strands(detail.tail, detail.tailRows, hairMat, tint(coat, 91), detail.around)];
    this.armature.group.add(...this.hair.map((h) => h.mesh));
    this.roots = this.maneRoots();
  }

  /** 皮といっしょに伸び縮みする物を着せる */
  wear(g: THREE.BufferGeometry, material: THREE.Material): void {
    const [p, n] = [g.attributes.position.array, g.attributes.normal.array];
    const surface = { position: new Float32Array(p), normal: new Float32Array(n), index: Uint32Array.from({ length: p.length / 3 }, (_, i) => i) };
    this.cover(skinned(surface, this.shape, SOFT, undefined, weigh), material);
  }
  /** 体の厚みに合わせて形の変わる物を着せる */
  cover(g: THREE.BufferGeometry, material: THREE.Material, paint?: (silk: string) => Paint): void {
    this.pieces.push({ g, base: baseOf(g), paint: paint && ((_, silk) => paint(silk)) });
    this.armature.skin(g, material);
  }
  /** 指が触れた所を調べるための、粗い皮。形も骨の重みも本物の皮と同じ */
  feeler(cell: number): THREE.BufferGeometry {
    return skinned(polygonize(this.shape.at, [-0.46, -0.02, -1.95], [0.46, 2.12, 1.02], cell, true), this.shape, SOFT, undefined, weigh);
  }
  /** 手入れの具合 0..1 で、毛のつやを変える */
  gloss(shine: number): void {
    (this.body.material as THREE.MeshStandardMaterial).roughness = mix(0.57, 0.4, shine);
  }
  /** 胴に固定する馬具を付ける */
  strap(mesh: THREE.Mesh): void {
    this.tack.push(mesh);
    this.armature.fix(0, mesh);
  }

  /** 毛色、体つき、敷物の色を変える。骨も、つなぐ位置も変わらない */
  fit(coat: Coat, silk: string): void {
    this.coat = coat;
    const girth = coat.girth ?? 1;
    for (const { g, base, paint } of this.pieces) {
      const n = base.length / 3;
      const p = own(g, 'position', n);
      for (let i = 0; i < n; i++) p.setXYZ(i, widened(base[i * 3], base[i * 3 + 1], base[i * 3 + 2], girth), base[i * 3 + 1], base[i * 3 + 2]);
      if (!paint) continue;
      const [q, c, shade] = [g.getAttribute('normal'), own(g, 'color', n), paint(coat, silk)];
      for (let i = 0; i < n; i++) c.setXYZ(i, ...shade(base[i * 3], base[i * 3 + 1], base[i * 3 + 2], q.getX(i), q.getY(i), q.getZ(i)));
    }
    this.tack.forEach((m) => { m.scale.x = girth; });
    this.hair[0].recolor(tint(coat, 3));
    this.hair[1].recolor(tint(coat, 91));
  }

  /** 首すじの上の縁に、たてがみの根元を並べる。隣り合う首の骨 2 本から位置を決める */
  private maneRoots(): { t: number; p: Vec3[]; k: number }[] {
    const { neck, head } = this.bind;
    const { mane, lock: fringe } = this.detail;
    const line = [neck[0].o, neck[1].o, neck[2].o, head.o];
    return Array.from({ length: mane }, (_, i) => {
      // 最後の何本かは前髪
      const lock = i >= mane - fringe;
      const t = lock ? 3 : 0.12 + 2.86 * (i / (mane - fringe - 1));
      const j = Math.min(2, Math.floor(t));
      const c = lock ? headAt(head, 0.06, 0) : mixV(line[j], line[j + 1], t - j);
      const up = lock ? scale(norm(add(head.z, scale(head.y, -0.75))), -1) : neck[j].z;
      let r = lock ? 0.2 : 0.4;
      const dir = lock ? up : dirUp(up);
      for (let n = 0; n < 40; n++) r -= this.shape.at(c[0], c[1] + dir[1] * r, c[2] + dir[2] * r) * 0.8;
      const p = add(c, scale(dir, r - 0.012));
      const frames = lock ? [head, head] : [neck[j], j < 2 ? neck[j + 1] : head];
      return { t, p: frames.map((f) => local(f, p)), k: lock ? 0 : smooth(0.35, 1, t - j) * 0.5 };
    });
  }

  update(p: HorsePose, s: RunState): void {
    this.armature.update(bonesOf(p));
    this.flow(p, s);
  }

  /** たてがみと尾。完歩の拍に少し遅れて波が先へ伝わる */
  private flow(p: HorsePose, s: RunState): void {
    const wind = smooth(1, 15, s.v);
    const beat = smooth(0.3, 3, s.v);
    const [mane, tail] = this.hair;
    const { maneRows, tail: tails, tailRows, wide } = this.detail;
    const pitch = Math.atan2(-p.trunk.z[1], p.trunk.z[2]);
    this.roots.forEach((r, i) => {
      const j = Math.min(2, Math.floor(r.t));
      const lock = r.t === 3;
      const [a, b] = lock ? [p.head, p.head] : [p.neck[j], j < 2 ? p.neck[j + 1] : p.head];
      const root = mixV(place(a, r.p[0]), place(b, r.p[1]), r.k);
      const up = lock ? turn(p.head, norm([0, 0.3, -1])) : a.z;
      const n = noise(i);
      const side = lock ? p.head.x : a.x;
      const length = lock ? 0.17 + 0.05 * n : (0.17 + 0.13 * noise(i + 50)) * (this.coat.mane ?? 1) * mix(1, 0.95, wind) * smooth(-0.3, 0.5, r.t);
      const wave = Math.sin(TAU * (s.phase - 0.22 - 0.05 * r.t));
      const line: Vec3[] = [root];
      const lie = lock ? (n - 0.5) * 0.9 : 0.5 + 0.5 * n;
      for (let k = 1; k < maneRows; k++) {
        const t = k / (maneRows - 1);
        const flick = beat * (0.35 * Math.sin(TAU * (s.phase - 0.25 - 0.3 * t - 0.06 * r.t) + n * 2.2) * t);
        // 立っているときは右へ垂れ、速いほど後ろへなびく
        const rest: Vec3 = lock ? add(turn(p.head, [0, -0.9, -0.25]), scale(side, lie * 0.5)) : add(add(scale(up, 0.9 * t - 0.45), scale(side, (0.8 * lie + 0.35) * (1 - 0.55 * t))), [0, -1.1 * t, 0]);
        const blown: Vec3 = add([0, 0.1 + 0.55 * noise(i + 77) * (1 - 0.6 * t) + 0.26 * wave * beat + flick, 1], add(scale(up, 0.35 * (1 - t)), scale(side, (lie - 0.55) * 0.7)));
        const d = norm(mixV(norm(rest), norm(blown), wind * (lock ? 0.8 : 0.9)));
        if (this.ruffle > 0) {
          // もつれた毛は、束ごとにばらばらの向きへ曲がる
          const mess = this.ruffle * 0.75;
          d[0] += mess * Math.sin(i * 7.3 + t * 5 * (0.6 + n));
          d[1] += mess * 0.5 * Math.sin(i * 3.1 + t * 7);
          d[2] += mess * Math.sin(i * 5.7 + t * 4);
        }
        line.push(add(line[k - 1], scale(d, length / (maneRows - 1))));
      }
      mane.set(i, line, lock ? up : norm(add(side, [0, 0.3, 0])), (t) => 0.019 * wide * (1 - 0.9 * t * t), (t) => 0.008 * (1 - 0.7 * t));
    });
    mane.commit();

    const dock = place(p.pelvis, local(this.bind.pelvis, at(-0.885, 1.265)));
    // 立っているときは、ゆっくり振り、ときどき大きく払う
    const flick = Math.max(0, Math.sin(s.t * 0.83) - 0.72) / 0.28;
    const idle = (1 - beat) * (0.16 * Math.sin(s.t * 1.1) + 0.75 * flick * Math.sin(s.t * 5.2) + 0.95 * this.swish * Math.sin(s.t * 6.4));
    // 走りの向かい風のむら。完歩とずれた周期で、同じ形が繰り返されないようにする
    const gust = 0.6 * Math.sin(s.t * 2.9) + 0.4 * Math.sin(s.t * 4.7 + 1.3);
    const lift = Math.sin(TAU * (s.phase - 0.12)) * beat;
    for (let i = 0; i < tails; i++) {
      const [n, m] = [noise(i + 200), noise(i + 400)];
      const ring = (i / tails) * TAU * 3;
      const spread = 0.018 + 0.014 * m;
      const line: Vec3[] = [add(dock, [Math.cos(ring) * spread, Math.sin(ring) * spread, 0.0])];
      const length = (0.7 + 0.32 * n) * (this.coat.tail ?? 1);
      // 束ごとに少しずつ遅れて揺れ、先でほどけて広がる
      const lag = 0.16 * (m - 0.5);
      const fan = Math.cos(ring) * 0.2 + (m - 0.5) * 0.3 + this.ruffle * 0.5 * Math.sin(i * 4.1);
      for (let k = 1; k < tailRows; k++) {
        const t = k / (tailRows - 1);
        // 根元で起きた波が、大きくなりながら先へ伝わる
        const ripple = beat * 0.44 * Math.sin(TAU * (s.phase - 0.12 - 0.62 * t - lag));
        const snake = beat * (0.5 * Math.sin(Math.PI * s.phase - 4.2 * t - 5 * lag) + 0.24 * gust);
        // 根元は尾の骨で持ち上がり、先ほど重さで垂れる
        const angle = mix(mix(1.0, 0.06, smooth(0, 0.35, t)), mix(1.95, 1.42, t), wind) + ripple * mix(0.3, 1, t) + lift * 0.12 * wind - pitch;
        // 曲がるときは、体の外側へ振れる
        const sway = (idle + snake - 5 * s.lean) * mix(0.25, 1, t) + fan * t * (1 + 0.35 * lift);
        line.push(add(line[k - 1], scale(norm([sway, -Math.cos(angle), Math.sin(angle)]), length / (tailRows - 1))));
      }
      tail.set(i, line, [Math.cos(ring), 0.2, Math.sin(ring)], (t) => wide * 0.032 * Math.sin(Math.PI * (0.22 + 0.72 * t)) + 0.003, (t) => 0.014 * (1 - 0.7 * t));
    }
    tail.commit();
  }
}
const tint = (coat: Coat, seed: number) => {
  const base = linear(coat.hair);
  return (s: number, t: number): Vec3 => scale(base, (0.62 + 0.55 * noise(s + seed)) * mix(0.8, 1.25, t));
};
const baseOf = (g: THREE.BufferGeometry) => Float32Array.from(g.getAttribute('position').array);
/** 形と骨の重みを使い回す写し。位置と色は fit で自分のものを持つ */
function copied(from: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(name, from.getAttribute(name));
  g.setIndex(from.getIndex());
  return g;
}
/** 書き換えてよい、その面だけの頂点の値 */
function own(g: THREE.BufferGeometry, name: 'position' | 'color', n: number): THREE.BufferAttribute {
  const old = g.getAttribute(name) as THREE.BufferAttribute | undefined;
  if (old && old.usage === THREE.DynamicDrawUsage) { old.needsUpdate = true; return old; }
  const mine = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute(name, mine);
  return mine;
}
const dirUp = (d: Vec3): Vec3 => (d[1] < 0 ? scale(d, -1) : d);
export const noise = (i: number): number => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
