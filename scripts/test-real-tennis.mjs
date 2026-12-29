/** REAL TENNIS の、描画に依存しない部分の試験。node の型除去で TypeScript を直接読む */
import './ts-resolve.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const root = new URL('../src/experiments/real-tennis/', import.meta.url);
const load = (path) => import(new URL(path, root).href);
const { solveShot, predictPath } = await load('game/ball.ts');
const { Tennis, IDEAL_LEAD, SIMPLE_LEAD, CUE_SPAN, CHARGE_TIME, recovery } = await load('game/engine.ts');
const { REACH } = await load('game/fighter.ts');
const { Rig } = await load('render/rig.ts');
const { BUILDS, FACE_IDS, FEATURES, rivalLook } = await load('players.ts');
const { decodeFaces } = await load('render/faces/load.ts');
const { Habits, chooseShot } = await load('game/rival.ts');
const { playMatch: playPolicy } = await import('../harness/real-tennis/play.mjs');
const { Score } = await load('game/score.ts');
const { releaseTime } = await load('game/toss.ts');
const { contactOffset } = await load('game/contact.ts');
const { inServiceBox } = await load('game/court.ts');
const { handmadeSet, STROKES } = await load('motion/library.ts');
const { BODY, poseAt, solveSkeleton, indexAtTime, timeAtIndex } = await load('motion/skeleton.ts');
const { jointsAt, musclesAt } = await load('motion/anatomy.ts');
const { excess } = await load('motion/joints.ts');
const { racketAt } = await load('motion/racket.ts');
const { normalizeClip } = await load('motion/normalize.ts');
const { IMPACT_INDEX, PREP, FRAME_COUNT } = await load('motion/types.ts');
const set = handmadeSet();

test('得点: デュース・アドバンテージ・ゲーム・タイブレーク', () => {
  const s = new Score(2, 0);
  for (const w of [0, 1, 0, 1, 0, 1]) s.win(w);
  assert.equal(s.label(0), '40');
  s.win(1);
  assert.deepEqual([s.label(0), s.label(1)], ['40', 'Ad']);
  s.win(0);
  s.win(0);
  assert.equal(s.win(0).game, 0);
  assert.equal(s.server, 1);
  const game = (w) => { let e = {}; for (let i = 0; i < 4; i++) e = s.win(w); return e; };
  game(1); game(0);
  assert.equal(game(1).tiebreakStarted, true);
  const order = [];
  for (let i = 0; i < 6; i++) { order.push(s.server); s.win(i % 2); }
  const [a, b] = [order[0], order[1]];
  assert.notEqual(a, b);
  assert.deepEqual(order, [a, b, b, a, a, b]);
  for (let i = 0; i < 4; i++) s.win(0);
  assert.equal(s.winner, 0);
});

test('打球: 狙った場所に落ち、ネットを越える', () => {
  const cases = [
    { name: 'ドライブ', from: [1, 1, 12.3], target: { x: -2, z: -9.4 }, speed: 33, topspin: 280, clearance: 0.3 },
    { name: 'スライス', from: [-2, 0.8, 11], target: { x: 3, z: -9 }, speed: 22, topspin: -190, clearance: 0.15 },
    { name: 'ロブ', from: [0, 1, 12], target: { x: 1, z: -10 }, speed: 18, topspin: 120, clearance: 2.6, high: true },
    { name: 'サーブ', from: [0.75, 2.65, 11.9], target: { x: -2, z: -5.6 }, speed: 54, topspin: 90, clearance: 0.08 },
  ];
  for (const { name, ...c } of cases) {
    const path = predictPath(solveShot(c));
    const land = path.find((p) => p.bounces === 1);
    assert.ok(land, `${name}: ネットを越えない`);
    assert.ok(Math.hypot(land.p[0] - c.target.x, land.p[2] - c.target.z) < 0.6, `${name}: ${land.p}`);
  }
});

test('物理: トップスピンは早く落ち、バウンド後はスライスより高く弾む', () => {
  const fly = (topspin) => predictPath(solveShot({ from: [0, 1, 12], target: { x: 0, z: -9 }, speed: 24, topspin, clearance: 0.2 }));
  const apex = (path) => Math.max(...path.filter((p) => p.bounces === 1).map((p) => p.p[1]));
  assert.ok(apex(fly(280)) > apex(fly(-190)) + 0.15);
});

