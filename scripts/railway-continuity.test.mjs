import { Scene, Matrix4 } from 'three';
import { studio } from '../src/experiments/railway-world/life/character.ts';
import { cycle } from '../src/experiments/railway-world/life/machines.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileFor } from './railway-bake.mjs';
import { departure, hillTimetable } from '../src/experiments/railway-world/life/departures.ts';
import {
  activity,
  route,
  sample,
  walkingPeriod,
  population,
  direction,
  position,
} from '../src/experiments/railway-world/life/model.ts';

const district = (i) => JSON.parse(readFileSync(fileFor(i)));
const path = route([
  district(4).streets.find((e) => e.car && e.kind === '生活' && e.a[0] === 8700 && e.a[1] === -80),
]);
const length = path.total - 32;
const key = (r) => r.seed + '/' + r.trip;
const at = (r) => sample(path, 16 + r.along, r.dir * 0.48);

function checkStep(prev, next, dt) {
  for (const r of prev) {
    const q = next.find((b) => key(b) === key(r));
    if (!q) {
      assert.ok(length - r.distance <= dt * r.speed + 1e-8, '早すぎる退場');
      continue;
    }
    assert.equal(r.dir, q.dir);
    assert.equal(r.speed, q.speed);
    assert.equal(r.speed, r.dir < 0 ? 5.2 : 3.1);
    const p = at(r),
      n = at(q);
    assert.ok(Math.abs(Math.hypot(n.x - p.x, n.z - p.z) - dt * r.speed) < 1e-8);
    assert.ok(Math.abs((q.along - r.along) * r.dir - dt * r.speed) < 1e-8);
    assert.ok(Math.abs(q.distance - r.distance - dt * r.speed) < 1e-8);
  }
  for (const n of next)
    if (!prev.some((r) => key(r) === key(n))) assert.ok(n.distance <= dt * n.speed + 1e-8, '途中から出現');
}

test('東坂 13:29:59〜13:30:01 と外部レビューの 809.99→810、60 Hz', () => {
  for (const t of [2, 35, 97.7, 999.125]) {
    for (const rate of [1 / 60, 0.6]) {
      const draw = hillTimetable(length);
      let prev = draw(t - 1, 810 - rate, true);
      for (let frame = -59; frame <= 60; frame++) {
        const next = draw(t + frame / 60, 810 + (frame / 60) * rate, true);
        checkStep(prev, next, 1 / 60);
        prev = next;
      }
    }
  }
});

test('朝→昼→夕方、閾値の両側で出発だけが変化し、経路端で交代する', () => {
  function day() {
    const draw = hillTimetable(length);
    const log = [];
    let prev = draw(0, 420, true);
    assert.ok(prev.length === 4 && prev.every((r) => r.dir === -1));
    for (let frame = 1; frame <= 1400; frame++) {
      const minute = Math.min(990, 420 + frame * 0.6);
      const next = draw(frame / 10, minute, activity('school', minute) > 0.16);
      checkStep(prev, next, 0.1);
      if (frame % 10 === 0) log.push(next);
      prev = next;
    }
    assert.ok(prev.length === 4 && prev.every((r) => r.dir === 1));
    assert.ok(log.some((batch) => batch.some((r) => r.dir === 1) && batch.some((r) => r.dir === -1)));
    return log;
  }
  assert.deepEqual(day(), day());
});

test('東坂の停止、再開、景観ジャンプと巻き戻し', () => {
  const draw = hillTimetable(length);
  const initial = draw(97.7, 809.99, true);
  assert.deepEqual(draw(97.7, 810, true), initial);
  checkStep(initial, draw(97.8, 810.1, true), 0.1);
  assert.deepEqual(draw(97.8, 990, true), hillTimetable(length)(97.8, 990, true));
  assert.deepEqual(draw(50, 810, true), hillTimetable(length)(50, 810, true));
  assert.deepEqual(draw(50, 1260, false), []);
});

test('通勤と通学は一行程の途中で反転せず、バスの乗車枠は次便で更新', () => {
  for (const id of [0, 2, 4]) {
    const flow = population(district(id)).find((f) => ['office', 'school', 'estate'].includes(f.id));
    const { seed, start } = flow.agents[0];
    const heading = departure(),
      boundary = 720 + ((seed * 71) % 181),
      period = walkingPeriod(flow, 0);
    const end = period * (1 - start);
    const walk = (t, m) =>
      position(
        flow,
        0,
        t,
        heading(Math.floor((t + period * start) / period), t, m, direction(flow, m, seed)),
      );
    const a = walk(end / 2, boundary - 0.01),
      b = walk(end / 2 + 1 / 60, boundary);
    assert.equal(a.dir, b.dir);
    assert.ok(Math.abs(a.d - b.d) < 0.04);
    assert.equal(walk(end + 0.1, boundary + 1).dir, -a.dir);
  }
  const load = departure();
  assert.equal(load(0, 8, 1200, 0.3), 0.3);
  assert.equal(load(0, 13, 1210, 0.24), 0.3);
  assert.equal(load(1, 32, 1220, 0.17), 0.17);
});

test('近景の両足とペダルが揃い、車輪が走行距離に応じて前転する', () => {
  const rig = studio(new Scene());
  const matrix = new Matrix4();
  function inspect(distance) {
    const parts = [];
    rig.begin();
    rig.place(0, 0, 0, 0);
    cycle({ ...rig, add: (...args) => parts.push(args) }, distance, true);
    rig.person('student', 0, 'cycle', distance, 0, 0);
    const pedals = parts.filter((p) => p[3] === 0.17 && p[4] === 0.04);
    assert.equal(pedals.length, 2);
    for (const [x, y, z] of pedals) {
      let matched = false;
      for (let i = 0; i < rig.soft.count; i++) {
        rig.soft.getMatrixAt(i, matrix);
        const e = matrix.elements;
        // Shoe centre sits 53 mm ahead of and 45 mm above the pedal.
        if (
          Math.abs(e[12] - x - 0.053) < 1e-5 &&
          Math.abs(e[13] - y - 0.045) < 1e-5 &&
          Math.abs(e[14] - z) < 0.01
        )
          matched = true;
      }
      assert.ok(matched);
    }
    return parts.filter((p) => p[3] === 0.59).map((p) => p[7]);
  }
  for (const speed of [5.2, 3.1]) {
    let prev = inspect(0);
    assert.equal(prev.length, 8);
    for (let i = 1; i <= 120; i++) {
      const next = inspect((i * speed) / 60);
      next.forEach((angle, k) => assert.ok(Math.abs((prev[k] - angle) * 0.31 - speed / 60) < 1e-8));
      prev = next;
    }
  }
});
