/** Sunset Derby（段階3）: 8 頭のレースの決まりの試験 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closest, load, race, skilled } from './western-race-field-kit.mjs';

const { ABREAST, BODY, allStopped, lineUp, placeOf, stepField, surround, wayOut } = await load('race/field.ts');
const { ALONE, drain, gateIn, progress, step } = await load('race/race.ts');
const { LENGTH, MARGIN, RUNOUT, halfWidth } = await load('race/course.ts');
const { SOILS, centreOf, footingAt, layGround } = await load('race/ground.ts');
const { HORSES, RED_MESA } = await load('race/horses.ts');
const { pairOf } = await load('race/pair.ts');
const { Runner, replay } = await load('race/runner.ts');
const { toeOnGround, poseHorse, jointGap } = await load('motion/horse.ts');
const PAIR = pairOf('clara', 'red-mesa');
const still = { steer: 0, rein: false };

test('左右に激しく寄せ続けても、馬どうしがすり抜けず、柵も越えず、道の続くうちに止まる', () => {
  let tight = Infinity;
  // 後ろの 5 つは、ゴール後の減速中に重なったことのある組み合わせ
  for (const seed of [...Array.from({ length: 20 }, (_, i) => i + 1), 2064, 2106, 2118, 2178, 2198]) {
    // 乱暴な乗り方: ずっと片側へ寄せる、大きく振る、急に抑える
    const policy = (s, _, i) => ({ push: seed % 3 > 0, spur: i % 900 === 0, rein: seed % 4 === 1 && i % 700 < 200, steer: seed % 2 ? Math.sign(Math.sin(i / (90 + seed * 9))) : seed % 4 ? 1 : -1 });
    const end = race({ seed, player: PAIR, policy }, (f, i) => {
      if (i % 3) return;
      tight = Math.min(tight, closest(f));
      assert.ok(tight > 0, `体が重なった seed=${seed} t=${f.entries[0].state.t}`);
      for (const { state: { run } } of f.entries) assert.ok(Math.abs(run.y) < halfWidth(run.x) - MARGIN + 0.2, `柵を越えた seed=${seed} x=${run.x} y=${run.y}`);
    }, allStopped);
    for (const e of end.entries) assert.ok(progress(e.state) > LENGTH && progress(e.state) < LENGTH + RUNOUT);
  }
});

test('馬群の中でも、8 頭とも蹄が滑らず、関節が外れない', () => {
  const landed = HORSES.map(() => [null, null, null, null]);
  race({ seed: 5, player: PAIR, policy: (s, way, i) => ({ push: true, steer: Math.sign(Math.sin(i / 200)) }) }, (f, i) => {
    if (i % 4) return;
    f.entries.forEach(({ state: { run } }, k) => poseHorse(run).legs.forEach((leg, n) => {
      assert.ok(jointGap(leg, n) < 0.01);
      if (!leg.planted) { landed[k][n] = null; return; }
      const toe = toeOnGround(run, leg);
      const first = (landed[k][n] ??= toe);
      assert.ok(Math.hypot(...toe.map((v, a) => v - first[a])) < 0.002, `蹄が滑った 馬${k}`);
    }));
  });
});

test('種と操作の記録から、同じレースを再現できる', () => {
  const runner = new Runner(PAIR, 77);
  const script = { 500: () => runner.steer(0.7), 760: () => runner.act('push'), 900: () => runner.steer(-1), 1300: () => runner.rein(true), 1500: () => runner.rein(false), 2100: () => runner.act('spur') };
  for (let i = 0; i < 3000; i++) { script[i]?.(); runner.advance(1 / 120 + 1e-12); }
  assert.deepEqual(replay(runner.tape, 3000), runner.field);
  assert.notDeepEqual(lineUp({ seed: 1, player: PAIR }).ground, lineUp({ seed: 2, player: PAIR }).ground);
});

test('路面: どのレースにも 3 種類があり、道からはみ出さず、重ならない', () => {
  for (let seed = 0; seed < 200; seed++) {
    const ground = layGround(seed);
    assert.deepEqual(new Set(ground.map((p) => p.soil)).size, Object.keys(SOILS).length, `seed=${seed}`);
    for (const p of ground) {
      const x = (p.from + p.to) / 2;
      assert.ok(Math.abs(centreOf(p, x)) <= halfWidth(x) - MARGIN);
      assert.equal(footingAt(ground, x, centreOf(p, x)).soil, p.soil);
    }
  }
});

test('固い轍は速く、深い砂は消耗し、ぬかるみは加速が鈍る', () => {
  const at = (soil) => {
    const ground = [{ soil, from: -50, to: 900, at: 0, half: 3 }];
    let s = gateIn();
    for (let i = 0; i < 120 * 23; i++) s = step(s, still, RED_MESA, { ...ALONE, footing: footingAt(ground, s.run.x, s.run.y) });
    return s;
  };
  const [rut, sand, mud] = [at('rut'), at('sand'), at('mud')];
  assert.ok(rut.run.x > sand.run.x + 5 && rut.run.x > mud.run.x + 5);
  assert.ok(sand.stamina < rut.stamina - 1);
  assert.ok(footingAt([{ soil: 'mud', from: 0, to: 50, at: 0, half: 2 }], 25, 0).grip < 0.5);
});

/** 2 頭だけを決まった所に置く */
function pair(dx, dy, v = [16, 16]) {
  const f = lineUp({ seed: 3, player: PAIR });
  return { ...f, ground: [], entries: f.entries.slice(0, 2).map((e, i) => ({ ...e, mind: null, state: { ...e.state, t: 9, run: { ...e.state.run, x: 200 + i * dx, y: i * dy, v: v[i] } } })) };
}

