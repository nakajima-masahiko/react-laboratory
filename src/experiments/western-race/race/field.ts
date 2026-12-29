/**
 * 何頭もで走るレースの計算。描画にも DOM にも依存しない。
 *
 * 1 頭ずつの走りは race.ts のまま、まわりの馬・路面・風よけの影響だけをここで求めて渡す。
 * 状態は書き換えず、同じ種と同じ操作なら、いつも同じレースになる。
 */
import { clamp, smooth } from '../motion/vec';
import { LENGTH, MARGIN, halfWidth } from './course';
import { FIRM, footingAt, layGround } from './ground';
import type { Ground } from './ground';
import { HORSES } from './horses';
import type { Horse } from './horses';
import { JOCKEYS, LOCALS } from './jockeys';
import type { Jockey } from './jockeys';
import { mounted, tuned } from './pair';
import type { Pair } from './pair';
import { dice } from './random';
import { act, gateIn, progress, step, stopped } from './race';
import type { Act, Around, Hold, RaceState } from './race';
import { decide, mindOf } from './rival';
import type { Mind } from './rival';

/** 馬の体の長さ（鼻先から尻まで）と、並んで走れる間隔（騎手の足どうしが当たらない幅） */
export const BODY = 3.05;
export const ABREAST = 1.05;
/** 風よけになる、前の馬までのすき間（m） */
const WAKE = 8;

/** horse は、その騎手が乗ったときの能力。mind がない馬は、人が乗る */
export interface Entry { horse: Horse; jockey: Jockey; state: RaceState; mind: Mind | null }
export interface Field { seed: number; ground: Ground; entries: readonly Entry[] }

export interface FieldPlan {
  seed: number;
  /** 人が乗る組。null なら 8 頭とも自動で走る */
  player: Pair | null;
  /** 1 頭だけで、ならした道を走る */
  solo?: boolean;
  /** 人が乗る馬の、調整の仕上がり 0..1 */
  form?: number;
}
function shuffle<T>(all: T[], r: () => number): T[] {
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}
/** 人が乗る馬は、いつも entries の先頭 */
export function lineUp({ seed, player, solo = false, form = 0 }: FieldPlan): Field {
  if (solo && player) return { seed, ground: [], entries: [{ horse: mounted(player.horse, player.jockey.skill), jockey: player.jockey, state: gateIn(), mind: null }] };
  const r = dice(seed);
  const horses = player ? [player.horse, ...HORSES.filter((h) => h.id !== player.horse.id)] : [...HORSES];
  const gates = shuffle(horses.map((_, i) => i), r);
  // 残りの騎手を、残りの馬に割り当てる。組はレースごとに変わる
  const rest = shuffle([...JOCKEYS, ...LOCALS].filter((j) => j.id !== player?.jockey.id), dice(seed ^ 0x2b7e15));
  const jockeys = player ? [player.jockey, ...rest] : rest;
  const entries = horses.map((horse, i): Entry => ({
    horse: tuned(mounted(horse, jockeys[i].skill), player && i === 0 ? form : 0), jockey: jockeys[i], state: gateIn((gates[i] - (horses.length - 1) / 2) * 2.3), mind: player && i === 0 ? null : mindOf(Math.floor(r() * 2 ** 31)),
  }));
  return { seed, ground: layGround(seed), entries };
}

/** 走っている道の、馬の中心が通れる左右の限り。少し先の狭さも見る */
const roomAt = (s: RaceState, ahead: number): number => Math.min(halfWidth(s.run.x), halfWidth(s.run.x + s.run.v * ahead)) - MARGIN;
const drift = (s: RaceState): number => s.run.y + s.run.v * Math.sin(s.run.heading) * 0.28;

/** 前後に重なっていて、横へ寄ると当たる間柄か */
function beside(a: RaceState, b: RaceState): boolean {
  const dx = b.run.x - a.run.x;
  const closing = dx > 0 ? a.run.v - b.run.v : b.run.v - a.run.v;
  return Math.abs(dx) < BODY + 0.35 + Math.max(0, closing) * 0.5;
}

