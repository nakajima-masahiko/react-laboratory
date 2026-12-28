/** Sunset Derby（厩舎）: 触れ方と馬の気持ち、姿、保存の試験 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './western-race-field-kit.mjs';

const { call, feel, hurry, lookOf, meet, signOf } = await load('stable/mind.ts');
const { natureOf } = await load('stable/nature.ts');
const { onFace, zoneOf } = await load('stable/zones.ts');
const { NEW_CARE, readCare, saveCare, soil } = await load('stable/store.ts');
const { HORSES } = await load('race/horses.ts');
const { BONE, bindHorse, bonesOf, carry, poseHorse, FACE_BONE } = await load('motion/horse.ts');
const { standing } = await load('motion/gait.ts');
const { dist, dot, local } = await load('motion/vec.ts');

const DT = 1 / 60;
const run = (m, horse, touch, seconds) => {
  for (let i = 0; i < seconds * 60; i++) m = feel(m, horse, touch, DT);
  return m;
};
const stroke = (zone, more = {}) => ({ tool: 'hand', zone, speed: 0.4, side: 1, ...more });
const earBack = (m) => lookOf(m, 1, false).ears[1].back;

for (const horse of HORSES) {
  const { likes, minds } = natureOf(horse.id);
  test(`${horse.name}: 好きな所では落ち着き、苦手な所では耳を伏せる`, () => {
    const start = meet(0, false);
    const good = run(start, horse, stroke(likes), 7);
    assert.ok(good.bliss > 0.5 && good.irk < 0.05 && good.found, JSON.stringify(good));
    assert.equal(signOf(good, horse, stroke(likes)).id, 'bliss');
    const calm = lookOf(good, 1, false);
    assert.ok(calm.lid > 0.4, '目を細める');
    assert.ok(calm.rise < lookOf(start, 1, false).rise - 6, '頭が下がる');
    const bad = run(good, horse, stroke(minds), 3);
    assert.equal(signOf(bad, horse, stroke(minds)).id, 'minds');
    assert.ok(earBack(bad) > earBack(good) + 0.4, '耳を伏せる');
    assert.ok(lookOf(bad, 1, false).swish > 0.2, '尾を振る');
    // 手を離して待てば、機嫌は直る
    assert.ok(run(bad, horse, null, 5).irk < 0.05);
  });
  test(`${horse.name}: せわしない手はいやがり、ゆっくりなら受け入れる`, () => {
    const other = ['side', 'neck'].find((z) => z !== minds && z !== likes);
    const fast = stroke(other, { speed: hurry(horse) * 1.6 });
    assert.equal(signOf(run(meet(0, false), horse, fast, 3), horse, fast).id, 'hurry');
    assert.ok(run(meet(0, false), horse, stroke(other), 5).irk < 0.05);
  });
}

test('なつきは、ていねいに触れるほど増え、いやがる触れ方では減る', () => {
  const honey = HORSES.find((h) => h.id === 'honey');
  const m = run(meet(0.3, false), honey, stroke('neck'), 20);
  assert.ok(m.trust > 0.38 && m.trust < 0.6);
  assert.ok(run(m, honey, stroke('legs'), 10).trust < m.trust);
});

test('呼ぶと、なついた馬ほど顔を寄せる', () => {
  const [horse] = HORSES;
  const reach = (trust) => {
    const m = run(call(run(meet(trust, false), horse, null, 20)), horse, null, 2);
    return { rise: lookOf(m, 1.1, true).rise, yaw: lookOf(m, 1.1, true).yaw, id: signOf(m, horse, null).id };
  };
  const [shy, close] = [reach(0), reach(0.9)];
  assert.equal(shy.id, 'sniff');
  assert.equal(close.id, 'come');
  assert.ok(close.rise < shy.rise - 5 && close.yaw > 0.3);
});

test('首から先を持ちかえても、骨の長さは変わらず、体と脚は動かない', () => {
  const base = poseHorse(standing());
  for (const horse of HORSES) for (const camera of [-3, -1, 0, 1, 3]) {
    let m = meet(0.5, false);
    for (const touch of [stroke('neck'), stroke(natureOf(horse.id).minds, { side: -1 }), stroke(natureOf(horse.id).likes), null]) {
      m = run(m, horse, touch, 3);
      const look = lookOf(m, camera, true);
      for (const v of Object.values(look).flat()) assert.ok(typeof v !== 'number' || Number.isFinite(v));
      const p = carry(base, look);
      const line = [...p.neck.map((n) => n.o), p.head.o];
      BONE.neck.forEach((l, i) => assert.ok(Math.abs(dist(line[i], line[i + 1]) - l) < 1e-9));
      for (const f of bonesOf(p)) for (const [a, b] of [[f.x, f.y], [f.y, f.z], [f.z, f.x]]) assert.ok(Math.abs(dot(a, b)) < 1e-9 && Math.abs(dot(a, a) - 1) < 1e-9);
      assert.equal(p.legs, base.legs);
      // 鼻先が、床や胸にめり込まない
      const nose = p.head.o.map((v, i) => v - p.head.y[i] * BONE.head);
      assert.ok(nose[1] > 0.6 && nose[2] < -0.75, `鼻先 ${nose}`);
    }
  }
});

test('まっすぐ前を向いて何も動かさなければ、レースと同じ姿勢になる', () => {
  const p = poseHorse(standing());
  assert.equal(bonesOf(p).length, FACE_BONE + 4);
  for (const lip of p.face.slice(2)) assert.ok(dist(lip.o, p.head.o) < 1e-12);
  for (const ear of p.face.slice(0, 2)) assert.ok(dist(ear.y, p.head.y) < 1e-12 && dist(ear.x, p.head.x) < 1e-12);
});

test('体の場所を、形を作る姿勢の点から言い当てる', () => {
  const { head } = bindHorse();
  const zone = (x, h, f) => {
    const l = local(head, [x, h, -f]);
    return zoneOf([x, h, -f], { u: -l[1], w: -l[2] });
  };
  const face = (u, w) => zoneOf(head.o.map((v, i) => v - head.y[i] * u - head.z[i] * w), { u, w });
  assert.deepEqual([face(-0.08, 0.1), face(0.15, 0.06), face(0.2, -0.08), face(0.56, 0)], ['ears', 'forehead', 'cheek', 'muzzle']);
  assert.ok([face(0.15, 0.06), face(0.56, 0)].every(onFace));
  assert.deepEqual([zone(0.1, 1.45, 0.65), zone(0.05, 1.48, 0.2), zone(0.2, 1.2, 0.25), zone(0.1, 1.42, -0.2), zone(0.25, 1.1, -0.1), zone(0.2, 1.1, -0.35), zone(0.1, 0.82, 0), zone(0.2, 1.3, -0.7), zone(0.1, 0.4, 0.4)],
    ['neck', 'withers', 'shoulder', 'back', 'side', 'flank', 'belly', 'rump', 'legs']);
});

test('手入れの具合を馬ごとに残し、走るとつやだけが落ちる。壊れた記録でも始められる', () => {
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert.deepEqual(readCare('honey'), NEW_CARE);
  saveCare('honey', { shine: 0.9, trust: 0.4, found: true });
  saveCare('dusty', { shine: 0.5, trust: 0.1, found: false });
  soil('honey');
  const c = readCare('honey');
  assert.ok(c.shine < 0.6 && c.shine > 0.4);
  assert.deepEqual([c.trust, c.found, readCare('dusty').shine], [0.4, true, 0.5]);
  for (const broken of ['{', 'null', '3', '{"honey":{"shine":"x","trust":9}}', '{"honey":null}']) {
    kept.set('western-race:care', broken);
    assert.deepEqual(readCare('honey'), NEW_CARE);
  }
  delete globalThis.localStorage;
});
