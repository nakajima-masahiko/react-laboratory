// SNOW SHRINE (snow-shrine.ts), the second course of the world
// tour.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, snowShrine: course, shrineLane, AVENUE, avenueX, torii, SORI, toro, huts, pools, wayAt } = core;

test("the game lists it with the world tour, and its scenery is on no other course", () => {
  assert.ok(courses.includes(course) && course.world && !course.secret);
  for (const o of courses) assert.equal(o.woods === "rime", o === course, o.id);
});

test("every line comes to the finish, the clean ones without a fall in about 55 seconds", () => {
  for (const seed of [147, 23, 9001])
    for (const name of Object.keys(lines)) {
      const o = ride(course, seed, name);
      assert.ok(o.finished, `${name} ${seed}`);
      if (["fast", "safe"].includes(name)) assert.equal(o.falls + o.strikes + o.missed, 0, JSON.stringify(o));
    }
  const { time } = ride(course, 147, "fast");
  assert.ok(time > 50 && time < 60, String(time));
});

test("the fences lead between the posts of every torii", () => {
  for (const steer of [-1, 1]) {
    const r = new Descent(147, {}, undefined, course);
    r.start();
    while (r.phase === "skiing" && r.tick < 240 * 90) {
      // Into the avenue from the middle, and then hard to one side.
      r.step({ steer: r.z < AVENUE.from ? Math.max(-1, Math.min(1, -r.x * 0.1 - r.heading)) : steer, tuck: false, brake: false });
      const [left, right] = shrineLane(r.z);
      assert.ok(r.x >= left - 1e-9 && r.x <= right + 1e-9);
      if (torii.some((z) => Math.abs(z - r.z) < 0.6)) assert.ok(Math.abs(r.x - avenueX(r.z)) < 5.95, `${r.x} ${r.z}`);
    }
    assert.equal(r.phase, "finished");
  }
});

test("the company keeps clear of all that stands on the way, and a crane flies down the avenue", () => {
  const r = new Descent(147, {}, undefined, course);
  for (const m of course.company)
    for (let z = m.way[0].z; z <= m.way.at(-1).z; z += 0.5) for (const o of r.obstacles) assert.ok(Math.hypot(o.x - wayAt(m, z), o.z - z) > o.radius + (m.kind === "crane" ? 2.5 : 1), `${m.kind} ${z}`);
  for (const z of torii) assert.ok(Math.abs(wayAt(course.company[0], z) - avenueX(z)) < 1.2, String(z));
});

test("lanterns, the pool of the monkeys and the huts leave a way round, and stand clear of the landing", () => {
  const all = new Descent(147, {}, undefined, course).obstacles;
  for (const { x, z } of [...toro, ...huts, { x: pools[0][0], z: pools[0][1] }]) {
    const o = all.find((o) => o.x === x && o.z === z);
    assert.ok(o, String(z));
    const [left, right] = shrineLane(z);
    assert.ok(Math.max(x - o.radius - left, right - x - o.radius) >= 4, String(z));
    // Even the fastest flight off the bridge ends well before the pool.
    assert.ok(z < SORI.z || z - SORI.z > 90, String(z));
  }
});

test("the red bridge throws one into the air, and its rails hold", () => {
  for (const steer of [-1, 0, 1]) {
    const r = new Descent(147, {}, undefined, course);
    r.start();
    let high = 0;
    while (r.phase === "skiing" && r.z < 830) {
      const middle = Math.max(-1, Math.min(1, (core.shrineWay(r.z + 9) - r.x) * 0.12 - r.heading));
      r.step({ steer: r.z < 768 ? middle : steer, tuck: false, brake: false });
      if (r.z > SORI.z - 8 && r.z < SORI.z + 8) assert.ok(Math.abs(r.x) < SORI.half - 0.7, `${r.x} ${r.z}`);
      if (r.z > SORI.z) high = Math.max(high, r.y - r.ground(r.x, r.z));
    }
    if (!steer) assert.ok(high > 0.6, String(high));
  }
});