test('フォーム: 全種目がそろい、打点が体の正しい側・高さにある', () => {
  for (const s of STROKES) assert.equal(set[s].poses.length, FRAME_COUNT);
  for (const s of ['forehand', 'sliceF', 'dropF', 'volleyF']) assert.ok(contactOffset(set[s])[0] > 0.4, s);
  for (const s of ['backhand1', 'backhand2', 'slice', 'volleyB']) assert.ok(contactOffset(set[s])[0] < -0.4, s);
  for (const s of STROKES) assert.ok(contactOffset(set[s])[2] < 0, `${s}: 打点は体より前`);
  for (const s of ['serve', 'smash']) assert.ok(contactOffset(set[s])[1] > 2.45, s);
  for (const s of ['forehand', 'backhand2']) {
    const y = contactOffset(set[s])[1];
    assert.ok(y > 0.7 && y < 1.3, `${s} ${y}`);
  }
});

test('フォーム: 前後に開いた両足が同じ高さで地面に着いている', () => {
  for (const s of ['forehand', 'backhand2', 'backhand1', 'slice', 'sliceF', 'dropF']) {
    const k = solveSkeleton(poseAt(set[s], PREP));
    assert.ok(Math.abs(k.ankleL[1] - k.ankleR[1]) < 0.12, `${s}: ${k.ankleL[1]} ${k.ankleR[1]}`);
  }
});

test('フォーム: サーブの要所が、膝の曲げ・腕の伸びとして表れている', () => {
  const trophy = jointsAt(set.serve, PREP);
  const impact = jointsAt(set.serve, IMPACT_INDEX);
  assert.ok(trophy.kneeL > 35, `トロフィーの膝 ${trophy.kneeL}`);
  assert.ok(impact.kneeL < trophy.kneeL, 'インパクトでは膝が伸びる');
  assert.ok(impact.elbowR < 35, `インパクトの肘 ${impact.elbowR}`);
  const turn = (i) => { const [x, , z] = poseAt(set.serve, i).dirs.shoulders; return (Math.atan2(z, x) * 180) / Math.PI; };
  assert.ok(turn(PREP) > turn(IMPACT_INDEX) + 30, '横向きから正面へ回る');
});

test('フォーム: 全コマで、すべての関節が一般の成人の可動域に収まる', () => {
  for (const s of STROKES) {
    for (let i = 0; i < FRAME_COUNT; i++) {
      for (const [id, v] of Object.entries(jointsAt(set[s], i))) {
        assert.ok(Number.isFinite(v) && excess(id, v) <= 1, `${s} ${i} コマ目 ${id}: ${v.toFixed(1)} 度`);
      }
    }
  }
});

/** 打つ前後で、値の変化がいちばん速い時刻 */
function peakTime(m, f) {
  let best = [0, 0];
  for (let t = -m.swingTime; t <= 0.12; t += 0.005) {
    const [a, b] = [f(t - 0.005), f(t + 0.005)];
    const v = Math.hypot(...a.map((x, k) => x - b[k]));
    if (v > best[0]) best = [v, t];
  }
  return best[1];
}

test('フォーム: 力を伝える順に、腰・胸・ラケットの速さが頂点になる', () => {
  for (const s of ['serve', 'smash', 'forehand', 'backhand2']) {
    const m = set[s];
    const dirs = (t) => poseAt(m, indexAtTime(m, t)).dirs;
    const tip = (t) => {
      const i = indexAtTime(m, t);
      return solveSkeleton(poseAt(m, i)).handR.map((v, k) => v + 0.52 * racketAt(s, i).shaft[k]);
    };
    const [hips, chest, racket] = [(t) => dirs(t).hips, (t) => dirs(t).shoulders, tip].map((f) => peakTime(m, f));
    assert.ok(hips < chest - 0.02 && chest <= racket + 0.011, `${s}: ${hips} ${chest} ${racket}`);
    assert.ok(Math.abs(racket) < 0.04, `${s}: 打点の近くで最速 ${racket}`);
  }
});

test('フォーム: スライスとドロップは、面を上へ向けて高い所から下ろし、ドロップは短く止める', () => {
  const tip = (s, t) => {
    const i = indexAtTime(set[s], t);
    return solveSkeleton(poseAt(set[s], i)).handR.map((v, k) => v + 0.52 * racketAt(s, i).shaft[k]);
  };
  const travel = (s) => Math.hypot(...tip(s, 0).map((v, k) => tip(s, 0.3)[k] - v));
  for (const s of ['sliceF', 'dropF']) {
    assert.ok(tip(s, -0.15)[1] > tip(s, 0)[1] + 0.2, `${s}: 上から下ろす`);
    assert.ok(racketAt(s, IMPACT_INDEX).face[1] > 0.15, `${s}: 面が上を向く`);
  }
  assert.ok(tip('forehand', -0.12)[1] < tip('forehand', 0)[1], 'ドライブは下から上へ');
  assert.ok(racketAt('dropF', IMPACT_INDEX).face[1] > racketAt('sliceF', IMPACT_INDEX).face[1]);
  assert.ok(travel('dropF') < travel('sliceF') * 0.75, `${travel('dropF')} ${travel('sliceF')}`);
});

