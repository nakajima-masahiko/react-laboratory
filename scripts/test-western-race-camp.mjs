/** Sunset Derby（体調と調整）: 日々の過ごし方と体調、しぐさ、レースへの効き方、保存の試験 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, skilled } from './western-race-field-kit.mjs';

const { DAYS, FEEDS, WORKS, arrive, bearing, formOf, polish, signsOf, spend, verdictOf, walkSpeed } = await load('stable/condition.ts');
const { openCamp, readCamp, saveCamp } = await load('stable/camp-store.ts');
const { HORSES } = await load('race/horses.ts');
const { lineUp, wayOut } = await load('race/field.ts');
const { Runner, replay } = await load('race/runner.ts');
const { mounted, pairOf, tuned } = await load('race/pair.ts');
const { STEP, beatAt, inRhythm } = await load('race/race.ts');
const { review } = await load('race/review.ts');
const { dice } = await load('race/random.ts');
const { BONE, carry, headOf, poseHorse } = await load('motion/horse.ts');
const { gaitFor, settled, standing } = await load('motion/gait.ts');

/** 3 日の過ごし方のすべてと、その仕上がり */
function ends(shape, horse, day = 0) {
  if (day === DAYS) return [polish(shape)];
  return WORKS.flatMap(([w]) => FEEDS.flatMap(([f]) => ends(spend(shape, w, f, horse), horse, day + 1)));
}
/** 画面の「見方」のとおりに選ぶ人。言葉だけを見て決める */
function byGuide(shape) {
  const { ears, coat } = signsOf(shape);
  const work = /にぶい|たれて/.test(ears) ? 'rest' : /せわしなく/.test(ears) ? 'hard' : 'light';
  const feed = /細い|あばら/.test(coat) ? 'oats' : /丸/.test(coat) ? 'hay' : 'mixed';
  return [work, feed];
}

test('どの馬の、どの始まりの体調からでも、最高の仕上がりに届く道がある', () => {
  for (const horse of HORSES) for (let k = 0; k < 24; k++) {
    const all = ends(arrive(dice(k * 77 + 5)), horse);
    assert.ok(Math.max(...all) > 0.85, `${horse.name} ${k}`);
  }
});

test('様子を見て選べばよく仕上がり、見ずに選ぶと仕上がらない', (t) => {
  let [guide, blind, n] = [0, 0, 0];
  for (const horse of HORSES) for (let k = 0; k < 40; k++) {
    const r = dice(k * 131 + 9);
    let [a, b] = [arrive(r)].flatMap((s) => [s, s]);
    assert.ok(polish(a) < 0.35, '始めから仕上がっている');
    for (let d = 0; d < DAYS; d++) {
      a = spend(a, ...byGuide(a), horse);
      b = spend(b, WORKS[Math.floor(r() * 3)][0], FEEDS[Math.floor(r() * 3)][0], horse);
    }
    guide += polish(a); blind += polish(b); n++;
  }
  t.diagnostic(`仕上がりの平均: 見方のとおり ${(guide / n).toFixed(2)}、でたらめ ${(blind / n).toFixed(2)}`);
  assert.ok(guide / n > 0.6 && blind / n < 0.35);
});

test('体調は姿に出る: 疲れると頭と耳が下がって歩みが遅く、元気が余ると頭が上がって急ぐ', () => {
  const [weary, well, fizzy] = [-0.6, 0, 0.6].map((spirit) => ({ spirit, flesh: 0 }));
  const mean = (shape, f) => { let sum = 0; for (let i = 0; i < 400; i++) sum += f(bearing(shape, i * 0.1)) / 400; return sum; };
  assert.ok(mean(weary, (l) => l.rise) < mean(well, (l) => l.rise) - 8 && mean(well, (l) => l.rise) < mean(fizzy, (l) => l.rise) - 4);
  assert.ok(mean(weary, (l) => l.lid) > 0.35 && mean(well, (l) => l.lid) < 0.15);
  assert.ok(mean(weary, (l) => l.ears[0].out) > 0.5 && mean(fizzy, (l) => l.ears[0].out) < 0.05);
  assert.ok(walkSpeed(weary) < walkSpeed(well) && walkSpeed(well) < walkSpeed(fizzy));
  for (const spirit of [-1, 0, 1]) assert.equal(gaitFor(walkSpeed({ spirit, flesh: 0 })), 1, '常歩のまま');
  // 言葉も、体調ごとに変わる
  assert.equal(new Set([weary, well, fizzy].map((s) => signsOf(s).walk)).size, 3);
  assert.equal(new Set([-0.6, 0, 0.6].map((flesh) => signsOf({ spirit: 0, flesh }).coat)).size, 3);
});

