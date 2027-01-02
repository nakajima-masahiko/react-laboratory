import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileFor } from './railway-bake.mjs';
import {
  activity,
  advance,
  intensity,
  population,
  position,
  direction,
  sample,
} from '../src/experiments/railway-world/life/model.ts';
import { busAt, lanes, roadTraffic, crossingControl } from '../src/experiments/railway-world/life/transit.ts';
import { ground } from '../src/experiments/railway-world/world/grade.ts';
import { journeys } from '../src/experiments/railway-world/world/journeys.ts';
const data = Array.from({ length: 6 }, (_, i) => JSON.parse(readFileSync(fileFor(i))));
const flows = data.flatMap(population);
const get = (id) => flows.find((f) => f.id === id);
test('個体IDと固定シードは再生成、表示量、画質から独立', () => {
  const agents = flows.flatMap((f) => f.agents);
  assert.equal(new Set(agents.map((a) => a.id)).size, agents.length);
  assert.deepEqual(data.flatMap(population), flows);
  for (let q = 0; q < 4; q++) {
    assert.equal(intensity(0, q), 0);
    assert.ok(
      intensity(1, q) < intensity(-1, q) &&
        intensity(-1, q) <= intensity(2, q) &&
        intensity(2, q) < intensity(3, q),
    );
  }
});
test('全入口と商店街経由の帰宅、鉄道の安全余白', () => {
  for (const d of data) {
    for (const p of d.plots) {
      const { path } = get(p.id);
      assert.deepEqual(path.legs.at(-1).b, p.entry);
      for (const [i, l] of path.legs.entries()) {
        if (i) assert.deepEqual(l.a, path.legs[i - 1].b);
        assert.notEqual(l.kind, '踏切');
        assert.ok(l.length > 0);
      }
      for (let n = 32; n <= path.total; n += 1.5) {
        const p = sample(path, n, 0.88);
        assert.ok(p.z <= -31.99 && Number.isFinite(p.y));
      }
    }
  }
  const trip = journeys.find((j) => j.stop);
  assert.deepEqual(
    get('return').path.legs.map((l) => l.b),
    trip.exit.slice(1).map((p) => p.map((n) => +n.toFixed(6))),
  );
  assert.ok(Math.abs(get('school').path.total - 679) < 0.2);
});
test('朝夕は同じ道を逆方向、学校・漁港・商店のピークと深夜', () => {
  for (const id of ['office', 'school', 'estate', 'home', 'college']) {
    const f = get(id);
    assert.equal(direction(f, 420), -direction(f, 1065));
    assert.equal(direction(f, 420), ['home', 'estate'].includes(id) ? -1 : 1);
  }
  const office = get('office');
  assert.equal(new Set(office.agents.map((a) => direction(office, 810, a.seed))).size, 2);
  assert.equal(activity('school', 1260), 0);
  assert.ok(activity('fish', 300) > activity('fish', 720));
  assert.ok(activity('retail', 1065) > activity('retail', 420));
  assert.equal(activity('park', 0), activity('park', 1440));
  assert.ok(activity('school', 480) < 1 && activity('school', 480) > 0.09);
});
test('速度、接地、潮見坂の段板と地盤', () => {
  const f = get('school');
  const a = position(f, 1, 0, 1),
    b = position(f, 1, 1, 1);
  assert.ok(Math.abs(b.distance - a.distance - f.agents[1].speed) < 0.001);
  const stair = f.path.legs.find((l) => l.kind === '階段');
  const span = stair.length / Math.ceil(stair.length / 1.7);
  for (let t = 0; t < stair.length - 0.001; t += span) {
    const y = (u) => ground(stair.a[0] + u * stair.ux, stair.a[1] + u * stair.uz);
    assert.ok(Math.abs(sample(f.path, stair.start + t + 0.4).y - ((y(t) + y(t + span)) / 2 + 0.27)) < 1e-5);
  }
});
test('実秒はどちらかの時計の再生中だけ進み、地図・比較・停止時は固定', () => {
  for (const tab of [2, 3]) assert.equal(advance(1, 4, true, true, tab), 1);
  assert.equal(advance(2, 1, false, false, 0), 2);
  for (const [a, b] of [
    [true, false],
    [false, true],
    [true, true],
  ])
    assert.equal(advance(2, 0.5, a, b, 0), 2.5);
});
test('幹線と橋の車線、車間、自転車専用位置', () => {
  for (const d of data) {
    const edges = lanes(d);
    assert.ok(edges.length && edges.every((e) => e.car && e.width >= 14 && ['橋', '幹線'].includes(e.kind)));
    for (let t = 0; t < 110; t += 3) {
      const actors = roadTraffic(edges, d.id * 2000, t, 1);
      for (const a of actors) {
        const e = edges.find((e) => a.x >= e.a[0] && a.x < e.b[0]);
        const z = e.a[1] + ((e.b[1] - e.a[1]) * (a.x - e.a[0])) / (e.b[0] - e.a[0]);
        assert.ok((z - a.z) * a.dir > 0 && Math.abs(a.z - z) < e.width / 2);
        for (const b of actors)
          if (a !== b && a.dir === b.dir && a.bike === b.bike) assert.ok(Math.abs(a.x - b.x) > 85);
      }
    }
  }
});
test('バスは停車してから開扉、乗車完了後に閉扉・発車', () => {
  assert.deepEqual(
    [2, 8, 10, 17, 18, 20, 29].map((t) => busAt(t).phase),
    ['approach', 'open', 'board', 'close', 'ready', 'depart', 'away'],
  );
  for (let i = 0; i < 320; i++) {
    const b = busAt(i / 10);
    if (b.door > 0) assert.equal(b.offset, 0);
    if (b.queue.some((q) => q.distance > 0 && !q.boarded)) assert.equal(b.door, 1);
  }
  assert.ok(busAt(17).queue.every((q) => q.boarded));
  assert.deepEqual(busAt(32), busAt(0));
});
test('横断時の減速・停止、通過後の再発進と離脱時の破棄', () => {
  const control = crossingControl();
  const edges = lanes(data[1]);
  const car = roadTraffic(edges, 1800, 0, 1).find((c) => !c.bike && c.dir === 1);
  const w = { x: car.x + 12, z: car.z, vz: 0 };
  let last = car.x;
  for (let i = 0; i < 30; i++) {
    const [p] = control([{ ...car, x: car.x + i * 0.82 }], [w], i / 10);
    assert.ok(p.x >= last && p.x <= w.x - 5);
    last = p.x;
  }
  const [started] = control([{ ...car, x: car.x + 24.6 }], [], 3);
  assert.ok(started.x > last && started.x - last < 0.1);
  control([], [], 3.1);
  assert.equal(control([car], [], 3.2)[0].x, car.x);
});
