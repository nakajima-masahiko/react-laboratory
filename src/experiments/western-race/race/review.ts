/**
 * ゴールの後のふり返り。描画にも DOM にも依存しない。
 *
 * 走ったときの操作と、まわりから受けた影響を 1 頭だけで走らせ直し、操作の 1 つだけを直した時計と比べる。
 * その差が「直せば縮む秒数」。相手の動きは走ったときのままとみなすので、目安の値。
 */
import { GATE, LENGTH, ZONES } from './course';
import { surround } from './field';
import type { Field } from './field';
import { FIRM } from './ground';
import { ALONE, STEP, act, beatAt, gateIn, inRhythm, progress, step } from './race';
import type { Around, Hit, RaceState } from './race';
import { EVERY as MARK_EVERY } from './runner';
import type { Mark, Press } from './runner';

/** 控えの間隔（秒） */
const MARK = MARK_EVERY * STEP;

/** 直せる操作。画面のボタンの名前に合わせる */
export type Lever = 'beat' | 'pace' | 'spur' | 'lane';
/** 配分のどこがまずかったか。idle ほとんど追っていない、burnt 前半で使いすぎ、left 余らせた、spread 区間の割り振り */
export type PaceFault = 'idle' | 'burnt' | 'left' | 'spread';
/** 進路のどこがまずかったか。soil 砂とぬかるみ、jam 前や横の馬、edge 道の端 */
export type LaneFault = 'soil' | 'jam' | 'edge';

export interface Dot { x: number; hit: Hit; error: number }
export interface ZoneCount { name: string; from: number; to: number; own: number; model: number }
export interface Review {
  /** それぞれを直したときに縮む秒数。負にはしない */
  gain: Record<Lever, number>;
  /** いちばん縮むもの。直すほどの所がなければ null */
  top: Lever | null;
  /** top を直したときの着順の目安 */
  place: number | null;
  /** 同じ進路のまま、拍と配分をそろえた手本の時計 */
  ideal: number;
  /** 操作を直さずに走らせ直した時計。実際の時計に近いほど、見込みも当たる */
  again: number;
  /** 体力の移り変わり。10m ごと */
  stamina: { own: number[]; model: number[] };
  dots: Dot[];
  zones: ZoneCount[];
  taps: Record<Hit, number>;
  /** 押すずれの平均（秒）。早いと負 */
  lean: number;
  pace: PaceFault;
  /** 体力が尽きた位置 */
  spentAt: number | null;
  /** 町の入口での体力 */
  atGate: { own: number; model: number };
  leftover: number;
  /** 気合いを使った位置と、いちばん速くなる回数 */
  spurs: { at: number[]; best: number };
  /** 抑えていた区間 */
  reins: [number, number][];
  /** 調整のおかげで縮んだ秒数 */
  tuned: number;
  lane: { fault: LaneFault; /** 砂とぬかるみの上、前がつかえていた間、道の端に寄りすぎていた間（秒） */ slow: number; blocked: number; edge: number };
}

/** 走らせ直すときの操作。鼻先の位置と、拍で決める */
interface Script {
  /** 押す拍。小さい順 */
  taps?: readonly number[];
  /** 伸びが rest を下回ったときだけ押し、free からは毎拍押す。errors は拍からのずれで、順に使う */
  model?: { rest: number; free: number; errors: readonly number[] };
  spurs: readonly number[];
  reins?: readonly [number, number][];
}
interface Run { time: number; stamina: number[]; pushes: number[] }
/** その場所から先で受ける影響 */
interface Place { at: number; around: Around; crowded: boolean }
type Mount = Field['entries'][number]['horse'];

/** 体力を書き留める間隔（m） */
const EVERY = 10;
const SLOTS = LENGTH / EVERY;
const LIMIT = 100 / STEP;
/** 道の端に寄りすぎたときに、race.ts の step が余分に減らす体力 */
const EDGE = 0.8;