/** すべての馬について、まわりから受ける影響を求める */
export function surround({ ground, entries }: Field): Around[] {
  const all = entries.map((e) => e.state);
  const n = all.length;
  const out = all.map((s): Around => ({
    footing: ground.length ? footingAt(ground, s.run.x, s.run.y) : FIRM, draft: 0, lo: -Infinity, hi: Infinity, cap: Infinity, floor: 0, fret: 0, press: 0,
  }));
  if (n === 1) return out;
  // --- 前の馬: 追突しない速さと、風よけ ---
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i === j) continue;
    const [a, b] = [all[i], all[j]];
    const dx = b.run.x - a.run.x;
    if (dx <= 0 || dx > 40) continue;
    const dy = Math.abs(b.run.y - a.run.y);
    const space = dx - BODY;
    // 止まるときは、前の馬が先へ抜けてから止まり、後ろの馬が場所をあける
    if (b.finish !== null && space < 0.5 && dy < ABREAST + 0.35) out[j].floor = 3.5;
    const near = Math.min(dy, Math.abs(drift(b) - drift(a)));
    if (near < ABREAST - 0.06) {
      // 前後に重なったまま横が狭いときは、後ろの馬がゆずる
      // 前の馬がゴールして止まりかけているときは、その手前で止まれる速さまで落とす
      const room = 4.4 * (space - 0.3);
      const most = space > 0.3 ? (b.finish === null ? b.run.v + Math.sqrt(room) : Math.sqrt(b.run.v ** 2 + room)) : space > -0.6 ? b.run.v - 0.8 : b.run.v - 0.5 * smooth(0.3, 1.2, dx);
      out[i].cap = Math.min(out[i].cap, Math.max(0, most));
    }
    if (space < WAKE && a.run.v > 9) {
      const shade = smooth(1.5, 0.5, dy) * smooth(WAKE, 2, space) * smooth(-1, 0.2, space);
      out[i].draft = Math.max(out[i].draft, shade);
    }
    if (dy < ABREAST && space < 3 && a.finish === null && b.run.v < a.run.v + 0.4) out[i].fret = Math.max(out[i].fret, smooth(3, 0.8, space));
  }
  // --- 横の馬: 左右の限り。柵からの列なりも数え、先で並びきれなければ後ろの馬が下がる ---
  const order = all.map((_, i) => i).sort((p, q) => all[p].run.y - all[q].run.y || p - q);
  const [low, high] = [all.map((s) => -roomAt(s, 2.2)), all.map((s) => roomAt(s, 2.2))];
  for (let k = 0; k < n; k++) for (let m = 0; m < k; m++) {
    const [l, r] = [order[m], order[k]];
    if (beside(all[l], all[r])) low[r] = Math.max(low[r], low[l] + ABREAST);
  }
  for (let k = n - 1; k >= 0; k--) for (let m = n - 1; m > k; m--) {
    const [l, r] = [order[k], order[m]];
    if (beside(all[l], all[r])) high[l] = Math.min(high[l], high[r] - ABREAST);
  }
  for (let i = 0; i < n; i++) {
    const a = out[i];
    let last = i;
    let slowest = all[i].run.v;
    let [leftSide, rightSide] = [0, 0];
    for (let j = 0; j < n; j++) {
      if (j === i || !beside(all[i], all[j])) continue;
      const [me, other] = [all[i].run, all[j].run];
      if (other.y > me.y || (other.y === me.y && j > i)) a.hi = Math.min(a.hi, drift(all[j]) - ABREAST);
      else a.lo = Math.max(a.lo, drift(all[j]) + ABREAST);
      if (other.x < all[last].run.x) last = j;
      slowest = Math.min(slowest, other.v);
      const tight = smooth(2.1, 1.3, Math.abs(other.y - me.y)) * smooth(BODY + 1, BODY - 0.5, Math.abs(other.x - me.x));
      if (other.y > me.y) rightSide = Math.max(rightSide, tight); else leftSide = Math.max(leftSide, tight);
    }
    a.press = 0.35 * Math.max(leftSide, rightSide) + 0.65 * Math.min(leftSide, rightSide);
    if (low[i] > high[i] && all[last].run.v > 8) out[last].cap = Math.min(out[last].cap, slowest - 1.6);
    else {
      a.lo = Math.max(a.lo, Math.min(low[i], all[i].run.y + 0.6));
      a.hi = Math.min(a.hi, Math.max(high[i], all[i].run.y - 0.6));
    }
  }
  return out;
}

