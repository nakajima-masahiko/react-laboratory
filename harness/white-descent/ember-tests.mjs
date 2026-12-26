// EMBER RUN (ember-run.ts), the fifth course of the world tour.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, emberRun: course, emberLane, gorgeX, GORGE, geysers, geyserAt, lava, CAVE, pillars, gems, LAKE, SHORE, wayAt } = core;

test("the game lists it with the world tour, and its scenery is on no other course", () => {
  assert.ok(courses.includes(course) && course.world && !course.secret);
  for (const o of courses) assert.equal(Boolean(o.ember), o === course, o.id);
});

test("every line comes to the finish, the clean ones without a fall in about 54 seconds", () => {
  for (const seed of [147, 23, 9001])
    for (const name of Object.keys(lines)) {
      const o = ride(course, seed, name);
      assert.ok(o.finished, `${name} ${seed}`);
      if (["fast", "safe"].includes(name)) assert.equal(o.falls + o.strikes + o.missed, 0, JSON.stringify(o));
    }
  const { time } = ride(course, 147, "fast");
  assert.ok(time > 49 && time < 59, String(time));
});

test("the fences keep one off the lava, the geysers and the columns", () => {
  for (const steer of [-1, 1]) {
    const r = new Descent(147, {}, undefined, course);
    r.start();
    while (r.phase === "skiing" && r.tick < 240 * 90) {
      r.step({ steer, tuck: false, brake: false });
      const [left, right] = emberLane(r.z);
      assert.ok(r.x >= left - 1e-9 && r.x <= right + 1e-9);
      if (r.z > GORGE.from && r.z < GORGE.to) assert.ok(Math.abs(r.x - gorgeX(r.z)) < GORGE.half - 0.7, `${r.x} ${r.z}`);
      if (r.z > CAVE.from && r.z < CAVE.to) assert.ok(Math.abs(r.x) < CAVE.half - 0.7, `${r.x} ${r.z}`);
      for (const g of geysers) assert.ok(Math.hypot(r.x - g.x, r.z - g.z) > 3, String(r.z));
      assert.ok(Math.hypot(r.x - LAKE.x, r.z - LAKE.z) > LAKE.r + 10);
      for (const [x, z] of lava.flat()) if (z < 250 || z > 300) assert.ok(Math.hypot(r.x - x, r.z - z) > 4, `${r.x} ${r.z}`);
    }
    assert.equal(r.phase, "finished");
  }
  // The bridge of snow over the lava is whole.
  const r = new Descent(147, {}, undefined, course);
  for (let x = -7; x <= 7; x++) assert.ok(Math.abs(r.ground(x, 278) - r.ground(0, 278)) < 0.6, String(x));
  assert.ok(r.ground(0, SHORE + 40) < 0);
});

test("the geysers go up one after the other, each before the skier is beside it", () => {
  let last = 0;
  for (const g of geysers) {
    let z = g.z - 200;
    while (geyserAt(g, z) < 0.3) z++;
    assert.ok(z > last && z < g.z - 40, `${z} ${g.z}`);
    last = z;
  }
});

test("the horse and the seals go round all that stands on the way, inside the fences", () => {
  const r = new Descent(147, {}, undefined, course);
  for (const m of course.company) for (let z = m.way[0].z; z <= Math.min(course.length, m.way.at(-1).z); z += 0.5) {
    for (const o of r.obstacles) assert.ok(Math.hypot(o.x - wayAt(m, z), o.z - z) > o.radius + 1.2, `${m.kind} ${z}`);
    const [left, right] = emberLane(z);
    assert.ok(wayAt(m, z) > left + 1 && wayAt(m, z) < right - 1, `lane ${z}`);
  }
});

test("there is a way round each pillar and each great piece of ice, and room for the head in the cave", () => {
  const r = new Descent(147, {}, undefined, course);
  for (const c of [...pillars, ...gems]) {
    const o = r.obstacles.find((o) => o.x === c.x && o.z === c.z),
      [left, right] = emberLane(c.z);
    assert.ok(o && Math.max(c.x - o.radius - left, right - c.x - o.radius) >= 6, String(c.z));
  }
  assert.ok(CAVE.high > 9);
  // The glacier stands over the cave on both sides.
  for (let z = CAVE.from + 10; z < CAVE.to - 10; z += 10) for (const s of [-16, 16]) assert.ok(r.ground(s, z) - r.ground(0, z) > 9, String(z));
});