test('前の馬の後ろは消耗が減り、追突しない。横がふさがると寄れない', () => {
  const [behind] = surround(pair(BODY + 2.5, 0));
  assert.ok(behind.draft > 0.8);
  assert.ok(drain(16, false, RED_MESA, { ...behind, fret: 0, press: 0 }) < drain(16, false) * 0.75);
  assert.equal(surround(pair(BODY + 2.5, 3))[0].draft, 0);
  assert.ok(surround(pair(BODY + 0.4, 0, [17, 12]))[0].cap < 13);
  assert.ok(surround(pair(0, 1.4))[0].hi <= 1.4 - ABREAST + 0.01);
});

test('前がつまると、空いている側を知らせる', () => {
  assert.deepEqual(wayOut(pair(20, 0), 0), { blocked: false, open: 0 });
  assert.equal(wayOut(pair(4.5, 0), 0).blocked, true);
  assert.equal(wayOut(pair(4.5, 0.4), 0).open, -1);
  assert.equal(wayOut(pair(4.5, -0.4), 0).open, 1);
});

test('相手は、プレイヤーと同じ決まりで走る。気合いは 3 回まで、体力は 0 から 100', () => {
  const f = race({ seed: 9, player: null }, (q) => q.entries.forEach((e) => assert.ok(e.state.stamina >= 0 && e.state.stamina <= 100)));
  for (const { state } of f.entries) {
    assert.ok(state.spurs >= 0 && state.finish > 50);
    assert.ok(state.taps.just + state.taps.good > 10);
  }
  // 1 頭だけで並べると、相手も路面もない
  const solo = lineUp({ seed: 9, player: PAIR, solo: true });
  assert.equal(solo.entries.length, 1);
  assert.deepEqual(stepField(solo, still).entries[0].state, step(gateIn(), still));
});

test('腕しだいで着順が変わる: 何もしなければ最下位、配分してよけられれば上位', () => {
  let [idle, good] = [0, 0];
  for (let seed = 1; seed <= 10; seed++) {
    idle += placeOf(race({ seed, player: PAIR }), 0) / 10;
    good += placeOf(race({ seed, player: PAIR, policy: skilled }), 0) / 10;
  }
  assert.ok(idle > 7.5, `何もしない ${idle} 着`);
  assert.ok(good < 3.5, `うまい ${good} 着`);
});