test('ためて打ち分け: 選んだ打ち方の振り方になり、合図の時刻は動かない', () => {
  const used = new Set();
  for (const [shot, strokes] of [['slice', ['sliceF', 'slice']], ['drop', ['dropF', 'slice']], ['drive', ['forehand', 'backhand2']]]) {
    const t = new Tennis(set, set, 21);
    t.start({ mode: 'practice', difficulty: 'easy', games: 2, assist: true, skill: true });
    for (let n = 0, i = 0; n < 6 && i < 60 * 120; i++) {
      t.update(1 / 60);
      const left = t.cueLeft;
      // 輪が縮み始めてから押しても、打つ瞬間は変わらない
      if (left !== null && left > 0.3 && left < CUE_SPAN - 0.05 && !t.charge && !t.tapped) {
        t.hold(shot, { x: 0, y: 0 });
        assert.equal(t.cueLeft, left);
      }
      if (t.charge && left !== null && left <= 0) t.letFly();
      for (const e of t.events) {
        if (e.type !== 'hit' || e.side !== 0) continue;
        const { stroke, hit } = t.fighters[0].swing ?? {};
        if (stroke) assert.ok(hit && (strokes.includes(stroke) || /volley|smash/.test(stroke)), `${shot}: ${stroke}`);
        if (stroke) used.add(stroke);
        n++;
      }
      t.events = [];
    }
  }
  for (const s of ['sliceF', 'dropF', 'slice', 'forehand']) assert.ok(used.has(s), [...used].join());
});

test('フォーム: コマの間で腕や脚が急に裏返らない', () => {
  for (const s of STROKES) {
    const m = set[s];
    for (let i = 1; i < FRAME_COUNT; i++) {
      const dt = timeAtIndex(m, i) - timeAtIndex(m, i - 1);
      for (const [bone, v] of Object.entries(m.poses[i].dirs)) {
        const u = m.poses[i - 1].dirs[bone];
        const speed = Math.acos(Math.min(1, v[0] * u[0] + v[1] * u[1] + v[2] * u[2])) / dt;
        assert.ok(speed < 45, `${s} ${i} コマ目 ${bone}: ${speed.toFixed(0)} rad/s`);
      }
    }
  }
});

test('筋肉の推定: サーブで膝を伸ばす間は大腿四頭筋が働く', () => {
  const names = musclesAt(set.serve, -0.3, 6).filter((m) => m.mode === '加速').map((m) => m.name);
  assert.ok(names.some((n) => n.includes('大腿四頭筋')), names.join('、'));
});

test('フォーム: 時刻とコマ番号が往復で一致する', () => {
  for (const i of [0, 7.5, PREP, 28, IMPACT_INDEX, 45, FRAME_COUNT - 1]) {
    assert.ok(Math.abs(indexAtTime(set.serve, timeAtIndex(set.serve, i)) - i) < 1e-6);
  }
});

test('動画の正規化: 左右を反転した動画からも同じ右利きのフォームが得られる', () => {
  // 標準フォームから骨格推定の出力を合成し、鏡に映したものと比べる
  const m = set.forehand;
  const fps = 30;
  const make = (flip) => ({
    fps, aspect: 1,
    frames: Array.from({ length: 48 }, (_, n) => {
      const k = solveSkeleton(poseAt(m, indexAtTime(m, n / fps - 0.95)));
      const w = Array.from({ length: 33 }, () => [0, 0, 0, 1]);
      const put = (i, v) => { w[i] = [-v[0] * flip, -(v[1] - k.pelvis[1]), v[2], 1]; };
      const [L, R] = flip > 0 ? ['L', 'R'] : ['R', 'L'];
      const pose = poseAt(m, indexAtTime(m, n / fps - 0.95)).dirs;
      const along = (p, d, l) => p.map((v, j) => v + d[j] * l);
      [0, 7, 8].forEach((i) => put(i, i === 0 ? along(k.head, pose.gaze, 0.1) : k.head));
      [[11, L], [12, R]].forEach(([i, s]) => {
        put(i, k[`shoulder${s}`]); put(i + 2, k[`elbow${s}`]); put(i + 4, k[`wrist${s}`]);
        put(i + 6, k[`hand${s}`]); put(i + 8, k[`hand${s}`]);
        put(i + 12, k[`hip${s}`]); put(i + 14, k[`knee${s}`]); put(i + 16, k[`ankle${s}`]);
        put(i + 18, along(k[`ankle${s}`], pose[`foot${s}`], -0.05)); put(i + 20, along(k[`ankle${s}`], pose[`foot${s}`], 0.15));
      });
      return { w, i: w.map((p) => [0.5 + p[0] / 3, 0.5 + p[1] / 3]) };
    }),
  });
  const a = normalizeClip(make(1), 'forehand', 'a');
  const b = normalizeClip(make(-1), 'forehand', 'b');
  assert.equal(a.events.mirrored, false);
  assert.equal(b.events.mirrored, true);
  assert.ok(Math.abs(a.events.impact - b.events.impact) < 0.01);
  for (const r of [a, b]) assert.ok(contactOffset(r.motion)[0] > 0.4);
  assert.ok(Math.abs(contactOffset(a.motion)[0] - contactOffset(b.motion)[0]) < 0.02);
});

