// #153 phase 6: Free Ride's tricks and places to find.
import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.mjs";
import { clamp, habit, habits, hold, none, press, start as begin } from "./free-habits.mjs";
const core = loadCore();
const { Descent, TrickJudge, courses, northRidge, alpineExpress, sightAt, conditions, STEP } = core;
const start = (course = northRidge, options) => begin(course, options);
// Ski down the middle to z, then jump and press what air(t) says.
const jump = (s, air, z = s.r.z + 60) => {
  const { r, judge } = s;
  while (r.z < z && r.phase === "skiing") r.step({ ...none, steer: hold(r) });
  const n = judge.landed;
  r.step({ ...none, jump: true });
  while (!r.grounded) r.step({ ...none, ...air(r.airTime) });
  return judge.landed > n ? judge.last : null;
};

test("a jump: a 360, a grab, a spread, and both in one flight (#153)", () => {
  const s = start();
  assert.equal(jump(s, () => none, 150).name, "ジャンプ");
  const spin = jump(s, press("steer", 0.1, 0.3, 1));
  assert.equal(spin.name, "360");
  assert.equal(jump(s, press("tuck", 0.1, 0.6)).name, "グラブ");
  assert.equal(jump(s, press("brake", 0.1, 0.6)).name, "スプレッド");
  const combo = jump(s, (t) => (t > 0.1 && t < 0.6 ? { steer: -1, tuck: true } : {}));
  assert.equal(combo.name, "360 グラブ");
  assert.ok(combo.points > spin.points);
  assert.equal(s.judge.score % 10, 0);
  assert.equal(s.r.falls, 0);
});
test("holding a turn or the tuck into a jump is no trick; too short or too late is none (#153)", () => {
  const s = start();
  const { r, judge } = s;
  while (r.z < 150) r.step({ ...none, steer: hold(r) });
  r.step({ steer: 0.8, tuck: true, brake: false, jump: true });
  while (!r.grounded) r.step({ steer: 0.8, tuck: true, brake: false });
  assert.equal(judge.last.name, "ジャンプ");
  assert.equal(judge.spin, 0);
  assert.equal(jump(s, press("tuck", 0.1, 0.3)).name, "ジャンプ");
  // Turned too late: the snow comes first.
  assert.equal(jump(s, press("steer", 0.75, 1, 1)).name, "ジャンプ");
  assert.equal(r.falls, 0);
  // The drawing still comes round to the front.
  for (let i = 0; i < 120; i++) r.step(none);
  assert.ok(Math.abs(judge.spin) < 0.01);
});
test("a 720 needs a kicker: not off the flat, yes off ALPINE EXPRESS's (#153)", () => {
  const twice = (t) => ((t > 0.02 && t < 0.2) || (t > 0.25 && t < 0.4) ? { steer: 1 } : {});
  const flat = start();
  assert.equal(jump(flat, twice, 150).name, "360");
  const names = [];
  for (let z = 452; z <= 462; z += 0.5) {
    const s = start(alpineExpress), { r } = s;
    while (r.z < z) r.step({ steer: hold(r), tuck: true, brake: false });
    const l = jump(s, twice, z);
    if (l) names.push(`${l.name}${l.bonus ? "+" + l.bonus : ""}`);
  }
  assert.ok(names.includes("720+ジャンプ台"), names.join());
});
test("HEAVEN'S EDGE: off its kickers a 1080 comes round (#153)", () => {
  const course = core.heavensEdge,
    z0 = core.edgeKickers[0];
  const thrice = (t) => ([0.02, 0.3, 0.6].some((a) => t > a && t < a + 0.2) ? { steer: 1 } : {});
  const s = start(course), { r } = s;
  while (r.z < z0 - 5) {
    const x = core.edgeCrests(r.z + 25).narrow;
    r.step({ steer: clamp((Math.atan2(x - r.x, 25) - r.heading) * 3, -1, 1), tuck: true, brake: false });
  }
  const l = jump(s, thrice, z0 - 5);
  assert.equal(l.name, "1080");
  assert.equal(l.bonus, "飛び越え・ジャンプ台");
  assert.equal(r.falls, 0);
});
test("the same trick again is worth half; a fall is worth nothing (#153)", () => {
  const s = start();
  const a = jump(s, press("steer", 0.1, 0.3, 1), 130),
    b = jump(s, press("steer", 0.1, 0.3, 1)),
    c = jump(s, press("steer", 0.1, 0.3, 1));
  assert.ok(Math.abs(b.points - a.points / 2) <= 10 && Math.abs(c.points - a.points / 4) <= 10);
  assert.equal(c.repeat, 2);
  // Expert skiers fall when they land leaning back in the spread.
  const e = start(northRidge, { assistance: "expert" });
  const n = jump(e, press("brake", 0.1, 2), 200);
  assert.equal(e.r.falls, 1);
  assert.equal(n, null);
  assert.equal(e.judge.score, 0);
  // A new run starts from nothing.
  s.r.start();
  s.r.step(none);
  assert.deepEqual([s.judge.score, s.judge.landed, s.judge.last], [0, 0, null]);
});
test("a rock or a crack jumped over counts once a run (#153)", () => {
  const s = start(), { r, judge } = s;
  while (r.z < 484) r.step({ steer: hold(r), tuck: false, brake: false });
  const over = jump(s, () => none, 484);
  assert.equal(over.bonus, "飛び越え");
  const lane = core.whiteForest, f = start(lane);
  const low = f.r.obstacles.find((o) => o.height < 1);
  while (f.r.z < low.z - 9) f.r.step({ steer: hold(f.r, -8.2), tuck: false, brake: false });
  assert.equal(jump(f, () => none, 0)?.bonus, "飛び越え");
  assert.equal(judge.landed, 1);
});
test("variety beats repetition on every course; every habit finishes (#153)", () => {
  for (const c of courses) {
    const by = Object.fromEntries(Object.entries(habits).map(([k, v]) => [k, habit(c, v)]));
    for (const [k, v] of Object.entries(by)) assert.ok(v.done, `${c.id} ${k}`);
    assert.ok(by.mixed.score > by["360 grab"].score * 1.3, `${c.id} ${JSON.stringify(by)}`);
    assert.ok(by["360"].score > by.hop.score, c.id);
  }
});
test("every place can be reached in one run, without a fall, in any weather (#153)", () => {
  const ids = courses.flatMap((c) => c.sights.map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const base of courses) {
    assert.ok(base.sights.length >= 3);
    for (const w of core.weatherOrder) {
      const c = conditions(base, w), { r, free } = start(c);
      let finds = 0;
      free.onFind = () => finds++;
      while (r.phase === "skiing" && r.tick < 120 * 300) {
        const s = c.sights.find((s) => s.z > r.z);
        // Along the middle, out to the edge beside the place, and back; past
        // whatever stands in the way.
        const out = s && s.z - r.z < 90 ? s.side * (r.half - 8) : 0;
        const o = r.obstacles.find((o) => o.z > r.z && o.z < r.z + 32 && Math.abs(o.x - r.x) < o.radius + 3);
        const band = c.routes?.safe.find((p) => p.z > r.z && p.z < r.z + 85);
        // In a canyon and on a ridge the way round already runs under the place.
        const near = s && s.z - r.z < 90 && (!band || s.z < band.z || ((c.centre || c.clouds) && band.x * s.side > 0));
        const x = band && !near ? band.x : o ? o.x + (Math.sign(r.x - o.x) || 1) * (o.radius + 5) : out;
        r.step({ steer: clamp((x - r.x) * 0.06 - r.heading, -1, 1), tuck: false, brake: r.speed > 16 });
      }
      assert.equal(r.phase, "finished");
      assert.equal(r.falls, 0, `${c.id} ${w}`);
      assert.deepEqual(free.view().found, c.sights.map((s) => s.id), `${c.id} ${w}`);
      assert.equal(finds, c.sights.length);
      for (const s of c.sights) assert.ok(Math.abs(sightAt(s, r.half).x) > r.half + 5);
    }
  }
  // The middle of the piste finds nothing: a place asks for a detour.
  for (const c of courses) {
    const { r, free } = start(c);
    while (r.phase === "skiing" && r.tick < 120 * 300) r.step({ ...none, steer: hold(r) });
    assert.deepEqual(free.view().found, []);
  }
});
test("Free Ride watches only: the run is the same with it on or off (#153)", () => {
  const { r, free } = start(alpineExpress), plain = new Descent(147, {}, undefined, alpineExpress);
  plain.start();
  while (r.phase === "skiing") {
    const i = { steer: Math.sin(r.tick / 90), tuck: r.tick % 200 < 90, brake: r.tick % 500 > 470, jump: r.tick % 260 === 0 };
    r.step(i);
    plain.step(i);
  }
  assert.deepEqual(r.snapshot(), plain.snapshot());
  assert.ok(free.judge.landed > 5);
  assert.ok(new TrickJudge().score === 0 && STEP === 1 / 120);
});
