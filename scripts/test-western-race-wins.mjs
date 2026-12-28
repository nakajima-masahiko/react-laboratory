/** Sunset Derby（段階4）: 人が配分して乗ったとき、どの騎手にも勝てる馬がいることを確かめる */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, race, skilled } from './western-race-field-kit.mjs';

const { placeOf } = await load('race/field.ts');
const { HORSES } = await load('race/horses.ts');
const { JOCKEYS } = await load('race/jockeys.ts');
const { pairOf } = await load('race/pair.ts');

test('48 通りを 2 レースずつ走らせると、どの騎手も 1 頭以上で 1 着になり、どの馬でも 3 着以内に入れる', (t) => {
  const table = JOCKEYS.map((j) => HORSES.map((h) => [31, 32].map((seed) => placeOf(race({ seed, player: pairOf(j.id, h.id), policy: skilled }), 0))));
  JOCKEYS.forEach((j, i) => t.diagnostic(`${j.name}: ${HORSES.map((h, k) => `${h.name} ${table[i][k].join('・')}着`).join('、')}`));
  JOCKEYS.forEach((j, i) => assert.ok(table[i].flat().includes(1), `${j.name}に勝てる馬がいない`));
  HORSES.forEach((h, k) => assert.ok(table.some((row) => Math.min(...row[k]) <= 3), `${h.name}では勝負にならない`));
});