function run(horse: Mount, world: readonly Place[], { taps, model, spurs, reins = [] }: Script): Run {
  let s = gateIn();
  let [w, tap, spur, done, turn] = [0, 0, 0, -1, 0];
  const stamina: number[] = [];
  const pushes: number[] = [];
  for (let i = 0; s.finish === null && i < LIMIT; i++) {
    const x = progress(s);
    while (w + 1 < world.length && world[w + 1].at <= x) w++;
    if (x >= stamina.length * EVERY) stamina.push(s.stamina);
    if (inRhythm(s)) {
      const now = beatAt(s.run);
      if (taps && tap < taps.length && now >= taps[tap]) { s = act(s, 'push', horse); pushes.push(x); tap++; }
      if (model) {
        const at = now - (model.errors.length ? model.errors[turn % model.errors.length] : 0);
        if (at >= done + 1) {
          done = Math.floor(at);
          if (at - done < 0.1 && (x >= model.free || (s.drive < model.rest && s.stamina > 30))) { s = act(s, 'push', horse); pushes.push(x); turn++; }
        }
      }
      if (spur < spurs.length && x >= spurs[spur]) {
        // 前の気合いが続いている間は、切れるのを待つ
        const next = act(s, 'spur', horse);
        if (next !== s || s.spent) spur++;
        s = next;
      }
    }
    const { around, crowded } = world[w] ?? { around: ALONE, crowded: false };
    s = step(s, { steer: 0, rein: reins.some(([a, b]) => x >= a && x < b) }, horse, around);
    if (crowded) s = { ...s, stamina: Math.max(0, s.stamina - EDGE * STEP) };
  }
  while (stamina.length <= SLOTS) stamina.push(s.stamina);
  return { time: s.finish ?? 100, stamina, pushes };
}

const PLANS = [0.3, 0.5, 0.7].flatMap((rest) => [550, 620].map((free) => ({ rest, free })));
/** 大通りに入ってから、続けて使う */
const LATE_SPURS = [[], [736], [640, 688, 736]];
/** これより小さい差は、直す所として挙げない（秒） */
export const WORTH = 0.2;
const best = (all: Run[]): Run => all.reduce((a, b) => (b.time < a.time ? b : a));

