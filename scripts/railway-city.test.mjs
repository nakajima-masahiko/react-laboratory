import {
  campuses,
  bounds,
  buildings,
  generate,
  touches,
  edges,
  parcels,
  overlaps,
} from '../src/experiments/railway-world/world/buildings.ts';
import { street } from '../src/experiments/railway-world/world/streets.ts';
import { graph, shortest, distance } from '../src/experiments/railway-world/world/routing.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stations, stops, pair } from '../src/experiments/railway-world/engine.ts';
import { track, coast } from '../src/experiments/railway-world/routeGeometry.ts';
import {
  elevation,
  walkingGraph,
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
test('用途ごとの敷地が陸上にあり道路・施設と干渉しない', () => {
  assert.equal(facilities.length, 25);
  assert.ok(new Set(parcels.map((p) => p.w * p.h)).size > 15);
  for (const p of parcels) {
    for (const q of parcels) if (p !== q) assert.ok(!overlaps(p, q), p.f.id);
    for (const { a, b, road } of edges)
      if (!(road.kind === '入口' && road.name === p.f.name))
        assert.ok(!touches(p, a, b, road.width / 2), p.f.id + road.name);
    for (const [x, z] of p.f.site) assert.ok(z < coast(x) - 16 && Math.abs(x - river(z)) > 125);
  }
});
test('建物外接矩形、固定シード、線路・水域・街路との離隔', () => {
  assert.deepEqual(generate(), buildings);
  const boxes = buildings.map(bounds);
  for (const [i, q] of boxes.entries()) {
    for (let j = 0; j < i; j++) assert.ok(!overlaps(q, boxes[j]));
    for (const p of parcels) if (buildings[i].owner !== p.f.id) assert.ok(!overlaps(p, q));
    for (const { a, b, road } of edges)
      assert.ok(!touches(q, a, b, road.width / 2), buildings[i].role + road.name);
    for (const x of [q.x - q.w / 2, q.x, q.x + q.w / 2]) {
      const z = q.z + q.h / 2;
      assert.ok(z < shore(x) && z < coast(x) - 16);
      for (const v of [q.z - q.h / 2, z]) assert.ok(Math.abs(x - river(v)) > 125);
    }
  }
});
test('全道路が接続し、川は橋、鉄道は踏切と駅口だけで横断', () => {
  const seen = new Set([walkingGraph.keys().next().value]);
  for (const id of seen) for (const e of walkingGraph.get(id).links) seen.add(e.to);
  assert.equal(seen.size, walkingGraph.size);
  for (const { a, b, road } of edges) {
    let wet = false;
    const n = Math.ceil(distance(a, b) / 3);
    for (let i = 0; i <= n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n,
        z = a[1] + ((b[1] - a[1]) * i) / n;
      assert.ok(z < shore(x));
      if (Math.abs(x - river(z)) < 125) wet = true;
      if (z >= coast(x) - 14) assert.ok(['踏切', '駅口'].includes(road.kind));
    }
    assert.equal(wet, road.kind === '橋', road.name);
  }
});
test('最短経路と孤立点、立体交差、歩行不可', () => {
  const a = [0, -20],
    b = [20, -20],
    c = [10, -30],
    d = [10, -10];
  const detour = street('生活', '迂回', [a, [0, -40], [20, -40], b]);
  const straight = street('生活', '直通', [a, b]);
  const over = street('生活', '橋上', [c, d], 1);
  assert.deepEqual(shortest(graph([detour, straight]), a, b), [a, b]);
  assert.throws(() => shortest(graph([straight, over]), a, d), /接続なし/);
  assert.throws(() => shortest(graph([{ ...straight, walk: false }]), a, b), /接続なし/);
  assert.deepEqual(shortest(graph([straight, { ...over, level: 0 }]), a, d), [a, [10, -20], d]);
});
function checkWalk(points) {
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1],
      q = points[i];
    assert.ok(
      edges.some(
        ({ a, b, road }) =>
          road.walk && [p, q].every((x) => distance(a, x) + distance(b, x) - distance(a, b) < 0.002),
      ),
    );
  }
}
test('全施設を駅から正門へ。実長と経路の決定性', () => {
  for (const f of facilities) {
    const start = stationPoint(f.station);
    assert.deepEqual(f.walk[0], start);
    assert.deepEqual(f.walk.at(-1), f.entry);
    assert.deepEqual(f.walk, shortest(walkingGraph, start, f.entry));
    assert.ok(
      Math.abs(
        f.walk.slice(1).reduce((s, [x, z], i) => s + Math.hypot(x - f.walk[i][0], z - f.walk[i][1]), 0) -
          f.metres,
      ) < 1e-6,
    );
    checkWalk(f.walk);
  }
  const school = facilities.find((f) => f.id === 'school');
  assert.ok(elevation(school.entry) > 35);
  assert.ok(school.walk.some((p) => p[0] === 4170 && p[1] === -495));
  assert.equal(journeys.length, 5);
  assert.equal(journeys[2].stop.id, 'arcade');
});
for (const j of journeys)
  test(j.purpose + 'の徒歩区間と複線の方向', () => {
    assert.equal(j.origin.station, j.from);
    assert.equal(j.destination.station, j.to);
    assert.deepEqual(j.access[0], j.origin.entry);
    assert.deepEqual(j.exit.at(-1), j.destination.entry);
    if (j.stop) assert.ok(j.exit.includes(j.stop.entry));
    checkWalk(j.access);
    checkWalk(j.exit);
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

test('学校の運動施設を建物・他のコートから離す', () => {
  assert.equal(campuses.length, 4);
  for (const { owner, field, courts, gate } of campuses) {
    const facility = facilities.find((f) => f.id === owner);
    assert.deepEqual(facility.entry, gate);
    const plots = [field, ...courts];
    for (const plot of plots) {
      for (const b of buildings) assert.ok(!overlaps(plot, bounds(b)), owner + b.role);
      for (const other of plots) if (plot !== other) assert.ok(!overlaps(plot, other));
    }
  }
});
