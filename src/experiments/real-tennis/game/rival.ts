/**
 * 相手の考え方。強さ（反応・正確さ）とは別に、何を好み、どこに立つかを決める。
 *
 * 見てよいのは、コート上の 2 人の位置と速さ、自分がどれだけ苦しい体勢か、これまでの配球だけ。
 * 押された入力や、まだ打たれていない球は見ない。
 */
import type { ShotType } from './fighter';

export type RivalStyle = 'power' | 'counter';

interface Traits {
  /** 打球とサーブの速さ、走る速さ（強さの値に掛ける） */
  pace: number; legs: number;
  /** ベースラインの構える位置（ネットからの距離） */
  stand: number;
  /** 相手を走らせること、ミスを避けること、立て直す時間を作ることの重み */
  attack: number; caution: number; patience: number;
  /** 強打のときのため */
  swing: number;
  /** 前に出て早く打とうとする強さ（planHit の hurry） */
  hurry: number;
  /** 踏み出しの鋭さ (m/s^2)。体が大きいほど鈍い */
  agility: number;
  /** 回転の多さ。速さと合わさって、受ける側には重い球になる */
  spin: number;
  /** 短く落とす打ち方をためらう大きさ */
  shy: number;
  /** 打球の乱れやすさ */
  wild: number;
}
export const STYLES: Record<RivalStyle, Traits> = {
  // 大柄。前に立って、早く重い球を打つ。踏み出しが鈍く、強打の後は戻りが遅い。左右に走らされることと、低い球が苦手
  power: { pace: 1.03, legs: 0.95, stand: 12, attack: 1.5, caution: 0.7, patience: 0.35, swing: 1, hurry: 1.5, wild: 1.05, agility: 11, spin: 1.2, shy: 0.6 },
  // 小柄で足が速い。球は軽いが、後ろで拾って粘る。前へ落とされることが苦手
  counter: { pace: 0.92, legs: 1.07, stand: 13, attack: 1, caution: 1.7, patience: 1.1, swing: 0.35, hurry: 0.35, wild: 0.76, agility: 17, spin: 0.85, shy: 0.3 },
};

/** 左右の狙い -1..1 と、打ち方と、振りの強さ */
export interface Choice { shot: ShotType; x: number; power: number; /** 浅く角度をつけて、コートの外へ追い出す */ angle: boolean }

export interface RivalView {
  /** 選手の位置（打つ人から見て右が +x）、ネットからの距離、横の速さ */
  foe: { x: number; depth: number; vx: number };
  /** 自分の位置 */
  me: { x: number; depth: number };
  /** 体勢の苦しさ。0 = 余裕、1 以上 = やっと届く */
  strain: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** 打ち方ごとの、落ちる深さと、おおよその水平の速さ (m/s) */
const FLIGHT: Record<ShotType, { depth: number; speed: number }> = {
  drive: { depth: 9.4, speed: 23 }, slice: { depth: 9.4, speed: 17 }, drop: { depth: 2.4, speed: 9.5 }, lob: { depth: 10.2, speed: 9.5 },
};
/** ドライブの候補。振りの強さと、角度をつけるか */
const DRIVES = (swing: number, wide: boolean): (readonly [number, boolean])[] =>
  [[0.2, false], [swing, false], ...(wide ? [[swing * 0.6, true] as const] : [])];
/** 人が走れる速さの見積もり */
const FOE_SPEED = 5.4;

/** 候補を比べて 1 つ選ぶ。noise は判断のぶれ（強いほど小さい） */
export function chooseShot(view: RivalView, style: RivalStyle, noise: number, random: () => number): Choice {
  const t = STYLES[style];
  let best: Choice = { shot: 'drive', x: 0, power: 0.3, angle: false };
  let top = -Infinity;
  for (const shot of ['drive', 'slice', 'drop', 'lob'] as const) {
    for (const x of [-0.88, -0.5, 0, 0.5, 0.88]) {
      for (const [power, angle] of shot === 'drive' ? DRIVES(t.swing, Math.abs(x) > 0.8) : [[0.4, false] as const]) {
        const { depth: usual, speed } = FLIGHT[shot];
        const depth = angle ? 7.2 : usual;
        const at = x * 3.45;
        const pace = speed * (shot === 'drive' ? 0.86 + 0.3 * power : 1);
        const time = Math.hypot(at - view.me.x, depth + view.me.depth) / pace;
        // 弾んだ後は外へ流れるので、少し先で打つことになる
        const run = Math.hypot(at * (angle ? 1.5 : 1.15) - (view.foe.x + view.foe.vx * 0.3), Math.max(0, shot === 'drop' ? view.foe.depth - depth - 1.6 : (view.foe.depth < 6.5 ? 0 : 0.4)));
        // ロブは、前に出ている人の頭上だけを抜ける
        const over = shot === 'lob' ? (view.foe.depth < 6.5 ? 0.95 : -0.25) : 0;
        const pass = shot !== 'lob' && view.foe.depth < 6.5 ? (Math.abs(at - view.foe.x) > 1.8 ? 0.25 : -0.35) : 0;
        const pressure = clamp(run / FOE_SPEED - time - 0.05, -0.8, 0.5) + over + pass;
        const effort = view.strain * (shot === 'drive' ? 1 : shot === 'drop' ? 1.4 : 0.5) + 0.35 * power * power + (shot === 'drop' ? 0.12 : 0) + (angle ? 0.12 + Math.max(0, view.me.depth - 10.5) * 0.05 : 0);
        const risk = effort * (0.45 + 0.75 * Math.abs(x)) + (shot === 'drop' && view.me.depth > 12.5 ? 0.3 : 0);
        const rest = shot === 'lob' || shot === 'slice' ? Math.min(0.6, view.strain) * time * 0.35 : 0;
        const score = t.attack * pressure - t.caution * risk + t.patience * rest - (shot === 'drop' ? t.shy : 0) + (random() - 0.5) * noise;
        if (score > top) { top = score; best = { shot, x, power, angle }; }
      }
    }
  }
  return best;
}

/** 選手の配球の癖。同じ所へ続けるほど、先に寄って待たれる */
export class Habits {
  private seen: { x: number; shot: ShotType }[] = [];
  add(x: number, shot: ShotType): void {
    this.seen.push({ x, shot });
    if (this.seen.length > 5) this.seen.shift();
  }
  /** lean = 寄る側 -1..1、front = 前へ寄る量 -1..1、shot = 決めてかかっている打ち方 */
  read(): { lean: number; front: number; shot: ShotType | null } {
    const n = this.seen.length;
    if (n < 3) return { lean: 0, front: 0, shot: null };
    const mean = (f: (s: { x: number; shot: ShotType }) => number) => this.seen.reduce((a, s) => a + f(s), 0) / n;
    const lean = mean((s) => (Math.abs(s.x) < 0.8 ? 0 : Math.sign(s.x)));
    const front = mean((s) => (s.shot === 'drop' ? 1 : s.shot === 'lob' ? -1 : 0));
    // 半分ずつ散らされているうちは、読めない
    const firm = (v: number) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.35) / 0.65;
    // 5 球のうち 4 球が同じ打ち方なら、次もそれだと決めてかかる
    const shot = (['drive', 'slice', 'drop', 'lob'] as const).find((k) => this.seen.filter((s) => s.shot === k).length >= Math.max(3, n - 1)) ?? null;
    return { lean: firm(lean), front: firm(front), shot };
  }
}