function playMatch(difficulty, jitter, seed) {
  const t = new Tennis(set, set, seed);
  t.start({ mode: 'match', difficulty, games: 2, assist: true });
  let r = seed;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647) * 2 - 1;
  let lead = IDEAL_LEAD;
  const calls = [];
  for (let i = 0; i < 120 * 3600 && t.phase !== 'over'; i++) {
    t.tick();
    if (t.phase === 'serve' && t.server === 0) t.press('drive');
    if (t.phase === 'toss' && t.server === 0 && t.time > t.serveAt - 0.1 + rnd() * jitter) t.press('drive');
    const plan = t.playerPlan;
    if (plan && !t.fighters[0].swing && plan.at - t.time <= lead) {
      t.press('drive');
      lead = IDEAL_LEAD + rnd() * jitter * 1.6;
      t.input = { x: rnd(), y: 0 };
    }
    for (const e of t.events) if (e.type === 'call') calls.push(e.text);
    t.events = [];
  }
  return { t, calls };
}

test('試合: どの難易度でも最後まで進み、得点が矛盾しない', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    for (const seed of [3, 11, 29]) {
      const { t, calls } = playMatch(d, 0.1, seed);
      assert.equal(t.phase, 'over', `${d} ${seed}`);
      assert.ok(calls.length >= 8);
      assert.notEqual(t.score.winner, null);
    }
  }
});

test('試合: 正確なタイミングほど勝ちやすい', () => {
  const wins = (jitter) => [1, 2, 3, 4, 5, 6].filter((s) => playMatch('normal', jitter, s * 101).t.score.winner === 0).length;
  assert.ok(wins(0.03) > wins(0.3));
});

test('試合: 押さなければ返球できず、一時停止中は進まない', () => {
  const t = new Tennis(set, set, 5);
  t.start({ mode: 'practice', difficulty: 'easy', games: 2, assist: true });
  for (let i = 0; i < 120 * 6; i++) t.tick();
  assert.equal(t.events.some((e) => e.type === 'hit' && e.side === 0), false);
  t.pause();
  const before = t.time;
  for (let i = 0; i < 60; i++) t.tick();
  assert.equal(t.time, before);
  t.resume();
  t.tick();
  assert.ok(t.time > before);
});

/** かんたん操作の試合。press(plan の残り秒, t) が狙いを返したら押す */
function simpleMatch(difficulty, seed, tapWhen) {
  const t = new Tennis(set, set, seed);
  t.start({ mode: 'match', difficulty, games: 2, assist: true, simple: true });
  const rallies = [];
  let steps = 0;
  while (t.phase !== 'over' && steps++ < 120 * 3600) {
    t.tick();
    if (t.phase === 'serve' && t.server === 0) t.tapAt({ x: 0, y: 0 });
    const plan = t.playerPlan;
    if (plan && tapWhen !== null && plan.at - t.time <= tapWhen) t.tapAt({ x: t.fighters[1].x > 0 ? 0.8 : -0.8, y: 0 });
    for (const e of t.events) if (e.type === 'point') rallies.push(t.rally);
    t.events = [];
  }
  assert.equal(t.phase, 'over');
  return { win: t.score.winner === 0, rally: rallies.reduce((a, b) => a + b, 0) / rallies.length };
}

test('かんたん操作: 押さなくてもラリーが続き、押せば勝てる', () => {
  const idle = [1, 2, 3, 4].map((s) => simpleMatch('easy', s, null));
  assert.ok(idle.every((m) => m.rally > 4), JSON.stringify(idle));
  assert.ok([1, 2, 3, 4].every((s) => simpleMatch('easy', s, SIMPLE_LEAD).win));
  assert.ok([1, 2, 3, 4].every((s) => !simpleMatch('hard', s, null).win));
});

test('かんたん操作: 押した側へ飛ぶ', () => {
  for (const x of [-0.8, 0.8]) {
    const t = new Tennis(set, set, 3);
    t.start({ mode: 'practice', difficulty: 'easy', games: 2, assist: true, simple: true });
    let hit = false;
    for (let i = 0; i < 120 * 20 && !hit; i++) {
      t.tick();
      const plan = t.playerPlan;
      if (plan && plan.at - t.time <= SIMPLE_LEAD) t.tapAt({ x, y: 0 });
      hit = t.events.some((e) => e.type === 'hit' && e.side === 0);
      t.events = [];
    }
    assert.ok(hit);
    t.events = [];
    for (let i = 0; i < 600 && !t.events.some((e) => e.type === 'bounce'); i++) t.tick();
    assert.ok(t.events.find((e) => e.type === 'bounce').x * x > 0);
  }
});

