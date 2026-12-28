/** Sunset Derby（段階5）: リプレイと、立っている人の姿勢の試験 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './western-race-field-kit.mjs';

const { Runner } = await load('race/runner.ts');
const { Rerun, SHOTS, sinceWin } = await load('race/rerun.ts');
const { STEP, progress } = await load('race/race.ts');
const { allHome } = await load('race/field.ts');
const { HORSES } = await load('race/horses.ts');
const { JOCKEYS } = await load('race/jockeys.ts');
const { EASY, OPEN, mixArm, standing } = await load('motion/stand.ts');
const { build, BALL } = await load('motion/rider.ts');
const { dist, place } = await load('motion/vec.ts');

const own = (f) => f.entries[0].state;
const FRAME = 1 / 60;

/** でたらめに操作して、画面と同じように 1 コマずつ走らせる */
function ride(seed, solo = false) {
  const runner = new Runner({ jockey: JOCKEYS[seed % 6], horse: HORSES[seed % 8] }, seed);
  if (solo) runner.restart(seed, true);
  let r = seed;
  const random = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 40; i++) runner.wait(FRAME);
  for (let i = 0; !allHome(runner.field) || own(runner.field).t - own(runner.field).finish < 3; i++) {
    assert.ok(i < 100 / FRAME, '終わらない');
    if (random() < 0.03) runner.act('push');
    if (random() < 0.002) runner.act('spur');
    if (random() < 0.02) runner.steer(random() * 2 - 1);
    if (random() < 0.01) runner.rein(random() < 0.2);
    runner.advance(FRAME);
  }
  return runner;
}

for (const [name, seed, solo] of [['8 頭', 11, false], ['8 頭（別の種）', 46, false], ['1 頭の練習', 5, true]]) {
  test(`リプレイ: ${name}のレースの見どころを、同じ走りで最後まで見せる`, () => {
    const runner = ride(seed, solo);
    const before = runner.field;
    const rerun = new Rerun(runner.marks, runner.tape.inputs);
    const seen = new Set();
    let time = 0;
    let home = null;
    while (!rerun.done) {
      seen.add(rerun.id);
      rerun.advance(FRAME);
      if (own(rerun.field).finish !== null) home = rerun.field;
      time += FRAME;
      assert.ok(time < 60, 'リプレイが長すぎる');
    }
    assert.deepEqual([...seen], SHOTS.map((s) => s.id));
    assert.ok(time > 15, `リプレイが短すぎる ${time}`);
    assert.ok(home);
    home.entries.forEach((e, i) => {
      if (e.state.finish !== null) assert.equal(e.state.finish, before.entries[i].state.finish);
    });
    assert.equal(own(home).finish, own(before).finish);
    // 見た後も、走り終えたレースはそのまま残る
    assert.equal(runner.field, before);
  });
}

test('リプレイ: 途中の控えから始めても、場面の始まりの位置が正しく、飛ばして終われる', () => {
  const runner = ride(23);
  const rerun = new Rerun(runner.marks, runner.tape.inputs);
  assert.ok(own(rerun.field).t < 0 && own(rerun.field).t >= -1.01 - 60 * STEP);
  rerun.skip();
  assert.equal(rerun.id, 'side');
  assert.ok(progress(own(rerun.field)) > 330 && progress(own(rerun.field)) < 345);
  rerun.skip();
  rerun.skip();
  assert.equal(rerun.id, 'finish');
  assert.ok(sinceWin(rerun.field) < 0, 'ゴールの前から見せる');
  rerun.skip();
  assert.ok(rerun.done);
});

test('立っている人: 腕をどう動かしても、足の裏は地面に着き、骨の長さは変わらない', () => {
  const b = build(1.75, 0.38);
  const up = { hand: [0.12, 0.98, 0.02], thumb: [0, 0, 1] };
  for (let i = 0; i <= 20; i++) {
    const p = standing(b, { ...OPEN, arms: [EASY(-1), mixArm(EASY(1), up, i / 20)], lean: i / 4, chin: 6 });
    for (const k of [0, 1]) {
      const sole = place(p.foot[k], BALL);
      assert.ok(Math.abs(sole[1]) < 0.02, `足の裏 ${sole[1]}`);
      const { shoulder, elbow, wrist, hipJoint, knee, ankle } = p.joints;
      for (const [a, c, long] of [[shoulder, elbow, b.upperArm], [elbow, wrist, b.foreArm], [hipJoint, knee, b.thigh], [knee, ankle, b.shin]]) {
        assert.ok(Math.abs(dist(a[k], c[k]) - long) < 1e-6);
      }
      assert.ok(dist(ankle[k], p.foot[k].o) < 0.002, '足首が離れる');
      for (const f of [p.hand[k], p.foot[k]]) for (const axis of [f.x, f.y, f.z]) assert.ok(axis.every(Number.isFinite) && Math.abs(Math.hypot(...axis) - 1) < 1e-6);
    }
  }
});