test('立っても歩いても走っても、首の骨の長さが変わらず、鼻先が地面や胸に入らない', () => {
  const still = headOf(standing(), true);
  for (const spirit of [-1, -0.5, 0, 0.5, 1]) for (const v of [0, walkSpeed({ spirit }), 3.7, 8]) for (let i = 0; i < 40; i++) {
    const run = v === 0 ? { ...standing(), t: i * 0.3 } : { ...settled(v), phase: 5 + i / 40 };
    const look = bearing({ spirit, flesh: 0 }, i * 0.3);
    const now = headOf(run);
    const p = carry(poseHorse(run), { ...look, rise: look.rise + now.rise - still.rise, nose: look.nose + now.nose - still.nose });
    const line = [...p.neck.map((n) => n.o), p.head.o];
    BONE.neck.forEach((l, k) => assert.ok(Math.abs(Math.hypot(...line[k].map((a, j) => a - line[k + 1][j])) - l) < 1e-9));
    const nose = p.head.o.map((a, k) => a - p.head.y[k] * BONE.head);
    assert.ok(nose[1] > 0.4 && nose[2] < -0.75, `元気 ${spirit} 速さ ${v}: 鼻先 ${nose}`);
  }
});

test('調整しない、途中でやめる、うまくいかない、のどれでも、いつもより遅くはならない', () => {
  const pair = pairOf('clara', 'honey');
  const horse = mounted(pair.horse, pair.jockey.skill);
  const good = { spirit: 0, flesh: 0 };
  for (const camp of [null, { ...good, day: 0 }, { ...good, day: DAYS - 1 }, { spirit: 1, flesh: 1, day: DAYS }]) assert.deepEqual(tuned(horse, formOf(camp)), horse);
  assert.equal(formOf({ ...good, day: DAYS }), 1);
  // 相手と、1 頭の練習には効かない
  const [plain, best, solo] = [{}, { form: 1 }, { form: 1, solo: true }].map((more) => lineUp({ seed: 4, player: pair, ...more }));
  assert.deepEqual(best.entries.slice(1), plain.entries.slice(1));
  assert.notDeepEqual(best.entries[0].horse, plain.entries[0].horse);
  assert.deepEqual(solo.entries[0].horse, horse);
});

/** 画面と同じ Runner で、配分し、前がつまればよけて走らせる */
function drive(form, seed, horse) {
  const pair = pairOf('clara', horse);
  const runner = new Runner(pair, seed, form);
  let done = -1;
  for (let i = 0; runner.state.finish === null; i++) {
    assert.ok(i < 100 / STEP);
    const s = runner.state;
    const p = skilled(s, wayOut(runner.field, 0));
    const b = beatAt(s.run);
    const k = Math.round(b);
    if (p.push && inRhythm(s) && k !== done && b >= k && b - k < 0.1) { runner.act('push'); done = k; }
    runner.steer(p.steer);
    runner.advance(STEP + 1e-12);
  }
  return { runner, pair, time: runner.state.finish };
}
test('最高の仕上がりで縮むのは 0.1〜0.5 秒。ふり返りの見込みもそれに近く、記録から同じレースを再現できる', (t) => {
  const cuts = [];
  for (const [i, horse] of HORSES.entries()) {
    const [plain, best] = [drive(0, 11 + i, horse.id), drive(1, 11 + i, horse.id)];
    cuts.push(plain.time - best.time);
    const { runner, pair } = best;
    const found = review(runner.marks, runner.presses, runner.field, mounted(pair.horse, pair.jockey.skill));
    assert.ok(found.tuned > 0.05 && found.tuned < 0.6, `見込み ${found.tuned}`);
    const ticks = Math.round((runner.state.t + 3) / STEP);
    assert.equal(replay(runner.tape, ticks).entries[0].state.finish, best.time);
  }
  const mean = cuts.reduce((a, b) => a + b) / cuts.length;
  t.diagnostic(`縮んだ秒数: 平均 ${mean.toFixed(2)}、${cuts.map((c) => c.toFixed(2)).join('・')}`);
  assert.ok(mean > 0.1 && mean < 0.5 && Math.min(...cuts) > 0);
});

test('仕上がりの言葉は、何が残ったかも伝える', () => {
  assert.match(verdictOf({ spirit: 0, flesh: 0 }).title, /最高/);
  assert.match(verdictOf({ spirit: -0.4, flesh: 0 }).note, /疲れ/);
  assert.match(verdictOf({ spirit: 0.8, flesh: 0 }).note, /元気が余った.*いつもどおり/);
  assert.match(verdictOf({ spirit: 0, flesh: 0.4 }).note, /重い/);
});

test('途中経過を馬ごとに残す。壊れた記録でも、新しい体調から始められる', () => {
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert.equal(readCamp('honey'), null);
  const camp = openCamp('honey');
  assert.deepEqual(openCamp('honey'), camp);
  saveCamp('dusty', { spirit: 0.1, flesh: -0.2, day: 2 });
  saveCamp('honey', null);
  assert.equal(readCamp('honey'), null);
  assert.deepEqual(readCamp('dusty'), { spirit: 0.1, flesh: -0.2, day: 2 });
  for (const broken of ['{', 'null', '3', '{"honey":null}', '{"honey":{"spirit":"x","flesh":0,"day":1}}', '{"honey":{"spirit":0,"flesh":0,"day":9}}']) {
    kept.set('western-race:camp', broken);
    assert.equal(readCamp('honey'), null);
    assert.equal(openCamp('honey').day, 0);
  }
  delete globalThis.localStorage;
});
