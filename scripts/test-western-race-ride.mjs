/** Sunset Derby（段階2）: 1 頭で 800m を走る計算の試験 */
import './ts-resolve.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = new URL('../src/experiments/western-race/', import.meta.url);
const load = (path) => import(new URL(path, root).href);
const { STEP, SPURS, act, beatAt, beatTime, gateIn, inRhythm, progress, step, stopped } = await load('race/race.ts');
const { LENGTH, MARGIN, RUNOUT, halfWidth } = await load('race/course.ts');
const { Lab } = await load('motion/lab.ts');
const { advance, settled } = await load('motion/gait.ts');
const { poseHorse, jointGap } = await load('motion/horse.ts');
const { poseRider } = await load('motion/rider.ts');
const { RIDERS } = await load('riders.ts');

const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const still = { steer: 0, rein: false };

/**
 * 乗り手の決まり policy で走らせる。policy は { hold, push, spur } を返す。
 * push は、拍からのずれ（秒）。null なら押さない
 */
function ride(policy, each = () => {}, until = (s) => s.finish !== null) {
  let s = gateIn();
  let done = -1;
  for (let i = 0; !until(s); i++) {
    assert.ok(i < 100 / STEP, '100 秒たっても終わらない');
    const p = policy(s, i);
    if (p.push != null && inRhythm(s)) {
      const b = beatAt(s.run) - p.push / beatTime(s.run);
      const k = Math.round(b);
      if (k !== done && b >= k && b - k < 0.1) { s = act(s, 'push'); done = k; }
    }
    if (p.mash && i % 15 === 0) s = act(s, 'push');
    if (p.spur) s = act(s, 'spur');
    s = step(s, p.hold ?? still);
    each(s, i);
  }
  return s;
}
const allOut = () => ({ push: 0 });
/** 途中は手を休め、町で仕掛ける */
const paced = (s) => {
  const x = progress(s);
  return x < 600 ? { push: s.drive < 0.5 ? 0 : null } : { push: 0, spur: x > 650 };
};

test('何も操作しなくても、まっすぐ走ってゴールする', () => {
  const s = ride(() => ({}));
  assert.ok(s.finish > 55 && s.finish < 62, `${s.finish}`);
  assert.equal(s.run.y, 0);
});

test('配分した走りは、追い続ける走りより速く、連打はいちばん遅い', () => {
  const [a, b, c, d] = [paced, allOut, () => ({}), () => ({ mash: true })].map((p) => ride(p).finish);
  assert.ok(a + 0.8 < b && b < c && c < d, JSON.stringify({ a, b, c, d }));
  assert.ok(a > 50 && a < 54.5, `配分した走り ${a} 秒`);
});

test('拍: 合えば「ぴったり」、早い・遅いを見分け、同じ拍に 2 回押しても伸びない', () => {
  const at = (off) => ride(() => ({ push: off }), undefined, (s) => s.tap !== null).tap.hit;
  assert.equal(at(0), 'just');
  assert.equal(at(-0.12), 'good');
  assert.equal(at(0.12), 'good');
  assert.equal(at(-0.28), 'early');
  assert.equal(at(0.28), 'late');
  const s = ride(allOut, undefined, (q) => q.tap !== null);
  const twice = act(s, 'push');
  assert.equal(twice.tap.hit, 'hasty');
  assert.equal(twice.drive, s.drive);
  assert.ok(twice.stamina < s.stamina);
});

test('抑えると体力が戻り、気合いは 3 回まで', () => {
  let low = 100;
  const s = ride((q) => (progress(q) < 300 ? { push: 0 } : { hold: { steer: 0, rein: true } }), (q) => { low = Math.min(low, q.stamina); }, (q) => progress(q) > 420);
  assert.ok(s.stamina > low + 10, `${low} → ${s.stamina}`);
  let uses = 0;
  let before = SPURS;
  ride(() => ({ spur: true }), (q) => { if (q.spurs < before) { uses++; before = q.spurs; } });
  assert.equal(uses, SPURS);
});