/** 避けきれずに触れたときは、互いに少しだけ押し離す。蹄は地面に残り、体だけが動く */
function part(all: RaceState[]): RaceState[] {
  const push = all.map(() => 0);
  let any = false;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const [a, b] = [all[i].run, all[j].run];
    if (Math.abs(a.x - b.x) > BODY - 0.1) continue;
    const dy = b.y - a.y;
    const over = ABREAST - 0.12 - Math.abs(dy);
    if (over <= 0) continue;
    const way = dy >= 0 ? 1 : -1;
    push[i] -= way * over * 0.05;
    push[j] += way * over * 0.05;
    any = true;
  }
  if (!any) return all;
  return all.map((s, i) => {
    if (push[i] === 0) return s;
    const room = halfWidth(s.run.x) - MARGIN;
    const y = clamp(s.run.y + clamp(push[i], -0.006, 0.006), Math.min(-room, s.run.y), Math.max(room, s.run.y));
    return { ...s, run: { ...s.run, y } };
  });
}

/** 1 刻み進める。hold は人の操作 */
export function stepField(field: Field, hold: Hold): Field {
  const around = surround(field);
  const moved = field.entries.map((e, i): Entry => {
    if (!e.mind) return { ...e, state: step(e.state, hold, e.horse, around[i]) };
    const { mind, state, hold: h } = decide(field, i, e.mind, around[i]);
    return { ...e, mind, state: step(state, h, e.horse, around[i]) };
  });
  const apart = part(moved.map((e) => e.state));
  return { ...field, entries: moved.map((e, i) => (apart[i] === e.state ? e : { ...e, state: apart[i] })) };
}
export function actField(field: Field, a: Act): Field {
  return { ...field, entries: field.entries.map((e) => (e.mind ? e : { ...e, state: act(e.state, a, e.horse) })) };
}

/** 着順。ゴールした馬は時計で、走っている馬は鼻先の位置で比べる。entries の番号を返す */
export function standings({ entries }: Field): number[] {
  const key = (s: RaceState) => (s.finish === null ? LENGTH - Math.min(progress(s), LENGTH - 1e-6) : s.finish - 1e6);
  return entries.map((_, i) => i).sort((p, q) => key(entries[p].state) - key(entries[q].state));
}
export const placeOf = (field: Field, i: number): number => standings(field).indexOf(i) + 1;
export const allHome = ({ entries }: Field): boolean => entries.every((e) => e.state.finish !== null);
export const allStopped = ({ entries }: Field): boolean => entries.every((e) => stopped(e.state));

export interface Way { /** 前をふさがれている */ blocked: boolean; /** 抜け出せる側。-1 左、1 右、0 なし */ open: -1 | 0 | 1 }
/** 前がつまっているか、どちらへ出れば抜けられるか */
export function wayOut({ entries }: Field, i: number): Way {
  const me = entries[i].state;
  const { x, y, v } = me.run;
  const others = entries.filter((_, j) => j !== i).map((e) => e.state.run);
  const blocked = me.finish === null && v > 8 && others.some((o) => o.x > x && o.x - x < BODY + 4 && Math.abs(o.y - y) < ABREAST && o.v < v + 0.5);
  if (!blocked) return { blocked, open: 0 };
  const room = Math.min(halfWidth(x), halfWidth(x + 25)) - MARGIN;
  // 近い側から順に、横も前も空いている進路を探す
  for (const off of [1.2, 1.7, 2.3, 3]) for (const side of [1, -1] as const) {
    const to = y + side * off;
    if (Math.abs(to) > room) continue;
    const path = others.every((o) => {
      const between = side > 0 ? o.y > y + 0.3 && o.y < to + ABREAST : o.y < y - 0.3 && o.y > to - ABREAST;
      return !(between && o.x > x - BODY - 0.4 && o.x < x + BODY + 6);
    });
    if (path) return { blocked, open: side };
  }
  return { blocked, open: 0 };
}
