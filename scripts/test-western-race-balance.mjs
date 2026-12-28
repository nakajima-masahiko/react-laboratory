/** Sunset Derby（段階3・4）: 自動で多数のレースを回し、1 頭や 1 人だけが勝ち続けないことを確かめる */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closest, load, race } from './western-race-field-kit.mjs';

const { standings } = await load('race/field.ts');
const { HORSES } = await load('race/horses.ts');
const { JOCKEYS } = await load('race/jockeys.ts');

test('120 レースで、勝ち馬がばらけ、着差が開きすぎない', (t) => {
  const N = 120;
  const wins = HORSES.map(() => 0);
  const rode = Object.fromEntries(JOCKEYS.map((j) => [j.id, 0]));
  let [spread, tight] = [0, Infinity];
  for (let seed = 1001; seed < 1001 + N; seed++) {
    const f = race({ seed, player: null }, (q, i) => { if (i % 8 === 0) tight = Math.min(tight, closest(q)); });
    const order = standings(f);
    wins[order[0]]++;
    rode[f.entries[order[0]].jockey.id]++;
    spread += (f.entries[order[7]].state.finish - f.entries[order[0]].state.finish) / N;
  }
  t.diagnostic(HORSES.map((h, i) => `${h.name} ${wins[i]}`).join('、') + ' / ' + JOCKEYS.map((j) => `${j.name} ${rode[j.id]}`).join('、') + ` / 1着と8着の差 ${spread.toFixed(2)} 秒 / 最小のすき間 ${tight.toFixed(2)} m`);
  assert.ok(Math.max(...wins) <= N * 0.3, '1 頭が勝ちすぎ');
  assert.ok(Math.min(...wins) >= 1, '一度も勝てない馬がいる');
  const best = JOCKEYS.map((j) => rode[j.id]);
  assert.ok(Math.max(...best) <= N * 0.33 && Math.min(...best) >= 3, '騎手の勝ち数がかたよりすぎ');
  assert.ok(spread > 0.8 && spread < 4);
  assert.ok(tight > 0, '体が重なった');
});
