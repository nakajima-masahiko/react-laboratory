import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate, frame } from '../src/experiments/railway-world/engine.ts';
import { serviceState } from '../src/experiments/railway-world/presentation.ts';
import { recommendation, itinerary } from '../src/experiments/railway-world/recommendation.ts';
import { hhmm, presets } from '../src/experiments/railway-world/day.ts';

const [ordinary, rapid] = simulate().trains;
test('実ダイヤの入線、所定待ち、乗降、閉扉、発車、信号待ち、退出', () => {
  assert.equal(serviceState(rapid, 121), '入線前');
  for (const [time, state] of [
    [122, '停車中'],
    [144, '発車準備'],
    [147, '走行中'],
    [376, '乗降中'],
    [900, '運行終了'],
  ])
    assert.equal(serviceState(rapid, time), state);
  assert.equal(serviceState(ordinary, 396), '信号待ち');
});
test('待避と閉扉は開扉フラグに優先する', () => {
  for (const t of [274, 294, 302, 303]) {
    assert.equal(frame(ordinary, t).door, true);
    assert.equal(serviceState(ordinary, t), t === 303 ? '発車準備' : '快速通過待ち');
  }
  assert.equal(serviceState(ordinary, 306), '走行中');
});
test('15分遅延で始発抑止と待避を区別', () => {
  const [a, b] = simulate(undefined, 900).trains;
  assert.equal(serviceState(b, 800), '始発抑止');
  assert.equal(serviceState(a, 800), '快速通過待ち');
  assert.equal(serviceState(simulate(undefined, 900, true).trains[0], 320), '走行中');
});
function report(settings = ['Auto'], periods = [420]) {
  return {
    settings,
    periods,
    resized: false,
    rows: settings.flatMap((quality) =>
      periods.flatMap((m) =>
        itinerary.map(([name]) => ({
          quality,
          name,
          period: presets.find(([v]) => m === v)[1],
          sceneryTime: hhmm(m),
          fps: 55,
          p95: 20,
          frames: 550,
        })),
      ),
    ),
  };
}
test('Auto単独の境界値は全場面で判定', () => {
  const r = report();
  assert.equal(recommendation(r), 'Autoで快適に動作しています');
  Object.assign(r.rows[0], { fps: 30, p95: 50 });
  assert.equal(recommendation(r), 'Autoで安定動作しています');
  r.rows[0].p95 = 50.1;
  assert.equal(recommendation(r), '画質をLowに変更して再測定してください');
});
test('3時間帯の最終場面も集計し、欠落、重複、回転、無効値は除外', () => {
  const r = report(['Auto'], [420, 1065, 1260]);
  assert.equal(r.rows.length, 18);
  r.rows.at(-1).fps = 29.9;
  assert.match(recommendation(r), /Low/);
  for (const invalid of [
    { resized: true },
    { rows: r.rows.slice(1) },
    { rows: [...r.rows.slice(1), r.rows[1]] },
  ]) {
    assert.match(recommendation({ ...r, ...invalid }), /無効/);
  }
  r.rows[0].fps = NaN;
  assert.match(recommendation(r), /無効/);
});
test('測定した固定画質のうち安定した最高画質を選ぶ', () => {
  const r = report(['Auto', 'Low', 'Standard', 'Ultra'], [420, 1065, 1260]);
  assert.equal(recommendation(r), 'Ultra');
  r.rows.at(-1).p95 = 51;
  assert.equal(recommendation(r), 'Standard');
});
