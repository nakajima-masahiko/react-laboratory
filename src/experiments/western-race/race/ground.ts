/**
 * 路面。固い轍（わだち）は速く、深い砂は消耗が増え、ぬかるみは加速が鈍る。
 * 配置はレースの種から決まる。描画も、相手の判断も、同じこの配置を見る。
 */
import { smooth } from '../motion/vec';
import { GATE, LENGTH, MARGIN, POSTS, RANCH, halfWidth } from './course';
import { dice } from './random';

export type Soil = 'rut' | 'sand' | 'mud';
export const SOILS: Record<Soil, string> = { rut: '固い轍', sand: '深い砂', mud: 'ぬかるみ' };

/** コースに沿った細長い一続き。中央の位置は、道幅の割合 -1..1 で持つ */
export interface Patch { soil: Soil; from: number; to: number; at: number; /** 半分の幅（m） */ half: number }
export type Ground = readonly Patch[];

export interface Footing {
  soil: Soil | null;
  /** 速さに足す分（毎秒 m） */
  shift: number;
  /** 消耗の倍率 */
  toll: number;
  /** 加速の倍率 */
  grip: number;
}
export const FIRM: Footing = { soil: null, shift: 0, toll: 1, grip: 1 };
const EFFECT: Record<Soil, { shift: number; toll: number; grip: number }> = {
  rut: { shift: 0.22, toll: 0.94, grip: 1 },
  sand: { shift: -0.4, toll: 1.3, grip: 0.8 },
  mud: { shift: -0.3, toll: 1.05, grip: 0.4 },
};

export const centreOf = (p: Patch, x: number): number => p.at * (halfWidth(x) - MARGIN);
/** その場所が、どれだけその路面の中か 0..1。縁は少しずつ変わる */
export function depthIn(p: Patch, x: number, y: number): number {
  if (x < p.from || x > p.to) return 0;
  return smooth(p.half + 0.25, p.half - 0.25, Math.abs(y - centreOf(p, x))) * smooth(0, 3, Math.min(x - p.from, p.to - x));
}
export function footingAt(ground: Ground, x: number, y: number): Footing {
  let best: Patch | null = null;
  let depth = 0;
  for (const p of ground) {
    const d = depthIn(p, x, y);
    if (d > depth) { best = p; depth = d; }
  }
  if (!best) return FIRM;
  const e = EFFECT[best.soil];
  return { soil: depth > 0.5 ? best.soil : null, shift: e.shift * depth, toll: 1 + (e.toll - 1) * depth, grip: 1 + (e.grip - 1) * depth };
}

/** レースごとの配置。区切りごとに、轍を 1〜2 本、砂やぬかるみを 1〜2 か所置く */
export function layGround(seed: number): Ground {
  const r = dice(seed ^ 0x51f15e);
  const out: Patch[] = [];
  const free = (from: number, to: number, at: number, half: number, gap: number) => out.every((p) => {
    if (p.to + gap < from || p.from - gap > to) return true;
    const room = halfWidth(Math.max(from, p.from)) - MARGIN;
    return Math.abs(p.at - at) * room > p.half + half + 0.3;
  });
  const lay = (soil: Soil, start: number, end: number, long: [number, number], half: [number, number]) => {
    for (let i = 0; i < 12; i++) {
      const length = Math.min(end - start, long[0] + r() * (long[1] - long[0]));
      const from = start + r() * (end - start - length);
      const p: Patch = { soil, from, to: from + length, at: (r() * 2 - 1) * 0.92, half: half[0] + r() * (half[1] - half[0]) };
      if (!free(p.from, p.to, p.at, p.half, 8)) continue;
      out.push(p);
      return;
    }
  };
  // スタート直後と町の門のまわりは、位置取りだけに集中できるように空けておく
  const spans: [number, number][] = [[45, 145], [145, RANCH], [RANCH, 345], [345, 440], [440, GATE + 25], [POSTS + 28, 710], [710, LENGTH - 8]];
  for (const [from, to] of spans) {
    const street = from > GATE;
    lay('rut', from, to, [50, 95], [0.6, 0.75]);
    if (!street && r() < 0.6) lay('rut', from, to, [45, 80], [0.6, 0.75]);
    const slow: Soil = r() < 0.55 ? 'sand' : 'mud';
    lay(slow, from, to, street ? [16, 30] : [24, 50], street ? [0.8, 1.2] : [1.6, 2.8]);
    if (!street) lay(slow === 'sand' ? 'mud' : 'sand', from, to, [22, 45], [1.3, 2.4]);
  }
  return out;
}
