/** 翼竜の離陸の、描画に依存しない部分の試験 */
import './ts-resolve.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = new URL('../src/experiments/pterosaur-launch/', import.meta.url);
const load = (path) => import(new URL(path, root).href);
const { BONE, END, poseAt, START } = await load('model/pose.ts');
const { len, sub } = await load('model/vec.ts');
const { FEET_OFF, HANDS_OFF, PHASES } = await load('content.ts');
const { buildMesh, STRIDE, vertices } = await load('render/creature.ts');

const STEP = 0.01;
const times = Array.from({ length: Math.round((END - START) / STEP) + 1 }, (_, i) => START + i * STEP);
const sides = [1, -1];
const near = (a, b, label) => assert.ok(Math.abs(a - b) < 1e-3, `${label}: ${a} ≠ ${b}`);

test('骨の長さはどの時刻でも変わらない', () => {
  const arm = [BONE.hu, BONE.ul, BONE.mc, ...BONE.ph];
  for (const t of times) for (const side of sides) {
    const pose = poseAt(t);
    arm.forEach((length, i) => near(len(sub(pose.arm[side][i + 1], pose.arm[side][i])), length, `腕${i} t=${t}`));
    near(len(sub(pose.leg[side][1], pose.leg[side][0])), BONE.fe, `大腿骨 t=${t}`);
    near(len(sub(pose.leg[side][2], pose.leg[side][1])), BONE.ti, `脛骨 t=${t}`);
  }
});

test('接地中の手と足は滑らず、足が手より先に離れる', () => {
  const first = poseAt(START);
  for (const t of times) for (const side of sides) {
    const pose = poseAt(t);
    if (t <= HANDS_OFF) near(len(sub(pose.arm[side][3], first.arm[side][3])), 0, `手 t=${t}`);
    if (t <= FEET_OFF) near(len(sub(pose.leg[side][3], first.leg[side][3])), 0, `足 t=${t}`);
  }
  assert.ok(poseAt((FEET_OFF + HANDS_OFF) / 2).leg[1][3][1] > first.leg[1][3][1] + 0.02);
});

test('関節は地面にめり込まず、離地後は上昇する', () => {
  for (const t of times) {
    const pose = poseAt(t);
    for (const point of [...pose.arm[1], ...pose.leg[1], ...pose.neck]) assert.ok(point[1] > 0, `t=${t}`);
  }
  assert.ok(poseAt(END).S[1] > poseAt(HANDS_OFF).S[1] + 2);
});

test('関節の動きは途切れない', () => {
  for (let i = 1; i < times.length; i++) {
    const [before, after] = [poseAt(times[i - 1]), poseAt(times[i])];
    after.arm[1].forEach((point, j) => assert.ok(len(sub(point, before.arm[1][j])) < 0.45, `関節${j} t=${times[i]}`));
  }
});

test('局面は時刻順に並び、形状は有限の値だけでできている', () => {
  assert.deepEqual(PHASES.map((p) => p.start), PHASES.map((p) => p.start).sort((a, b) => a - b));
  for (const t of [START, 0.5, 0.78, 1, 1.15, 2, END]) {
    const mesh = buildMesh(poseAt(t));
    assert.ok(mesh.vertexCount * STRIDE <= vertices.length);
    assert.ok(vertices.subarray(0, mesh.vertexCount * STRIDE).every(Number.isFinite), `t=${t}`);
  }
});
