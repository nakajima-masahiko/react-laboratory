/** Sunset Derby（段階1）の、描画に依存しない部分の試験。node の型除去で TypeScript を直接読む */
import './ts-resolve.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = new URL('../src/experiments/western-race/', import.meta.url);
const load = (path) => import(new URL(path, root).href);
const { advance, duty, gaitFor, settled, standing, strideLength, touch, LEGS, HOME, MAX_SPEED } = await load('motion/gait.ts');
const { poseHorse, jointGap } = await load('motion/horse.ts');
const { poseRider } = await load('motion/rider.ts');
const { Lab, FRAME } = await load('motion/lab.ts');
const { RIDERS } = await load('riders.ts');

const DT = 1 / 120;
/** 止まる → 常歩 → 速歩 → 駈歩 → 襲歩 → 急に落とす → 止まる */
const COURSE = [[0, 1], [1.7, 4], [3.8, 4], [7, 4], [16, 7], [18, 2], [3.8, 6], [12, 4], [0, 9]];
function* ride(lab, step = DT) {
  for (const [speed, seconds] of COURSE) {
    lab.target = speed;
    for (let t = 0; t < seconds; t += step) {
      lab.advance(step);
      yield lab.snapshot();
    }
  }
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

for (const rider of RIDERS) {
  test(`${rider.name}: どの速さでも、速さを変える途中でも、蹄が滑らず、腰・足・手が離れない`, () => {
    const lab = new Lab(rider, 0);
    const worst = { hoof: 0, seat: 0, foot: 0, hand: 0, joint: 0 };
    for (const snap of ride(lab)) {
      const d = lab.drift(snap);
      for (const k of Object.keys(worst)) worst[k] = Math.max(worst[k], d[k]);
    }
    assert.ok(worst.hoof < 0.001, `蹄の滑り ${worst.hoof} m`);
    assert.ok(worst.seat < 0.001, `腰と鞍 ${worst.seat} m`);
    assert.ok(worst.foot < 0.001, `足とあぶみ ${worst.foot} m`);
    assert.ok(worst.hand < 0.001, `手と手綱 ${worst.hand} m`);
    assert.ok(worst.joint < 0.008, `馬の関節の外れ ${worst.joint} m`);
  });
}

test('ずれの測定は、本当にずれたときに気づく', () => {
  const lab = new Lab(RIDERS[0], 16);
  const { rider, ...rest } = lab.snapshot();
  const shift = (f) => ({ ...f, o: [f.o[0], f.o[1] + 0.03, f.o[2]] });
  const broken = { ...rider, pelvis: shift(rider.pelvis), shin: rider.shin.map(shift), foreArm: rider.foreArm.map((f) => ({ ...f, o: [f.o[0], f.o[1], f.o[2] + 0.03] })) };
  const d = new Lab(RIDERS[0], 16).drift({ ...rest, rider: broken });
  assert.ok(d.seat > 0.02 && d.foot > 0.02 && d.hand > 0.015, JSON.stringify(d));
  lab.drift(lab.snapshot());
  const slid = lab.snapshot();
  assert.ok(slid.horse.legs.some((l) => l.planted));
  slid.state = { ...slid.state, x: slid.state.x + 0.02 };
  assert.ok(lab.drift(slid).hoof > 0.015);
});

test('騎手を走りの途中で入れ替えても、馬の走りは変わらず、ずれも出ない', () => {
  const [a, b] = [new Lab(RIDERS[0], 16), new Lab(RIDERS[0], 16)];
  for (let i = 0; i < 240; i++) {
    if (i % 20 === 0) b.ride(RIDERS[(i / 20) % RIDERS.length]);
    a.advance(DT);
    b.advance(DT);
    const [p, q] = [a.snapshot(), b.snapshot()];
    assert.deepEqual(p.horse, q.horse);
    const d = b.drift(q);
    assert.ok(Math.max(d.hoof, d.seat, d.foot, d.hand) < 0.001, JSON.stringify(d));
  }
});

test('歩様: 着く順と、四肢が浮く間', () => {
  const g = gaitFor(16);
  const order = LEGS.map((_, i) => i).sort((p, q) => touch(p, g) - touch(q, g)).map((i) => LEGS[i]);
  assert.deepEqual(order, ['LH', 'RH', 'LF', 'RF']);
  const airborne = (v) => {
    let s = settled(v);
    let up = 0;
    const n = 2000;
    for (let i = 0; i < n; i++) {
      s = advance(s, 1 / 480, v);
      if (s.hooves.every((h) => !h.planted)) up++;
    }
    return up / n;
  };
  assert.ok(Math.abs(airborne(16) - 0.28) < 0.05, `襲歩で浮く割合 ${airborne(16)}`);
  assert.equal(airborne(1.7), 0);
  assert.ok(Math.abs(strideLength(16) - 7) < 0.5);
  assert.ok(duty(0, 16) > duty(2, 16));
});

test('動きが飛ばない: 骨の位置が 1 コマで不自然に跳ねない', () => {
  // 馬の走りは騎手によらないので 1 度だけ走らせ、同じ瞬間に全員を乗せて測る
  const all = RIDERS.map(() => ({ past: [], worst: { a: 0 } }));
  for (const { state, horse } of ride(new Lab(RIDERS[0], 0), 1 / 960)) {
    const calm = poseHorse(state, true);
    RIDERS.forEach((rider, n) => {
      const seen = all[n];
      const { past } = seen;
      const r = poseRider(rider.build, state, horse, calm);
      const now = {};
      if (n === 0) horse.legs.forEach((l, i) => l.joints.forEach((p, k) => { now[`${LEGS[i]}${k}`] = p; }));
      if (n === 0) now.poll = horse.head.o;
      Object.entries(r.joints).forEach(([k, v]) => { if (Array.isArray(v[0])) { now[`${k}0`] = v[0]; now[`${k}1`] = v[1]; } else now[k] = v; });
      if (past.length === 2) {
        for (const k of Object.keys(now)) {
          const [a, b, c] = [past[0][k], past[1][k], now[k]];
          const jump = dist([2 * b[0] - a[0], 2 * b[1] - a[1], 2 * b[2] - a[2]], c);
          if (jump > seen.worst.a) seen.worst = { a: jump, k, v: state.v, g: state.g, t: state.t };
        }
      }
      seen.past = [...past.slice(-1), now];
    });
  }
  // 刻みを細かくしても残るずれは、姿勢の飛び。地面を蹴る瞬間の速さの変化は、この刻みなら 2cm に届かない
  RIDERS.forEach((r, n) => assert.ok(all[n].worst.a < 0.02, `${r.name} ${JSON.stringify(all[n].worst)}`));
});

test('体の曲がり: 腕節は逆に曲がらず、飛節・騎手の膝と肘は無理のない範囲', () => {
  const angle = (a, b, c) => {
    const [u, w] = [a.map((v, i) => v - b[i]), c.map((v, i) => v - b[i])];
    const d = u.reduce((s, v, i) => s + v * w[i], 0) / Math.hypot(...u) / Math.hypot(...w);
    return 180 - (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI;
  };
  for (const rider of RIDERS) for (let v = 0; v <= MAX_SPEED; v += 1) {
    let s = settled(v);
    for (let i = 0; i < 90; i++) {
      s = advance(s, DT, v);
      const horse = poseHorse(s);
      horse.legs.forEach((l, i) => {
        const flex = (l.flex * 180) / Math.PI;
        assert.ok(flex >= 0 && flex < (i < 2 ? 105 : 140), `${LEGS[i]} ${flex} v=${v}`);
        if (i >= 2) {
          // 腕節は、肘と球節を結ぶ線より前に出る
          const [, , elbow, knee, fetlock] = l.joints;
          const t = (elbow[1] - knee[1]) / (elbow[1] - fetlock[1]);
          if (l.planted) assert.ok(knee[2] <= elbow[2] + (fetlock[2] - elbow[2]) * t + 1e-6);
          assert.ok(l.sling < 0.09, `肩のつり ${l.sling} v=${v}`);
        }
        assert.ok(l.toe[1] > -0.001, `蹄が地面に潜る ${l.toe[1]} v=${v}`);
        assert.ok(jointGap(l, i) < 0.008);
      });
      const { joints: j } = poseRider(rider.build, s, horse, poseHorse(s, true));
      for (const k of [0, 1]) {
        const knee = angle(j.hipJoint[k], j.knee[k], j.ankle[k]);
        const elbow = angle(j.shoulder[k], j.elbow[k], j.wrist[k]);
        assert.ok(knee > 25 && knee < 90, `膝 ${knee}`);
        assert.ok(elbow > 20 && elbow < 148, `肘 ${elbow}`);
      }
    }
  }
});

test('馬が上下しても、騎手の頭の揺れは腰の半分より小さい', () => {
  for (const rider of RIDERS) {
    const lab = new Lab(rider, 16);
    const span = { hip: [9, -9], crown: [9, -9] };
    for (let i = 0; i < 120; i++) {
      lab.advance(DT);
      const { joints } = lab.snapshot().rider;
      for (const k of ['hip', 'crown']) span[k] = [Math.min(span[k][0], joints[k][1]), Math.max(span[k][1], joints[k][1])];
    }
    const size = (k) => span[k][1] - span[k][0];
    assert.ok(size('crown') < size('hip') / 2, JSON.stringify(span));
  }
});

test('止まると四本の脚をそろえ、止まったままでいる', () => {
  let s = settled(16);
  s = advance(s, 12, 0);
  assert.equal(s.v, 0);
  s.hooves.forEach((h, i) => {
    assert.ok(h.planted);
    assert.ok(Math.abs(h.ground - s.x - (i < 2 ? HOME.hind : HOME.fore)) < 0.03);
  });
  assert.equal(advance(s, 2, 0).phase, s.phase);
  assert.ok(standing().hooves.every((h) => h.planted));
});

test('コマ送り: 進めて戻すと、同じ姿勢に戻る', () => {
  const lab = new Lab(RIDERS[1], 16);
  const before = lab.snapshot();
  for (let i = 0; i < 30; i++) lab.next();
  assert.ok(Math.abs(lab.state.t - before.state.t - 30 * FRAME) < 1e-9);
  for (let i = 0; i < 30; i++) assert.ok(lab.back());
  assert.deepEqual(lab.snapshot(), before);
  assert.equal(lab.back(), false);
});
