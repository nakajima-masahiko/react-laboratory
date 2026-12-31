import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bake, path } from './railway-bake.mjs';
import { specimen } from '../src/experiments/railway-world/vegetation.ts';
import {
  district,
  foundation,
  ground,
  terrace,
  openGround,
} from '../src/experiments/railway-world/world/grade.ts';
import { bounds, touches } from '../src/experiments/railway-world/world/buildings.ts';
import { lengthOf } from '../src/experiments/railway-world/world/routing.ts';
import { ports, harbour } from '../src/experiments/railway-world/world/harbour.ts';
import { shore, stationPoint, findSite } from '../src/experiments/railway-world/world/city.ts';
import { Listener } from '../src/experiments/railway-world/audio/spatial.ts';
import { simulate } from '../src/experiments/railway-world/engine.ts';
import { vistas } from '../src/experiments/railway-world/views.ts';

test('地図の汐見地区を再抽出して照合', () => {
  assert.equal(readFileSync(path, 'utf8'), bake(), 'node scripts/railway-bake.mjs');
  assert.deepEqual(district.station, stationPoint(2));
  assert.deepEqual(district.campus.gate, findSite('school').entry);
  assert.equal(Math.round(lengthOf(district.path)), 679);
  for (const p of harbour(ports[0].x, shore).piers) assert.equal(p.start, shore(p.x));
});
test('校庭の水平・正門の標高・樹木の除外領域', () => {
  const f = district.campus.field;
  assert.equal(Math.round(terrace + 5.3), 42);
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++) {
      const x = f.x + (f.w * i) / 10,
        z = f.z + (f.h * j) / 10;
      assert.equal(ground(x, z), terrace);
      assert.equal(openGround(x, z, 2), false);
    }
  for (const [x, z] of district.path) assert.equal(openGround(x, z, 1), false);
});
test('全建物の基礎が地盤を挟み、外壁が道路を横切らない', () => {
  for (const b of district.houses) {
    const { bottom, top } = foundation(b),
      c = Math.cos(b.angle),
      s = Math.sin(b.angle);
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const x = b.x + (i * b.w * c) / 4 - (j * b.h * s) / 4,
          z = b.z + (i * b.w * s) / 4 + (j * b.h * c) / 4;
        const y = ground(x, z);
        assert.ok(bottom <= y && y <= top, JSON.stringify({ b, y, top, bottom }));
      }
    for (const e of district.streets) assert.equal(touches(bounds(b), e.a, e.b, e.width / 2), false, b.owner);
  }
});
test('同じ座標から樹形・色が再現できる', () => {
  for (const kind of ['pine', 'evergreen', 'zelkova', 'hedge', 'grass']) {
    assert.deepEqual(specimen(3990, -2.3, -17, kind, 7), specimen(3990, -2.3, -17, kind, 7));
    assert.notEqual(specimen(3990, -2.3, -17, kind, 7).seed, specimen(3991, -2.3, -17, kind, 7).seed);
  }
});
test('街並みの視点と音響の耳が一致', () => {
  const l = new Listener(),
    run = simulate();
  for (const [i, v] of vistas.entries()) {
    l.update(run, 294, 2, i + 7, 0);
    assert.deepEqual(l.camera.position.toArray(), v.eye);
    assert.equal(l.vx, 0);
  }
});