test('打つ合図: 一定の速さで縮み、等間隔の拍が鳴り、押す瞬間は飛ばない', () => {
  const t = new Tennis(set, set, 4);
  t.start({ mode: 'match', difficulty: 'easy', games: 6, assist: true, simple: true });
  let prev = null;
  let real = 0;
  let beats = [];
  let checked = 0;
  while (checked < 12 && real < 600) {
    t.update(1 / 60);
    real += 1 / 60;
    if (t.phase === 'serve' && t.server === 0) t.tapAt({ x: 0, y: 0 });
    const left = t.cueLeft;
    if (left !== null && prev !== null && prev < CUE_SPAN - 0.02 && left > 0) {
      assert.ok(Math.abs(prev - left - 0.6 / 60) < 1e-6, `${prev} -> ${left}`);
    }
    for (const e of t.events) {
      if (e.type === 'beat') beats.push(real);
      if (e.type === 'hit') beats = [];
      if (e.type === 'beat' && e.left === 0) {
        assert.equal(beats.length, 3);
        assert.ok(Math.abs(beats[2] - 2 * beats[1] + beats[0]) < 0.04);
        checked++;
      }
    }
    if (left !== null && left <= 0) t.tapAt({ x: 0.5, y: 0 });
    prev = left;
    t.events = [];
  }
  assert.equal(checked, 12);
});

test('打つ合図: 外れる球には合図を出さず、出した球は必ず入っている', () => {
  const t = new Tennis(set, set, 11);
  t.start({ mode: 'match', difficulty: 'easy', games: 4, assist: true, simple: true });
  let outs = 0;
  for (let i = 0; i < 120 * 1200 && t.phase !== 'over'; i++) {
    t.tick();
    if (t.phase === 'serve' && t.server === 0) t.tapAt({ x: 0, y: 0 });
    if (t.letGo) assert.equal(t.cueLeft, null);
    for (const e of t.events) {
      if (e.type !== 'call' || t.fighters[0].swing?.done) continue;
      const out = /^(アウト|ネット|フォルト|ダブルフォルト)/.test(e.text) && t.lastHitter === 1;
      if (out) { outs++; assert.ok(t.letGo, e.text); }
    }
    t.events = [];
  }
  assert.ok(outs > 0);
});

test('遊び方の体験: 押すまで球が止まり、指定した側だけ受け付け、最後まで進む', () => {
  const t = new Tennis(set, set, 9);
  t.start({ mode: 'practice', difficulty: 'easy', games: 2, assist: true, simple: true, lesson: true });
  const until = (f, max = 120 * 30) => { let n = 0; while (!f() && n++ < max) t.tick(); assert.ok(f()); };
  for (const side of [0, 1, -1]) {
    until(() => t.frozen);
    const at = t.time;
    for (let i = 0; i < 600; i++) t.tick();
    assert.equal(t.time, at);
    if (side) {
      t.tapAt({ x: -side * 0.5, y: 0 });
      assert.ok(t.frozen);
    }
    const step = t.lesson;
    t.tapAt({ x: side * 0.5, y: 0 });
    until(() => t.lesson === step + 1);
  }
  // 止まらない段は、押さなければ先へ進まない
  for (let i = 0; i < 120 * 15; i++) t.tick();
  assert.equal(t.lesson, 3);
  until(() => {
    const plan = t.playerPlan;
    if (plan && plan.at - t.time <= SIMPLE_LEAD) t.tapAt({ x: 0, y: 0 });
    return t.phase === 'over';
  }, 120 * 60);
  assert.ok(t.lessonDone);
});

/** ためて打ち分けの 1 球。ちょうどよい瞬間に離し、最初のバウンドまで進める */
function skillShot(shot, power, x = 0) {
  const t = new Tennis(set, set, 3);
  t.start({ mode: 'practice', difficulty: 'easy', games: 2, assist: true, skill: true });
  let hit;
  for (let i = 0; i < 60 * 30 && !hit; i++) {
    t.update(1 / 60);
    const left = t.cueLeft;
    if (left !== null && !t.charge && !t.tapped && left > 0) t.hold(shot, { x, y: 0 });
    if (t.charge) {
      t.charge.power = power;
      if (left !== null && left <= 0) t.letFly();
    }
    hit = t.events.find((e) => e.type === 'hit' && e.side === 0);
    t.events = [];
  }
  assert.equal(hit.shot, shot);
  let top = 0;
  for (let i = 0; i < 1200; i++) {
    t.tick();
    top = Math.max(top, t.ball.p[1]);
    const land = t.events.find((e) => e.type === 'bounce');
    if (land) return { speed: hit.speed, x: land.x, depth: -land.z, top };
    t.events = [];
  }
  assert.fail('バウンドしない');
}

