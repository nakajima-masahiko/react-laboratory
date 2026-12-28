/**
 * REAL TENNIS を戦術別に自動プレイし、JSON に残す。
 *
 *   node harness/real-tennis/simulate.mjs --out result.json [--root 比べる版のフォルダ]
 *     [--mode skill] [--policies a,b] [--difficulties normal] [--styles counter] [--seeds 40] [--jitter 0.1]
 *
 * 2 つの結果を比べる:
 *   node harness/real-tennis/simulate.mjs --compare before.json after.json
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { POLICIES } from './policies.mjs';
import { loadGame, playMatch } from './play.mjs';

const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const round = (v, d = 3) => (v === null ? null : +v.toFixed(d));
const rate = (a, f) => (a.length ? round(a.filter(f).length / a.length) : null);

function summarize(matches) {
  const shots = matches.flatMap((m) => m.shots).filter((s) => s.shot !== 'serve');
  const foe = matches.flatMap((m) => m.foeShots).filter((s) => s.shot !== 'serve');
  const sum = (f) => matches.reduce((s, m) => s + f(m), 0);
  const [won, lost] = [sum((m) => m.points[0]), sum((m) => m.points[1])];
  const rallies = matches.flatMap((m) => m.rallies);
  const byShot = (list) => Object.fromEntries([...new Set(list.map((s) => s.shot))].sort().map((k) => {
    const l = list.filter((s) => s.shot === k);
    return [k, { share: round(l.length / list.length), in: rate(l, (s) => s.in), kmh: round(mean(l.map((s) => s.speed)), 1) }];
  }));
  const landed = shots.filter((s) => s.in && s.z !== undefined);
  // 落ちた場所を、左・中・右 × 浅い・中ほど・深い に分けた割合
  const zone = (s) => `${s.z > -4.5 ? 'short' : s.z > -8.5 ? 'mid' : 'deep'}-${s.x < -1.4 ? 'left' : s.x > 1.4 ? 'right' : 'centre'}`;
  return {
    matches: matches.length,
    winRate: rate(matches, (m) => m.win),
    pointRate: round(won / Math.max(1, won + lost)),
    rally: { mean: round(mean(rallies), 2), max: Math.max(0, ...rallies) },
    winnersPerMatch: [round(sum((m) => m.stats.winners[0]) / matches.length, 2), round(sum((m) => m.stats.winners[1]) / matches.length, 2)],
    errorsPerMatch: [round(sum((m) => m.stats.errors[0]) / matches.length, 2), round(sum((m) => m.stats.errors[1]) / matches.length, 2)],
    acesPerMatch: [round(sum((m) => m.stats.aces[0]) / matches.length, 2), round(sum((m) => m.stats.aces[1]) / matches.length, 2)],
    shots: byShot(shots),
    foeShots: byShot(foe),
    foeNetShare: rate(foe, (s) => s.volleyed),
    timing: { perfect: rate(shots, (s) => s.quality > 0.92), meanAbsError: round(mean(shots.map((s) => Math.abs(s.timing)))), auto: rate(shots, (s) => s.auto) },
    placement: Object.fromEntries([...new Set(landed.map(zone))].sort().map((z) => [z, rate(landed, (s) => zone(s) === z)])),
    secondsPerMatch: round(mean(matches.map((m) => m.seconds)), 1),
    abnormal: Object.fromEntries(['timeout', 'stuck', 'non-finite', 'exception'].map((k) => [k, matches.filter((m) => m.end === k).length])),
  };
}

function args(argv) {
  const o = { mode: 'skill', difficulties: 'normal', styles: '', seeds: '40', jitter: '0.1', root: '.', policies: Object.keys(POLICIES).join(',') };
  for (let i = 0; i < argv.length; i += 2) o[argv[i].replace(/^--/, '')] = argv[i + 1];
  return o;
}

function compare(a, b) {
  const [x, y] = [a, b].map((p) => JSON.parse(readFileSync(p, 'utf8')));
  const row = (r) => (r ? `${Math.round(r.winRate * 100)}% / ${Math.round(r.pointRate * 100)}% / ${r.rally.mean}` : '-');
  console.log(`| 条件 | 前: 勝率 / 得点率 / 平均ラリー | 後 |\n| --- | --- | --- |`);
  const base = (k) => k.split('|').slice(0, 3).join('|');
  for (const [k, v] of Object.entries(y.results)) {
    const old = x.results[k] ?? Object.entries(x.results).find(([o]) => base(o) === base(k))?.[1];
    console.log(`| ${k.replaceAll('|', ' · ')} | ${row(old)} | ${row(v)} |`);
  }
}

if (!isMainThread) {
  const game = await loadGame(workerData.root);
  parentPort.on('message', (spec) => {
    let r;
    try { r = playMatch(game, spec); } catch (e) { r = { failed: String(e?.stack ?? e) }; }
    parentPort.postMessage({ spec, r });
  });
} else if (process.argv[2] === '--compare') compare(process.argv[3], process.argv[4]);
else {
  const o = args(process.argv.slice(2));
  const specs = [];
  for (const difficulty of o.difficulties.split(',')) for (const style of o.styles.split(',')) for (const policy of o.policies.split(',')) {
    for (let seed = 1; seed <= +o.seeds; seed++) specs.push({ mode: o.mode, policy, difficulty, style: style || undefined, seed, jitter: +o.jitter });
  }
  const groups = new Map();
  const failures = [];
  const total = specs.length;
  await new Promise((done) => {
    let left = total;
    for (let i = 0; i < Math.min(availableParallelism(), total); i++) {
      const w = new Worker(new URL(import.meta.url), { workerData: { root: o.root } });
      const next = () => { const s = specs.pop(); if (s) w.postMessage(s); };
      w.on('error', (e) => { console.error(e); process.exit(1); });
      w.on('message', ({ spec, r }) => {
        const key = [spec.mode, spec.difficulty, spec.policy, spec.style ?? 'default'].join('|');
        if (!groups.has(key)) groups.set(key, []);
        if (r.failed) {
          failures.push({ spec, error: r.failed });
          r = { end: 'exception', win: false, points: [0, 0], rallies: [], shots: [], foeShots: [], seconds: 0, stats: { winners: [0, 0], errors: [0, 0], aces: [0, 0] } };
        }
        groups.get(key).push({ ...r, seed: spec.seed });
        if (--left === 0) done();
        else next();
      });
      next();
    }
  });
  const results = Object.fromEntries([...groups].sort(([a], [b]) => a.localeCompare(b)).map(([k, m]) => [k, summarize(m)]));
  const text = JSON.stringify({ version: 1, options: { mode: o.mode, seeds: +o.seeds, jitter: +o.jitter, games: 2 }, failures, results }, null, 1);
  if (o.out) { mkdirSync(dirname(o.out), { recursive: true }); writeFileSync(o.out, `${text}\n`); }
  console.table(Object.fromEntries(Object.entries(results).map(([k, r]) => [k, {
    win: r.winRate, pts: r.pointRate, rally: r.rally.mean, max: r.rally.max, W: r.winnersPerMatch.join('/'), E: r.errorsPerMatch.join('/'), perfect: r.timing.perfect, sec: r.secondsPerMatch, bad: Object.values(r.abnormal).reduce((a, b) => a + b),
  }])));
  process.exit(failures.length ? 1 : 0);
}