test('どんな操作でも、柵を越えず、必ずゴールして、道の続くうちに止まる', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const r = random(seed * 7919);
    let hold = still;
    const s = ride((_, i) => {
      if (i % 40 === 0) hold = { steer: r() < 0.4 ? Math.sign(r() - 0.5) : r() * 2 - 1, rein: r() < 0.2 };
      return { hold: seed % 4 === 0 ? { steer: seed % 8 ? 1 : -1, rein: false } : hold, push: r() < 0.7 ? 0 : null, mash: seed % 5 === 0, spur: r() < 0.001 };
    }, (q) => {
      assert.ok(Math.abs(q.run.y) <= halfWidth(q.run.x) - MARGIN + 0.15, `柵を越えた x=${q.run.x} y=${q.run.y} seed=${seed}`);
      assert.ok(q.stamina >= 0 && q.stamina <= 100);
    }, stopped);
    assert.ok(s.finish > 48 && s.finish < 80, `${s.finish}`);
    assert.ok(progress(s) > LENGTH && progress(s) < LENGTH + RUNOUT, `止まった所 ${progress(s)}`);
  }
});

test('同じ操作なら、同じ結果になる', () => {
  assert.deepEqual(ride(paced), ride(paced));
});

for (const rider of RIDERS) {
  test(`${rider.name}: 左右に激しく動かし、追い、抑えても、蹄が滑らず、腰・足・手が離れない`, () => {
    const lab = new Lab(rider, 0);
    const worst = { hoof: 0, seat: 0, foot: 0, hand: 0, joint: 0 };
    let wide = 0;
    ride((s, i) => ({ hold: { steer: Math.floor(i / 130) % 2 ? 1 : -1, rein: progress(s) > 300 && progress(s) < 400 }, push: 0, spur: progress(s) > 620 }), (s, i) => {
      if (i % 2) return;
      lab.state = s.run;
      const d = lab.drift(lab.snapshot());
      for (const k of Object.keys(worst)) worst[k] = Math.max(worst[k], d[k]);
      wide = Math.max(wide, Math.abs(s.run.y));
    }, stopped);
    assert.ok(wide > 1, `左右の動き ${wide}`);
    assert.ok(Math.max(worst.hoof, worst.seat, worst.foot, worst.hand) < 0.001, JSON.stringify(worst));
    assert.ok(worst.joint < 0.008, JSON.stringify(worst));
  });
}

test('曲がる間も姿勢が飛ばず、関節は無理のない範囲にある', () => {
  for (const v of [9, 13, 17]) {
    let s = settled(v);
    let past = [];
    // 馬の走りは騎手によらないので、同じ瞬間に全員を乗せて測る
    for (let i = 0; i < 960 * 4; i++) {
      const wave = Math.sin(i / 300);
      s = advance(s, 1 / 960, v, { turn: 0.28 * wave, mood: Math.sin(i / 190) });
      const horse = poseHorse(s);
      const calm = poseHorse(s, true);
      const riders = RIDERS.map((r) => poseRider(r.build, s, horse, calm).joints);
      const now = [...horse.legs.flatMap((l) => l.joints), horse.head.o, ...riders.flatMap((j) => [j.crown, ...j.elbow, ...j.knee])];
      if (past.length === 2) now.forEach((p, k) => {
        const jump = Math.hypot(...p.map((c, n) => 2 * past[1][k][n] - past[0][k][n] - c));
        assert.ok(jump < 0.02, `骨 ${k} が ${jump} m 飛んだ v=${v}`);
      });
      past = [...past.slice(-1), now];
      if (i % 8) continue;
      horse.legs.forEach((l, k) => {
        assert.ok(jointGap(l, k) < 0.008, `関節の外れ v=${v}`);
        assert.ok(l.toe[1] > -0.001);
        assert.ok(l.sling < 0.1, `肩のつり ${l.sling}`);
      });
      riders.forEach((j, r) => [0, 1].forEach((k) => {
        const [a, b, c] = [j.shoulder[k], j.elbow[k], j.wrist[k]];
        const [p, q] = [a.map((x, n) => x - b[n]), c.map((x, n) => x - b[n])];
        const bend = 180 - (Math.acos(p.reduce((t, x, n) => t + x * q[n], 0) / Math.hypot(...p) / Math.hypot(...q)) * 180) / Math.PI;
        assert.ok(bend > 12 && bend < 150, `${RIDERS[r].name} 肘 ${bend}`);
      }));
    }
  }
});