test('ためて打ち分け: 打ち方ごとに球筋が変わり、ためが効き、ずらした側へ飛ぶ', () => {
  const drive = skillShot('drive', 0);
  const strong = skillShot('drive', 1);
  assert.ok(strong.speed > drive.speed * 1.2, `${drive.speed} ${strong.speed}`);
  assert.ok(skillShot('slice', 0.5).speed < drive.speed);
  const drop = skillShot('drop', 0.5);
  assert.ok(drop.depth > 0 && drop.depth < 5, `${drop.depth}`);
  assert.ok(drive.depth > 7);
  assert.ok(skillShot('lob', 0.5).top > 4);
  assert.ok(skillShot('drive', 0.5, 0.8).x > 1);
  assert.ok(skillShot('drive', 0.5, -0.8).x < -1);
});

test('ためて打ち分け: 離すのが早すぎればやり直せ、押したまま待つと遅れて打つ', () => {
  const t = new Tennis(set, set, 3);
  t.start({ mode: 'match', difficulty: 'easy', games: 2, assist: true, skill: true });
  let phase = 0;
  for (let i = 0; i < 60 * 60 && phase < 3; i++) {
    t.update(1 / 60);
    if (t.phase === 'serve' && t.server === 0 && !t.charge) t.hold('slice', { x: 0, y: 0 });
    else if (t.phase === 'serve' && t.charge?.power === 1) t.letFly();
    if (t.cueLeft !== null && phase === 0 && t.cueLeft > 0.6) {
      t.hold('drive', { x: 0, y: 0 });
      t.letFly();
      assert.equal(t.tap, null);
      t.hold('lob', { x: 0, y: 0 });
      phase = 1;
    }
    for (const e of t.events) {
      if (phase === 1 && e.type === 'hit' && e.side === 0) {
        assert.equal(e.shot, 'lob');
        assert.ok(e.timing > 0 && !e.auto);
        assert.equal(t.charge, null);
        phase = 2;
        // 打ち終わった直後から、次の球のためを始められる
        t.hold('drop', { x: 0, y: 0 });
        assert.equal(t.charge.shot, 'drop');
        phase = 3;
      }
    }
    t.events = [];
  }
  assert.equal(phase, 3);
});

test('ためて打ち分けの体験: 指定した打ち方とためを求め、最後まで進む', () => {
  const t = new Tennis(set, set, 9);
  t.start({ mode: 'practice', difficulty: 'easy', games: 2, assist: true, skill: true, lesson: true });
  let wrong = 0;
  for (let i = 0; i < 60 * 240 && t.phase !== 'over'; i++) {
    t.update(1 / 60);
    const step = t.lessonStep;
    if (step && t.frozen && wrong === t.lesson) {
      // 違う打ち方や、足りないためでは進まない
      t.hold(step.shot === 'lob' ? 'drive' : 'lob', { x: 0.5, y: 0 });
      t.letFly();
      if (step.charge) { t.hold(step.shot, { x: 0, y: 0 }); t.letFly(); }
      assert.ok(t.frozen);
      wrong++;
    }
    if (step && t.cueLeft !== null && !t.charge && !t.tapped) t.hold(step.shot ?? 'drive', { x: 0.6, y: 0 });
    if (t.charge?.power === 1 && t.cueLeft !== null && t.cueLeft <= 0) t.letFly();
    t.events = [];
  }
  assert.equal(wrong, 5);
  assert.ok(t.lessonDone);
});

test('サービスボックスの判定', () => {
  assert.equal(inServiceBox(-2, -5, -1, -1), true);
  assert.equal(inServiceBox(2, -5, -1, -1), false);
  assert.equal(inServiceBox(-2, -6.6, -1, -1), false);
  assert.equal(inServiceBox(-2, 5, -1, -1), false);
});

test('入力の残り: 一時停止と試合の始めで、倒したままの狙いとためが消える', () => {
  const t = new Tennis(set, set, 5);
  t.input = { x: 1, y: 1 };
  t.start({ mode: 'match', difficulty: 'easy', games: 2, assist: false, skill: true });
  assert.deepEqual(t.input, { x: 0, y: 0 });
  t.hold('drive', { x: 1, y: 0 });
  t.input = { x: 1, y: 0 };
  t.pause();
  t.resume();
  assert.equal(t.charge, null);
  assert.deepEqual(t.input, { x: 0, y: 0 });
});

