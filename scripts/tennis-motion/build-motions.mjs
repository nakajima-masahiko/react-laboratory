/**
 * 骨格推定の結果 (extract_pose.py の出力) を集計し、ゲームで使うフォームデータを書き出す。
 *
 *   node --import ./scripts/tennis-motion/ts-resolve.mjs scripts/tennis-motion/build-motions.mjs <landmarks-dir> [out.json]
 *
 * 種目ごとに、全員のフォームのうち中心に近いものを選んで平均する。
 * 特定の 1 人の動きや、骨格推定に失敗した動画がそのまま残らないようにするため。
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { averageMotions, motionDistance, normalizeClip } from '../../src/experiments/real-tennis/motion/normalize.ts';
import { packMotion } from '../../src/experiments/real-tennis/motion/pack.ts';

const [dir, out = 'src/experiments/real-tennis/motion/expert-motions.json'] = process.argv.slice(2);
if (!dir) throw new Error('landmarks directory is required');

/** THETIS のファイル名 → 種目。keep は平均に使う人数 */
const STROKES = {
  foreflat: 'forehand',
  backhand2h: 'backhand2',
  backhand: 'backhand1',
  bslice: 'slice',
  serflat: 'serve',
  smash: 'smash',
  fvolley: 'volleyF',
  bvolley: 'volleyB',
};
const KEEP = 8;
/** THETIS を撮影した Kinect のカラーカメラの縦の画角（度） */
const FOV = Number(process.env.FOV ?? 48.6);

const clips = readdirSync(dir)
  .sort()
  .flatMap((file) => {
    const m = /^p(\d+)_(\w+)_s\d+\.json$/.exec(file);
    if (!m || !STROKES[m[2]]) return [];
    return [{ id: file.replace('.json', ''), player: m[1], stroke: STROKES[m[2]], data: JSON.parse(readFileSync(join(dir, file), 'utf8')) }];
  });

// 利き手（と、左右反転して録画された動画）は、振りの向きがはっきりした種目の多数決で人ごとに決める
const votes = new Map();
for (const c of clips) {
  if (!['forehand', 'backhand2', 'serve', 'smash'].includes(c.stroke)) continue;
  const r = normalizeClip(c.data, c.stroke, c.id, { fov: FOV });
  if (r) votes.set(c.player, (votes.get(c.player) ?? 0) + (r.events.mirrored ? 1 : -1));
}
console.log('mirror votes', [...votes].map(([p, v]) => `p${p}:${v}`).join(' '));

const groups = new Map();
for (const c of clips) {
  const g = groups.get(c.stroke) ?? { total: 0, list: [] };
  groups.set(c.stroke, g);
  g.total++;
  const vote = votes.get(c.player);
  const r = normalizeClip(c.data, c.stroke, c.id, { fov: FOV, mirror: vote ? vote > 0 : undefined });
  if (r) g.list.push({ player: c.player, ...r });
}

const packed = [];
for (const [stroke, { total, list }] of groups) {
  // 全体との距離の中央値が小さい順。1 人 1 本まで
  const score = (a) => {
    const d = list.filter((b) => b.player !== a.player).map((b) => motionDistance(a.motion, b.motion)).sort((x, y) => x - y);
    return d[Math.floor(d.length / 2)];
  };
  const ranked = list.map((c) => ({ ...c, score: score(c) })).sort((a, b) => a.score - b.score);
  const medoid = ranked[0];
  const best = new Map();
  for (const c of ranked) {
    const d = motionDistance(medoid.motion, c.motion);
    const prev = best.get(c.player);
    if (!prev || d < prev.d) best.set(c.player, { c, d });
  }
  const chosen = [...best.values()].sort((a, b) => a.d - b.d).slice(0, KEEP);
  const avg = averageMotions(chosen.map((x) => x.c.motion), `expert-${stroke}`, chosen.length);
  const spread = chosen.reduce((s, x) => s + motionDistance(avg, x.c.motion), 0) / chosen.length;
  console.log(
    `${stroke.padEnd(10)} videos=${total} usable=${list.length} left=${list.filter((x) => x.events.mirrored).length}` +
      ` averaged=${chosen.length} swing=${avg.swingTime.toFixed(2)}s spread=${spread.toFixed(1)}deg medoid=${medoid.motion.id}`,
  );
  packed.push(packMotion(avg));
}
writeFileSync(resolve(out), JSON.stringify(packed) + '\n');
console.log(`wrote ${out}`);