/** 走らせ直しを 1 回ずつ区切りながら進める。画面を止めずに計算できる。plain は、調整をしなかったときの馬の能力 */
export function* reviewing(marks: readonly Mark[], presses: readonly Press[], end: Field, plain?: Mount): Generator<undefined, Review | null> {
  const { horse, state } = end.entries[0];
  if (state.finish === null || marks.length === 0) return null;
  const time = state.finish;
  // --- 走ったときに、まわりから受けた影響 ---
  const own: RaceState[] = [];
  const world: Place[] = [];
  const spent = { slow: 0, blocked: 0, edge: 0 };
  for (const { field } of marks) {
    const s = field.entries[0].state;
    if (s.finish !== null || s.t < 0) continue;
    const around = surround(field)[0];
    own.push(s);
    world.push({ at: progress(s), around: { ...around, lo: -Infinity, hi: Infinity }, crowded: s.crowded });
    if (around.footing.shift < -0.15) spent.slow += MARK;
    if (s.run.v > 8 && around.cap < s.run.v + 0.8) spent.blocked += MARK;
    if (s.crowded) spent.edge += MARK;
  }

  // --- 自分の操作 ---
  const pushes = presses.filter((p) => p.kind === 'push');
  const real = pushes.filter((p) => p.hit !== 'hasty');
  const spurs = presses.filter((p) => p.kind === 'spur').map((p) => p.at);
  const reins: [number, number][] = [];
  for (const p of presses) {
    if (p.kind !== 'rein') continue;
    if (p.on) reins.push([p.at, LENGTH]); else if (reins.length) reins[reins.length - 1][1] = p.at;
  }
  const errors = real.map((p) => p.beat - Math.round(p.beat));

  // --- 1 つずつ直して走らせる ---
  const mine: Script = { taps: pushes.map((p) => p.beat), spurs, reins };
  const base = run(horse, world, mine);
  yield;
  const untuned = plain ? run(plain, world, mine).time : base.time;
  yield;
  const beat = run(horse, world, { ...mine, taps: [...new Set(real.map((p) => Math.round(p.beat)))] });
  yield;
  const paced: Run[] = [];
  const models: Run[] = [];
  for (const plan of PLANS) {
    paced.push(run(horse, world, { model: { ...plan, errors }, spurs }));
    yield;
    models.push(run(horse, world, { model: { ...plan, errors: [] }, spurs: [] }));
    yield;
  }
  const model = best(models);
  const spurred: Run[] = [];
  for (const at of LATE_SPURS) {
    spurred.push(run(horse, world, { ...mine, spurs: at }));
    yield;
  }
  const firm = ({ footing: f, ...a }: Around): Around => ({ ...a, footing: f.shift < 0 ? FIRM : f });
  const clear = (a: Around): Around => ({ ...a, cap: Infinity, fret: 0, press: 0 });
  const roads: Record<LaneFault | 'all', (p: Place) => Place> = {
    soil: (p) => ({ ...p, around: firm(p.around) }),
    jam: (p) => ({ ...p, around: clear(p.around) }),
    edge: (p) => ({ ...p, crowded: false }),
    all: (p) => ({ ...p, around: clear(firm(p.around)), crowded: false }),
  };
  const save = (r: Run) => Math.max(0, base.time - r.time);
  const lane = { soil: 0, jam: 0, edge: 0, all: 0 };
  for (const k of ['soil', 'jam', 'edge', 'all'] as const) {
    lane[k] = save(run(horse, world.map(roads[k]), mine));
    yield;
  }
  const gain: Record<Lever, number> = { beat: save(beat), pace: save(best(paced)), spur: save(best(spurred)), lane: lane.all };
  const first = (Object.keys(gain) as Lever[]).reduce((a, b) => (gain[b] > gain[a] ? b : a));
  const top = gain[first] >= WORTH ? first : null;
  const faster = time - gain[first];

  // --- 図と数 ---
  const ownLine = Array.from({ length: SLOTS + 1 }, (_, i) => {
    const k = own.findIndex((s) => progress(s) >= i * EVERY);
    if (k < 0) return state.stamina;
    if (k === 0) return own[0].stamina;
    const [a, b] = [own[k - 1], own[k]];
    return a.stamina + ((b.stamina - a.stamina) * (i * EVERY - progress(a))) / (progress(b) - progress(a));
  });
  const within = (xs: number[], from: number, to: number) => xs.filter((x) => x >= from && x < to).length;
  const zones = ZONES.map(({ name, from, to }) => ({ name, from, to, own: within(pushes.map((p) => p.at), from, to), model: within(model.pushes, from, to) }));
  const out = own.find((s) => s.spent);
  const spentAt = out ? progress(out) : null;
  const [early, wanted] = [zones[0].own + zones[1].own, zones[0].model + zones[1].model];
  const pace: PaceFault = pushes.length < 12 ? 'idle'
    : state.stamina > 15 ? 'left'
    : early > wanted * 1.2 || (spentAt !== null && spentAt < 700) ? 'burnt'
    : 'spread';
  const gate = GATE / EVERY;
  return {
    gain, top, pace, spentAt, zones, reins, taps: state.taps, leftover: state.stamina,
    again: base.time, tuned: Math.max(0, untuned - base.time),
    ideal: Math.min(time, time - base.time + model.time),
    place: top && end.entries.length > 1 ? 1 + end.entries.slice(1).filter((e) => (e.state.finish ?? Infinity) < faster).length : null,
    stamina: { own: ownLine, model: model.stamina },
    dots: pushes.map(({ at, hit, error }) => ({ x: at, hit, error })),
    lean: real.reduce((sum, p) => sum + p.error, 0) / Math.max(1, real.length),
    atGate: { own: ownLine[gate], model: model.stamina[gate] },
    spurs: { at: spurs, best: LATE_SPURS[spurred.indexOf(best(spurred))].length },
    lane: { fault: (['soil', 'jam', 'edge'] as const).reduce((a, b) => (lane[b] > lane[a] ? b : a)), ...spent },
  };
}

/** まとめて計算する */
export function review(marks: readonly Mark[], presses: readonly Press[], end: Field, plain?: Mount): Review | null {
  const work = reviewing(marks, presses, end, plain);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value ?? null;
  }
}