test('選んだフォームの保存: 読み直しても残り、壊れた記録と消えたフォームでは標準に戻る', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  try {
    const { STANDARD, buildSet, loadChosen, saveChosen, standardForms } = await load('forms.ts');
    const mine = { motion: { ...STANDARD.forehand, id: 'mine' }, name: '自分', source: 'custom' };
    saveChosen({ forehand: 'mine' });
    assert.deepEqual(loadChosen(), { forehand: 'mine' });
    assert.equal(buildSet(loadChosen(), [...standardForms(), mine]).forehand.id, 'mine');
    assert.equal(buildSet(loadChosen(), standardForms()).forehand, STANDARD.forehand);
    for (const broken of ['{', 'null', '[1]', '{"forehand":3,"unknown":"a"}']) {
      store.set('real-tennis:chosen-forms:v1', broken);
      assert.deepEqual(loadChosen(), {});
    }
  } finally {
    delete globalThis.localStorage;
  }
});

test('相手の考え方: タイプで選び方が変わり、苦しければ守り、前に出た人は抜きにいく', () => {
  const count = (style, view) => {
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const list = Array.from({ length: 60 }, () => chooseShot(view, style, 0.25, rnd));
    return { list, share: (f) => list.filter(f).length / list.length };
  };
  const calm = { foe: { x: 2.4, depth: 12.3, vx: 0 }, me: { x: 0, depth: 12 }, strain: 0 };
  const hard = (c) => c.shot === 'drive' && c.power > 0.5;
  assert.ok(count('power', calm).share(hard) > count('counter', calm).share(hard) + 0.3);
  // 空いている側を狙う
  for (const s of ['power', 'counter']) assert.ok(count(s, calm).share((c) => c.x < 0) > 0.8, s);
  const late = { ...calm, strain: 1.2 };
  assert.ok(count('counter', late).share((c) => c.shot === 'slice' || c.shot === 'lob') > 0.7);
  const net = { ...calm, foe: { x: 0, depth: 3.2, vx: 0 } };
  for (const s of ['power', 'counter']) assert.ok(count(s, net).share((c) => c.shot === 'lob' || Math.abs(c.x) >= 0.5) > 0.9, s);
});

test('配球の癖: 同じ所へ続けると読まれ、散らせば読まれない', () => {
  const read = (list) => { const h = new Habits(); for (const [x, shot] of list) h.add(x, shot); return h.read(); };
  const same = read(Array(5).fill([3, 'drive']));
  assert.ok(same.lean > 0.9 && same.shot === 'drive');
  assert.equal(read([[3, 'drive'], [-3, 'drive'], [3, 'slice'], [-3, 'drop']]).lean, 0);
  assert.equal(read([[3, 'drive'], [-3, 'slice'], [3, 'drive'], [-3, 'drop']]).shot, null);
  assert.ok(read(Array(5).fill([0, 'drop'])).front > 0.9);
});

test('強打の代償: ためて打つほど、次に走り出すまでが長い', () => {
  assert.ok(recovery(1) > recovery(0) + 0.2);
});

test('駆け引き: 「つよい」相手には、同じ打ち方の繰り返しより、相手を見た打ち分けが勝つ', () => {
  const game = { Tennis, IDEAL_LEAD, CHARGE_TIME, set };
  const points = (policy, style) => {
    let [won, lost] = [0, 0];
    for (let seed = 1; seed <= 6; seed++) {
      const m = playPolicy(game, { mode: 'skill', policy, style, difficulty: 'hard', seed });
      assert.equal(m.end, 'over', `${policy} ${style} ${seed}`);
      won += m.points[0];
      lost += m.points[1];
    }
    return won / (won + lost);
  };
  for (const style of ['power', 'counter']) {
    const smart = points('tactical', style);
    assert.ok(smart > 0.55, `${style}: ${smart}`);
    for (const p of ['center', 'power', 'onlyDrop', 'onlyLob']) {
      const v = points(p, style);
      assert.ok(v < smart - 0.08, `${style} ${p}: ${v} / ${smart}`);
    }
  }
});

