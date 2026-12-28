/** 8 頭のレースの試験で使う道具: 乗り手の決まり、体の重なりの測り方 */
import './ts-resolve.mjs';

const root = new URL('../src/experiments/western-race/', import.meta.url);
export const load = (path) => import(new URL(path, root).href);
const { lineUp, stepField, actField, allHome, wayOut } = await load('race/field.ts');
const { STEP, beatAt, beatTime, inRhythm, progress } = await load('race/race.ts');
const { dice } = await load('race/random.ts');

const LIMIT = 100 / STEP;

/** 体を、胴と首・頭の 2 本の棒とみなす。値は [後ろ, 前, 半径] */
const TORSO = [-0.95, 0.55, 0.4];
const HEAD = [0.55, 1.7, 0.13];
const rod = (r, [a, b, size]) => {
  const [c, s] = [Math.cos(r.heading), Math.sin(r.heading)];
  return { a: [r.x + a * c, r.y + a * s], b: [r.x + b * c, r.y + b * s], size };
};
const toRod = ([px, py], { a, b }) => {
  const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(1, Math.max(0, ((px - a[0]) * ux + (py - a[1]) * uy) / (ux * ux + uy * uy)));
  return Math.hypot(px - a[0] - t * ux, py - a[1] - t * uy);
};
const crossing = (p, q) => {
  const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  return side(p.a, p.b, q.a) !== side(p.a, p.b, q.b) && side(q.a, q.b, p.a) !== side(q.a, q.b, p.b);
};
const between = (p, q) => (crossing(p, q) ? 0 : Math.min(toRod(p.a, q), toRod(p.b, q), toRod(q.a, p), toRod(q.b, p))) - p.size - q.size;
/** いちばん近い 2 頭の、体のすき間（m）。負なら重なっている */
export function closest(field) {
  const bodies = field.entries.map(({ state: { run } }) => ({ x: run.x, rods: [rod(run, TORSO), rod(run, HEAD)] }));
  let least = Infinity;
  bodies.forEach((p, i) => bodies.slice(i + 1).forEach((q) => {
    if (Math.abs(p.x - q.x) > 4) return;
    for (const m of p.rods) for (const n of q.rods) least = Math.min(least, between(m, n));
  }));
  return least;
}

/**
 * 1 レースを走らせる。policy は人の操作で { push, steer, rein, spur }。拍には jitter 秒までずれて押す。
 * until を渡さなければ、全頭がゴールするまで
 */
export function race({ seed, player, policy = () => ({}), jitter = 0.08 }, each = () => {}, until = allHome) {
  const r = dice(seed * 31 + 7);
  let field = lineUp({ seed, player });
  let [done, off, way] = [-1, 0, { open: 0 }];
  for (let i = 0; !until(field); i++) {
    if (i > LIMIT) throw new Error(`終わらない seed=${seed}`);
    let hold = { steer: 0, rein: false };
    if (player) {
      const s = field.entries[0].state;
      if (i % 12 === 0) way = wayOut(field, 0);
      const p = policy(s, way, i);
      if (p.push && inRhythm(s)) {
        const b = beatAt(s.run) - off / beatTime(s.run);
        const k = Math.round(b);
        if (k !== done && b >= k && b - k < 0.1) { field = actField(field, 'push'); done = k; off = (r() + r() - 1) * 2 * jitter; }
      }
      if (p.spur) field = actField(field, 'spur');
      hold = { steer: p.steer ?? 0, rein: p.rein ?? false };
    }
    field = stepField(field, hold);
    each(field, i);
  }
  return field;
}

/** 配分して走り、前がつまったら空いた側へ出る */
export const skilled = (s, way) => {
  const x = progress(s);
  return { push: x < 610 ? s.drive < 0.5 && s.stamina > 40 : true, steer: way.open * 0.8, spur: x > 650 };
};
/** 配分を考えず、拍に合わせて追う。つまったらよける */
export const casual = (s, way) => ({ push: s.stamina > 30 || progress(s) > 640, steer: way.open * 0.8, spur: progress(s) > 640 });
