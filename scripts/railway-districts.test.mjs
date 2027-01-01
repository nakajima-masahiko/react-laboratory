import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileFor, bake } from './railway-bake.mjs';
import { buildings, bounds, touches } from '../src/experiments/railway-world/world/buildings.ts';
import { facilities, stationPoint } from '../src/experiments/railway-world/world/city.ts';
import { river } from '../src/experiments/railway-world/world/streets.ts';
import { ground, foundation } from '../src/experiments/railway-world/world/grade.ts';
import { coast } from '../src/experiments/railway-world/routeGeometry.ts';
import { vistas, siteView } from '../src/experiments/railway-world/views.ts';
const data = Array.from({ length: 6 }, (_, i) => JSON.parse(readFileSync(fileFor(i))));
test('原本との一致、地区境界と建物ID', () => {
  const ids = new Set(),
    centres = new Set(buildings.map((b) => b.x.toFixed(6) + '/' + b.z.toFixed(6)));
  for (const d of data) {
    assert.equal(readFileSync(fileFor(d.id), 'utf8'), bake(d.id));
    assert.deepEqual(d.station, stationPoint(d.id));
    for (const b of d.houses) {
      assert.equal(b.district, d.id);
      assert.ok(!ids.has(b.id));
      ids.add(b.id);
      assert.ok(centres.delete(b.x.toFixed(6) + '/' + b.z.toFixed(6)));
    }
  }
  assert.equal(centres.size, 0);
  assert.equal(ids.size, 3237);
});
test('全地区の道路、水面、線路、地盤', () => {
  for (const d of data)
    for (const b of d.houses) {
      const { bottom, top } = foundation(b);
      for (const u of [-b.w / 2, 0, b.w / 2])
        for (const v of [-b.h / 2, 0, b.h / 2]) {
          const x = b.x + u * Math.cos(b.angle) - v * Math.sin(b.angle),
            z = b.z + u * Math.sin(b.angle) + v * Math.cos(b.angle);
          assert.ok(z < coast(x) - 12 && Math.abs(x - river(z)) > 125, String(b.id));
          assert.ok(bottom <= ground(x, z) && ground(x, z) <= top);
        }
      for (const e of d.streets)
        assert.equal(touches(bounds(b), e.a, e.b, e.width / 2), false, b.owner || String(b.id));
    }
});
test('25施設と街並みの固定ID、駅とカメラ位置', () => {
  assert.equal(Object.keys(siteView).length, 25);
  for (const f of facilities) {
    const view = vistas.find((v) => v.id === siteView[f.id]);
    assert.equal(view.station, f.station);
    assert.deepEqual(data[f.station].plots.find((p) => p.id === f.id).entry, f.entry);
  }
  for (const [i, v] of vistas.entries()) {
    assert.equal(v.id, i + 7);
    const [x, y, z] = v.eye;
    assert.ok(y > ground(x, z) && Math.abs(x - v.station * 2000) < 1000, v.name);
    assert.ok([...v.eye, ...v.aim].every(Number.isFinite));
  }
});