test('当たり: ラケットが球に届いている時だけ当たり、空振りした球は打ち直せない', () => {
  let [hits, stretched, misses] = [0, 0, 0];
  const heights = Object.values(BUILDS).map((b) => b.height);
  for (const style of ['power', 'counter']) for (let seed = 1; seed <= 6; seed++) {
    const t = new Tennis(set, set, seed * 31);
    t.start({ mode: 'match', difficulty: 'hard', games: 2, assist: true, skill: true, style });
    const rigs = [new Rig(), new Rig()];
    // 背丈の違う選手でも、ラケットは試合の球に届く
    rigs[0].height = heights[seed % heights.length];
    rigs[1].height = heights[(seed + 1) % heights.length];
    const missed = [false, false];
    for (let i = 0; i < 120 * 900 && t.phase !== 'over'; i++) {
      if (t.phase === 'serve' && t.server === 0) { t.hold('drive', { x: 0, y: 0 }); t.letFly(); }
      const left = t.cueLeft;
      if (left !== null && left < 0.5 && !t.charge && !t.tapped) t.hold(['drive', 'slice', 'drop'][(seed + t.rally) % 3], { x: 0.5, y: 0 });
      if (t.charge && left !== null && left <= 0) { t.charge.power = 0.6; t.letFly(); }
      t.tick();
      rigs.forEach((r, k) => r.update(t.fighters[k], t.time, 1 / 120, t.phase, null));
      for (const e of t.events) {
        if (e.type === 'miss') { misses++; missed[e.side] = true; }
        if (e.type !== 'hit') continue;
        // 新しいサーブからは、別の球として数え直す
        if (e.rally === 1) { missed.fill(false); continue; }
        assert.ok(!missed[e.side], `空振りの後に当たった: ${style} ${seed}`);
        missed[1 - e.side] = false;
        const f = t.fighters[e.side];
        const { s, racket } = rigs[e.side].update(f, f.swing.at, 1e-4, t.phase, null);
        const c = s.handR.map((v, k) => (v + racket.shaft[k] * BODY.racket) * rigs[e.side].height);
        const gap = Math.hypot(f.x + c[0] * f.sign - e.at[0], c[1] - e.at[1], f.z + c[2] * f.sign - e.at[2]);
        assert.ok(gap < 0.35, `${style} ${seed} ${f.swing.stroke}: ラケットの中心と球が ${gap.toFixed(2)} m 離れている`);
        hits++;
        const off = Math.hypot(f.x - f.swing.x, f.z - f.swing.z);
        assert.ok(off <= REACH + 0.05);
        if (off > 0.45) stretched++;
      }
      t.events = [];
    }
  }
  assert.ok(hits > 200 && stretched > 5 && misses > 5, `${hits} / ${stretched} / ${misses}`);
});

test('サーブ: 背丈が違っても、トスを離すまで左手が球を持ち、ラケットが球に届く', () => {
  for (const { height } of Object.values(BUILDS)) for (const side of [0, 1]) {
    const t = new Tennis(set, set, 5);
    t.start({ mode: 'match', difficulty: 'hard', games: 2, assist: true, simple: true });
    let hit = null;
    let held = 0;
    for (let i = 0; i < 120 * 400 && !hit; i++) {
      if (t.phase === 'serve' && t.server === 0) t.press('drive');
      t.tick();
      const f = t.fighters[side];
      const rig = new Rig();
      rig.height = height;
      const pose = () => rig.update(f, t.time, 1e-4, t.phase, { at: t.serveAt });
      if (t.phase === 'toss' && t.server === side && t.time > t.tossAt + 0.02 && t.time - t.serveAt < releaseTime(set.serve)) {
        const hand = pose().s.handL.map((v) => v * height);
        const gap = Math.hypot(f.x + hand[0] * f.sign - t.ball.p[0], hand[1] + 0.05 - t.ball.p[1], f.z + hand[2] * f.sign - t.ball.p[2]);
        assert.ok(gap < 0.04, `${height}: 手と球が ${gap.toFixed(3)} m`);
        held++;
      }
      const e = t.events.find((v) => v.type === 'hit' && v.shot === 'serve' && v.side === side);
      if (e) {
        const { s, racket } = pose();
        const c = s.handR.map((v, k) => (v + racket.shaft[k] * BODY.racket) * height);
        hit = Math.hypot(f.x + c[0] * f.sign - e.at[0], c[1] - e.at[1], f.z + c[2] * f.sign - e.at[2]);
      }
      t.events = [];
    }
    assert.ok(held > 5, `${side}: ${held}`);
    assert.ok(hit !== null && hit < 0.18, `${height} ${side}: ラケットと球が ${hit} m`);
  }
});

test('顔: データが一覧とそろい、頭の大きさに収まり、相手は自分と違う顔になる', () => {
  const raw = gunzipSync(readFileSync(new URL('render/faces/faces.bin', root)));
  const data = decodeFaces(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  assert.equal(data.faces.length, FACE_IDS.length - 1);
  assert.equal(Object.keys(FEATURES).length, data.faces.length);
  assert.ok(data.index.every((i) => i < data.kind.length));
  for (const face of data.faces) {
    for (let i = 0; i < face.length; i += 3) assert.ok(Math.hypot(face[i], face[i + 1], face[i + 2]) < 0.2);
  }
  for (const mine of FACE_IDS) for (const style of ['power', 'counter']) assert.notEqual(rivalLook(style, mine).face, mine);
});
