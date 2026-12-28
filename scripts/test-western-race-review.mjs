/** Sunset Derby: ゴールの後のふり返りの試験。わざと下手に走らせ、その下手なところを言い当てるかを見る */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './western-race-field-kit.mjs';

const { Runner } = await load('race/runner.ts');
const { review, WORTH } = await load('race/review.ts');
const { lessonOf, marksOf, followUp } = await load('ui/advice.ts');
const { STEP, beatAt, beatTime, inRhythm, progress } = await load('race/race.ts');
const { allHome, placeOf, wayOut } = await load('race/field.ts');
const { FIRST_PAIR } = await load('race/pair.ts');
const { dice } = await load('race/random.ts');

/** 画面と同じ Runner で走らせる。bias は拍からのずれ、jitter はそのむら（秒） */
function drive(policy, { seed = 5, bias = 0, jitter = 0.05, solo = false } = {}) {
  const r = dice(seed * 31 + 7);
  const runner = new Runner(FIRST_PAIR, seed);
  if (solo) runner.restart(seed, true);
  let [done, off] = [-1, bias];
  for (let i = 0; !allHome(runner.field); i++) {
    assert.ok(i < 100 / STEP);
    const s = runner.state;
    const p = policy(s, wayOut(runner.field, 0).open * 0.8);
    if (p.push && inRhythm(s)) {
      const b = beatAt(s.run) - off / beatTime(s.run);
      const k = Math.round(b);
      if (k !== done && b >= k && b - k < 0.1) { runner.act('push'); done = k; off = bias + (r() + r() - 1) * 2 * jitter; }
    }
    if (p.mash && i % 30 === 0) runner.act('push');
    if (p.spur) runner.act('spur');
    runner.steer(p.steer ?? 0);
    runner.rein(p.rein ?? false);
    runner.advance(STEP + 1e-12);
  }
  const found = review(runner.marks, runner.presses, runner.field);
  assert.ok(found);
  return { r: found, lesson: lessonOf(found), time: runner.state.finish, place: placeOf(runner.field, 0) };
}
const home = (s) => progress(s) > 610;
const paced = (s, steer) => ({ steer, push: s.drive < 0.5 || home(s) });

const FAULTS = [
  ['一度も追わない', () => ({}), {}, 'pace', /もっと使う/],
  ['前半から追い続ける', (s, steer) => ({ steer, push: true }), {}, 'pace', /前半の「追う」を減らし/],
  ['抑えすぎて余らせる', (s, steer) => ({ steer, push: progress(s) > 500, rein: progress(s) > 250 && progress(s) < 500 }), {}, 'pace', /前半から/],
  ['大通りで追わない', (s, steer) => ({ steer, push: s.drive < 0.5 && progress(s) < 600 }), {}, 'pace', /大通りで、体力を使い切る/],
  ['早く押す', paced, { bias: -0.2 }, 'beat', /待って押す/],
  ['遅く押す', paced, { bias: 0.2 }, 'beat', /早く押す/],
  ['押す瞬間がばらつく', paced, { jitter: 0.3 }, 'beat', /輪にそろえる/],
  ['連打する', () => ({ mash: true }), {}, 'beat', /1 回だけ/],
  ['体力がないのに気合いを使う', (s, steer) => ({ ...paced(s, steer), spur: progress(s) > 650 }), {}, 'spur', /余ったときだけ/],
  ['ずっと柵ぎわを走る', (s) => ({ ...paced(s, 0), steer: 1 }), {}, 'lane', /道の端/],
];
for (const [name, policy, options, lever, title] of FAULTS) {
  test(`${name} → 直す所として挙げる`, () => {
    const { r, lesson } = drive(policy, options);
    assert.equal(r.top, lever, JSON.stringify(r.gain));
    assert.match(lesson.title, title);
    assert.equal(marksOf(r).find((m) => m.lever === lever).grade === 'good', false);
  });
}

test('うまく走れば、直す所を挙げない', () => {
  const { r, lesson } = drive(paced);
  assert.equal(lesson, null, JSON.stringify(r.gain));
  assert.ok(r.zones.every((z) => Math.abs(z.own - z.model) <= 3));
});

test('操作を直さずに走らせ直すと、実際の時計とほとんど同じ', () => {
  for (const [name, policy, options] of [...FAULTS, ['配分', paced, {}], ['1 頭', paced, { solo: true }]]) for (const seed of [3, 8]) {
    const { r, time } = drive(policy, { ...options, seed });
    assert.ok(Math.abs(time - r.again) < 0.3, `${name} ${seed}: ${time} と ${r.again}`);
  }
});

test('言われたとおりに直すと、見込みに近いだけ縮み、目標ができたと伝える', () => {
  for (const seed of [3, 5, 8]) {
    const before = drive((s, steer) => ({ steer, push: true }), { seed });
    const after = drive(paced, { seed });
    const cut = before.time - after.time;
    assert.ok(Math.abs(cut - before.r.gain.pace) < 0.8, `見込み ${before.r.gain.pace} 実際 ${cut}`);
    assert.ok(after.place < before.place);
    assert.equal(followUp({ lever: 'pace', goal: '', gain: before.r.gain.pace }, after.r), 'できました！');
    assert.ok(after.r.gain.pace < WORTH);
  }
});
