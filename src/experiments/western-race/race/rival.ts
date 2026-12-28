/**
 * 相手の騎手の判断。前のすき間、路面、残りの体力から、進路と追い方を選ぶ。
 * 使えるのはプレイヤーと同じ操作（進路・追う・抑える・気合い）だけで、速さをこっそり足すことはしない。
 */
import { clamp, curve } from '../motion/vec';
import type { Curve } from '../motion/vec';
import { LENGTH, MARGIN, halfWidth } from './course';
import { ABREAST, BODY } from './field';
import type { Field } from './field';
import { depthIn } from './ground';
import type { Ground } from './ground';
import type { Style } from './horses';
import { act, beatAt, beatTime, inRhythm, progress } from './race';
import type { Around, Hold, RaceState } from './race';
import { dice, roll } from './random';

export interface Mind {
  seed: number;
  /** 目ざす進路（右への位置） */
  lane: number;
  /** 次に考え直す時刻 */
  next: number;
  /** 最後に追うかどうか決めた拍と、その拍で押すずれ（秒） */
  beat: number;
  off: number;
  /** このレースでの調子。残す体力の見積もりに足す */
  mood: number;
  /** 拍のずれの大きさ（秒） */
  shaky: number;
}
export function mindOf(seed: number): Mind {
  const r = dice(seed);
  return { seed: Math.floor(r() * 2 ** 31), lane: NaN, next: 0.1 + 0.2 * r(), beat: -1, off: 0, mood: (r() + r() - 1) * 26, shaky: 0.095 + 0.13 * r() };
}

/** 脚質ごとの、進んだ距離に対して残しておきたい体力 */
const SAVE: Record<Style, Curve> = {
  lead: [[0, 96], [150, 76], [350, 56], [500, 45], [620, 32], [800, 0]],
  stalk: [[0, 98], [150, 82], [350, 62], [500, 49], [620, 37], [800, 0]],
  late: [[0, 100], [150, 88], [350, 69], [500, 54], [630, 42], [800, 0]],
  close: [[0, 100], [150, 89], [350, 70], [500, 54], [640, 41], [800, 0]],
};

/** 進路 y の良し悪し。小さいほどよい */
function costOf(y: number, me: RaceState, others: readonly RaceState[], ground: Ground, saving: boolean, slip: number): number {
  const { x, v } = me.run;
  let cost = 0.09 * Math.abs(y - me.run.y);
  // 路面: この先の数十 m
  for (let d = 6; d < 60; d += 9) for (const p of ground) {
    const k = depthIn(p, x + d, y);
    if (k > 0) cost += k * (p.soil === 'rut' ? -0.13 : (p.soil === 'sand' ? 0.34 : 0.26) * slip) * (1 - d / 90);
  }
  for (const o of others) {
    const dx = o.run.x - x;
    const dy = Math.abs(o.run.y - y);
    // 横に並ぶ馬のいる所へは入れない。その向こう側も、すぐには行けない
    if (Math.abs(dx) < BODY + 0.8) {
      if (dy < ABREAST + 0.15) cost += 3;
      else if ((o.run.y - me.run.y) * (y - me.run.y) > 0 && Math.abs(y - me.run.y) > Math.abs(o.run.y - me.run.y)) cost += 2.2;
      else if (dy < 1.7) cost += 0.12;
    } else if (dx > 0 && dx < 26 && dy < ABREAST + 0.15) {
      const gap = dx - BODY;
      const slower = v + 0.35 - o.run.v;
      // 追いつく馬の後ろは避ける。脚をためるあいだは、ほどよい風よけになる
      cost += clamp(slower * 0.55, 0, 2) * (1 - gap / 30) + (saving ? (gap > 0.8 && gap < 6 ? -0.3 : 0) : 0.75 * (1 - gap / 26));
    }
  }
  return cost;
}

function chooseLane(field: Field, i: number, mind: Mind, saving: boolean): number {
  const { state: me, horse: { slip } } = field.entries[i];
  const others = field.entries.filter((_, j) => j !== i).map((e) => e.state);
  const { x, y, v } = me.run;
  const room = Math.min(halfWidth(x + 5), halfWidth(x + v * 2.5)) - MARGIN - 0.25;
  const near = (a: number) => clamp(a, -room, room);
  let best = near(Number.isNaN(mind.lane) ? y : mind.lane);
  // 決めた進路は、はっきり良い所が見つかるまで変えない
  let least = costOf(best, me, others, field.ground, saving, slip) - 0.16;
  for (let k = -9; k <= 9; k++) {
    const to = near(y + k * 0.6);
    const c = costOf(to, me, others, field.ground, saving, slip);
    if (c < least) { least = c; best = to; }
  }
  return best;
}

const wait: Hold = { steer: 0, rein: false };

/** 1 刻みごとに呼ぶ。操作を決め、一度だけの操作はその場で馬に伝える */
export function decide(field: Field, i: number, old: Mind, around: Around): { mind: Mind; state: RaceState; hold: Hold } {
  const { horse } = field.entries[i];
  let { state } = field.entries[i];
  if (state.finish !== null || state.t < old.next) return { mind: old, state, hold: { steer: 0, rein: state.t < old.next && old.beat < 0 && state.run.v > 0 } };
  let mind = old;
  const x = progress(state);
  const keep = curve(SAVE[horse.style], x) + mind.mood * clamp((LENGTH - x) / 300, 0, 1);
  const spare = state.stamina - keep;
  const home = x > LENGTH - 190;

  if (state.t >= mind.next + 0.3 || Number.isNaN(mind.lane)) {
    mind = { ...mind, lane: chooseLane(field, i, mind, !home), next: state.t };
  }
  const { run } = state;
  // 向きの変化は遅れて効くので、少し先の位置で合わせる
  const steer = clamp((mind.lane - run.y - run.v * Math.sin(run.heading) * 0.3) * 0.75, -1, 1);

  // --- 追う: 体力に余りがあるときだけ、拍に合わせて押す ---
  if (inRhythm(state)) {
    const now = beatAt(run);
    const ahead = Math.floor(now + 0.3);
    if (ahead > mind.beat) {
      const [a, s1] = roll(mind.seed);
      const [b, s2] = roll(s1);
      const stuck = around.cap < run.v + 0.4;
      const want = home ? state.stamina > 1.5 || x > LENGTH - 60 : spare > 0 && state.drive < 0.72 && !stuck;
      mind = { ...mind, seed: s2, beat: ahead, off: want ? (a + b - 1) * 2 * mind.shaky : NaN };
    }
    if (!Number.isNaN(mind.off) && now >= mind.beat + mind.off / beatTime(run)) {
      state = act(state, 'push', horse);
      mind = { ...mind, off: NaN };
    }
    const kick = LENGTH - 60 - 42 * state.spurs;
    if (x > kick && state.spurLeft <= 0 && state.stamina > 9 && around.cap > run.v + 0.8) state = act(state, 'spur', horse);
  }
  return { mind, state, hold: steer === 0 ? wait : { steer, rein: false } };
}
