/** 1 試合を、人と同じ入力（押す・離す・倒す）だけで自動プレイして記録する */
import '../../scripts/ts-resolve.mjs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { POLICIES } from './policies.mjs';

const FRAME = 1 / 60;
/** 合図の間の、実時間に対する試合時計の速さ（engine の CUE_PACE） */
const CUE_PACE = 0.6;

export async function loadGame(root) {
  const base = pathToFileURL(`${resolve(root)}/src/experiments/real-tennis/`);
  const at = (p) => import(new URL(p, base).href);
  const [engine, library] = [await at('game/engine.ts'), await at('motion/library.ts')];
  return { ...engine, set: library.handmadeSet() };
}

function random(seed) {
  let a = (seed * 2654435761) >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  return { rnd, gauss };
}

/**
 * @param spec mode: skill | simple | full、policy、difficulty、style、seed、
 *   jitter: 押す時機のばらつき（実時間の秒、標準偏差）、games
 */
export function playMatch(game, { mode, policy, difficulty, style, seed, jitter = 0.1, games = 2, maxSeconds = 2400 }) {
  const t = new game.Tennis(game.set, game.set, seed * 7919 + 13);
  t.start({ mode: 'match', difficulty, games, assist: true, simple: mode === 'simple', skill: mode === 'skill', style });
  const { rnd, gauss } = random(seed);
  const memo = {};
  const { decide } = POLICIES[policy];
  const out = { win: false, points: [0, 0], games: [0, 0], rallies: [], shots: [], foeShots: [], seconds: 0, clock: 0, end: 'over' };
  let real = 0;
  let want;
  let offset = 0;
  let zero = null;
  let ball = null;
  let live = null;
  let quiet = 0;
  const f = t.fighters[0];
  const foe = t.fighters[1];

  for (; t.phase !== 'over'; real += FRAME) {
    if (real > maxSeconds) { out.end = 'timeout'; break; }
    const plan = t.playerPlan;
    if (t.phase === 'serve' && t.server === 0) {
      if (mode === 'skill') {
        if (!t.charge) t.hold('drive', { x: rnd() < 0.5 ? -0.6 : 0.6, y: 0 });
        else if (t.charge.power >= 0.5) t.letFly();
      } else if (mode === 'simple') t.tapAt({ x: rnd() < 0.5 ? -0.6 : 0.6, y: 0 });
      else { t.press('drive'); offset = gauss() * jitter; }
    } else if (mode === 'full' && t.phase === 'toss' && t.server === 0) {
      if (t.time >= t.serveAt - 0.1 + offset) t.press('drive');
    } else if (!plan) {
      want = undefined;
      zero = null;
      if (mode === 'full') t.input = { x: 0, y: 0 };
    } else {
      const left = mode === 'full' ? plan.at - t.time - game.IDEAL_LEAD : t.cueLeft;
      if (want === undefined && left !== null && left < 0.6) {
        want = decide({
          foe: { x: foe.x, vx: foe.vx, depth: -foe.z },
          me: { x: f.x, depth: f.z },
          run: Math.hypot(plan.x - f.x, plan.z - f.z),
          ball: { speed: Math.hypot(...t.ball.v), height: plan.point[1] },
        }, memo, rnd);
        offset = 0.08 + gauss() * jitter;
        if (mode === 'full') offset = gauss() * jitter;
      }
      if (want && left !== null) {
        const pace = mode === 'full' ? 1 : CUE_PACE;
        if (left <= 0 && zero === null) zero = real;
        // ちょうどよい瞬間から見た実時間。早い = 負
        const now = left > 0 ? -left / pace : real - zero;
        const aim = { x: Math.max(-1, Math.min(1, want.x + gauss() * 0.06)), y: 0 };
        if (mode === 'skill') {
          if (!t.charge && !t.tapped && now >= offset - want.power * game.CHARGE_TIME) t.hold(want.shot, aim);
          if (t.charge && now >= offset) t.letFly();
        } else if (now >= offset && !t.tapped && !f.swing?.done) {
          if (mode === 'simple') t.tapAt(aim);
          else if (!f.swing) {
            // 狙いは押した後に決めても間に合う（打つ瞬間のスティックで決まる）
            t.press(want.shot === 'drop' ? 'slice' : want.shot);
            t.input = { x: want.x, y: want.shot === 'drop' ? -0.9 : 0 };
          }
        }
      }
    }
    const before = t.time;
    t.update(FRAME);
    quiet = t.time === before ? quiet + FRAME : 0;
    if (quiet > 5) { out.end = 'stuck'; break; }
    const state = [...t.ball.p, ...t.ball.v, ...t.ball.w, f.x, f.z, foe.x, foe.z];
    if (!state.every(Number.isFinite)) { out.end = 'non-finite'; break; }
    for (const e of t.events) {
      if (e.type === 'hit') {
        ball = { shot: e.shot, speed: e.speed, quality: e.quality, timing: e.timing, auto: Boolean(e.auto), n: t.rally, in: null };
        live = e.side;
        (e.side === 0 ? out.shots : out.foeShots).push(ball);
        // 返された球は入っていた
        const list = e.side === 0 ? out.foeShots : out.shots;
        const prev = list[list.length - 1];
        if (prev && prev.in === null) { prev.in = true; prev.volleyed = true; }
      } else if (e.type === 'bounce' && ball && ball.in === null) {
        ball.x = +e.x.toFixed(2);
        ball.z = +e.z.toFixed(2);
        ball.in = Math.sign(e.z) === (live === 0 ? -1 : 1) && Math.abs(e.x) <= 4.15 && Math.abs(e.z) <= (ball.shot === 'serve' ? 6.44 : 11.92);
      } else if (e.type === 'net' && ball && ball.in === null) ball.in = false;
      else if (e.type === 'point') { out.points[e.side]++; out.rallies.push(t.rally); }
    }
    t.events = [];
  }
  out.seconds = real;
  out.clock = t.time;
  out.win = t.score.winner === 0;
  out.games = [...t.score.games];
  out.stats = t.stats;
  return out;
}
