/** Sunset Derby（段階4）: 騎手 6 人と馬 8 頭の、48 通りの組の試験 */
import './ts-resolve.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './western-race-field-kit.mjs';

const { HORSES } = await load('race/horses.ts');
const { JOCKEYS, LOCALS, PLAIN } = await load('race/jockeys.ts');
const { describe, moodOf, mounted, pairOf } = await load('race/pair.ts');
const { lineUp } = await load('race/field.ts');
const { ALONE, STEP, act, beatAt, gateIn, progress, step, stopped } = await load('race/race.ts');
const { LENGTH, MARGIN, halfWidth } = await load('race/course.ts');
const { Lab } = await load('motion/lab.ts');
const { riderOf } = await load('riders.ts');

const still = { steer: 0, rein: false };
const PAIRS = JOCKEYS.flatMap((j) => HORSES.map((h) => pairOf(j.id, h.id)));
const as = (jockey, horse) => mounted(...((p) => [p.horse, p.jockey.skill])(pairOf(jockey, horse)));
/** 決まった操作で、条件を満たすまで走らせる */
function ride(horse, { hold = () => still, around = ALONE, push = false }, until, each = () => {}) {
  let s = gateIn();
  let beat = -1;
  for (let i = 0; !until(s); i++) {
    assert.ok(i < 100 / STEP, '終わらない');
    // 拍ちょうどに追う
    const b = Math.floor(beatAt(s.run));
    if (push && b > beat) { s = act(s, 'push', horse); beat = b; }
    s = step(s, hold(s, i), horse, around);
    each(s, i);
  }
  return s;
}

for (const jockey of JOCKEYS) {
  test(`${jockey.name}: 8 頭のどれに乗っても、左右に振っても、崩れずに走り切って止まる`, () => {
    for (const { horse } of PAIRS.filter((p) => p.jockey === jockey)) {
      const lab = new Lab(riderOf(jockey.id), 0);
      const worst = { hoof: 0, seat: 0, foot: 0, hand: 0, joint: 0 };
      const end = ride(mounted(horse, jockey.skill), {
        push: true,
        hold: (s, i) => ({ steer: Math.floor(i / 130) % 2 ? 1 : -1, rein: progress(s) > 300 && progress(s) < 380 }),
      }, stopped, (s, i) => {
        assert.ok(Math.abs(s.run.y) <= halfWidth(s.run.x) - MARGIN + 0.15, `柵を越えた ${horse.name}`);
        if (i % 9) return;
        lab.state = s.run;
        const d = lab.drift(lab.snapshot());
        for (const k of Object.keys(worst)) worst[k] = Math.max(worst[k], d[k]);
      });
      assert.ok(end.finish > 48 && end.finish < 70, `${horse.name} ${end.finish} 秒`);
      assert.ok(Math.max(worst.hoof, worst.seat, worst.foot, worst.hand) < 0.001, `${horse.name} ${JSON.stringify(worst)}`);
      assert.ok(worst.joint < 0.008, `${horse.name} ${JSON.stringify(worst)}`);
    }
  });
}

test('組の割り当て: 毎回 8 人が 8 頭に 1 人ずつ乗り、選んだ組は先頭に入る。組が変わっても路面と自分の位置は同じ', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const pair = PAIRS[seed % PAIRS.length];
    const f = lineUp({ seed, player: pair });
    assert.equal(f.entries[0].horse.id, pair.horse.id);
    assert.equal(f.entries[0].jockey.id, pair.jockey.id);
    assert.equal(f.entries[0].mind, null);
    assert.equal(new Set(f.entries.map((e) => e.horse.id)).size, 8);
    assert.equal(new Set(f.entries.map((e) => e.jockey.id)).size, 8);
    f.entries.slice(1).forEach((e) => seen.add(`${e.jockey.id}/${e.horse.id}`));
    const other = lineUp({ seed, player: PAIRS[0] });
    assert.deepEqual(other.ground, f.ground);
    assert.equal(other.entries[0].state.run.y, f.entries[0].state.run.y);
  }
  assert.ok(seen.size > 55, `相手の組が ${seen.size} 通りしか出ない`);
  assert.equal(JOCKEYS.length + LOCALS.length, HORSES.length);
});

test('相性: ふつうの腕の騎手は馬の能力を変えず、クララはコヨーテをなだめて消耗を減らす', () => {
  const calm = HORSES.find((h) => h.id === 'red-mesa');
  assert.deepEqual(mounted(calm, PLAIN), calm);
  const tired = (j) => ride(as(j, 'coyote'), { push: true }, (s) => progress(s) > 500).stamina;
  assert.ok(tired('clara') > tired('elijah') + 2, `${tired('clara')} ${tired('elijah')}`);
  assert.ok(moodOf(pairOf('clara', 'coyote')) < moodOf(pairOf('elijah', 'coyote')));
  // どの組にも言葉があり、数字は出さない
  for (const p of PAIRS) {
    const { mood, note } = describe(p);
    assert.ok(mood && note);
    assert.doesNotMatch(mood + note, /[0-9]/);
  }
  assert.ok(new Set(PAIRS.map((p) => JSON.stringify(describe(p)))).size >= 20);
});

test('騎手の得意と苦手が、走りに出る', () => {
  const at = (j, t, more = {}) => ride(as(j, 'starfall'), more, (s) => s.t > t);
  // サムは出足がよく、ルースは遅い
  assert.ok(at('sam', 4).run.x > at('mateo', 4).run.x + 0.5 && at('mateo', 4).run.x > at('ruth', 4).run.x);
  // 深い砂ではルースの消耗が小さい
  const sand = { around: { ...ALONE, footing: { soil: 'sand', shift: -0.4, toll: 1.3, grip: 0.8 } }, push: true };
  assert.ok(at('ruth', 25, sand).stamina > at('belle', 25, sand).stamina + 1);
  // 挟まれても、ベルは速さを保つ。イライジャは序盤にひるむ
  const tight = { around: { ...ALONE, press: 1 } };
  assert.ok(at('belle', 12, tight).run.v > at('elijah', 12, tight).run.v + 0.2);
  // マテオは横へ速く移り、サムは遅い
  const side = (j) => Math.abs(ride(as(j, 'starfall'), { hold: (s) => ({ steer: s.t > 8 ? 1 : 0, rein: false }) }, (s) => s.t > 9.5).run.y);
  assert.ok(side('mateo') > side('clara') + 0.3 && side('clara') > side('sam') + 0.3, `${side('mateo')} ${side('clara')} ${side('sam')}`);
  // 最後の 200m は、イライジャが伸びる
  const home = (j) => { let from = 0; const s = ride(as(j, 'starfall'), { push: true, hold: (q) => ({ steer: 0, rein: progress(q) < 450 && q.t > 5 }) }, (q) => q.finish !== null, (q) => { if (!from && progress(q) > LENGTH - 200) from = q.t; }); return s.finish - from; };
  assert.ok(home('elijah') < home('mateo') - 0.05, `${home('elijah')} ${home('mateo')}`);
});
