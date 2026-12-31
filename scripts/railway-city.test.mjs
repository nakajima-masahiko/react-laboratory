import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stations, stops, pair } from '../src/experiments/railway-world/engine.ts';
import { track, coast } from '../src/experiments/railway-world/routeGeometry.ts';
import {
  avenues,
  columns,
  districts,
  facilities,
  river,
  shore,
  stationPoint,
} from '../src/experiments/railway-world/world/city.ts';
import { journeys } from '../src/experiments/railway-world/world/journeys.ts';
import { initial, projection, move } from '../src/experiments/railway-world/world/coordinates.ts';
test('施設・地区の一意性と6駅の対応', () => {
  const ids = [...districts, ...facilities].map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(districts.length, 6);
  for (const [s, d] of districts.entries()) {
    assert.equal(d.title, stations[s]);
    assert.deepEqual(d.point, [s * 2000, coast(s * 2000)]);
    assert.equal(d.express, stops(pair[1]).includes(s));
    assert.ok(facilities.some((f) => f.station === s));
  }
});
test('施設敷地は海・河川・線路と他の敷地の外', () => {
  for (const f of facilities) {
    const [x, z] = f.point;
    assert.equal(f.station, Math.max(0, Math.round(x / 2000)));
    for (let a = x - 118; a <= x + 118; a += 2)
      assert.ok(z + 94 < Math.min(shore(a), track(a, false, true, true)));
    for (let b = z - 94; b <= z + 94; b += 2) assert.ok(Math.abs(x - river(b)) > 118 + 125);
    for (const g of facilities)
      if (f !== g) assert.ok(Math.abs(g.point[0] - x) > 236 || Math.abs(g.point[1] - z) > 188);
  }
});
function checkWalk(points, s) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1],
      [x, z] = points[i];
    assert.ok(x === a || z === b);
    assert.ok(avenues.includes(z) || columns(s).includes(x) || Math.hypot(a - x, b - z) === 26);
    for (let j = 0; j <= 100; j++) {
      const u = a + ((x - a) * j) / 100,
        v = b + ((z - b) * j) / 100;
      assert.ok(v < shore(u) && Math.abs(u - river(v)) > 125);
      for (const f of facilities)
        assert.ok(Math.abs(u - f.point[0]) >= 118 || Math.abs(v - f.point[1]) >= 94);
    }
  }
}
test('全施設の徒歩経路は街路と入口を接続', () => {
  for (const f of facilities) {
    assert.deepEqual(f.walk[0], stationPoint(f.station));
    assert.deepEqual(f.walk.at(-1), f.entry);
    checkWalk(f.walk, f.station);
  }
});
for (const j of journeys)
  test(j.purpose + 'の徒歩区間と複線の方向', () => {
    assert.equal(j.origin.station, j.from);
    assert.equal(j.destination.station, j.to);
    assert.deepEqual(j.access[0], j.origin.entry);
    assert.deepEqual(j.exit.at(-1), j.destination.entry);
    if (j.stop) assert.ok(j.exit.includes(j.stop.entry));
    checkWalk(j.access, j.from);
    checkWalk(j.exit, j.to);
    const up = j.from > j.to;
    assert.equal(j.rail[0][0], j.access.at(-1)[0]);
    assert.equal(j.rail.at(-1)[0], j.exit[0][0]);
    for (const [x, z] of j.rail) assert.equal(z, track(x, up, !up));
  });
for (const [w, h] of [
  [392, 779],
  [844, 390],
  [820, 1180],
  [1280, 800],
])
  test(w + ' 座標往復・基点固定・移動範囲', () => {
    const size = { w, h };
    const p = projection(initial, size);
    for (const d of [...districts, ...facilities]) {
      const [x, z] = p.invert(p.project(d.point));
      assert.ok(Math.hypot(x - d.point[0], z - d.point[1]) < 1e-7);
    }
    const finger = [w * 0.55, h * 0.51];
    const zoom = move(initial, size, finger, finger, 2);
    const [u, v] = projection(zoom, size).project(p.invert(finger));
    assert.ok(Math.hypot(u - finger[0], v - finger[1]) < 1e-6);
    const bound = move(initial, size, [0, 0], [1e6, 1e6], 1000);
    assert.equal(bound.zoom, 28);
    assert.equal(bound.x, -700);
    assert.equal(move(initial, size, finger, finger, 0.1).zoom, 1);
  });
