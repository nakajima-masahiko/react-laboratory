// SNOW SHRINE (snow-shrine.ts), the trial of the second course of the world
// tour. It is not in the list of courses yet, so it is checked on its own.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, snowShrine: course, shrineLane, AVENUE, avenueX, torii, wayAt } = core;

test("it is a trial: the game does not list it yet", () => {
  assert.ok(!courses.includes(course) && course.world);
});

test("every line comes to the finish, the clean ones without a fall in about half a minute", () => {
  for (const seed of [147, 23, 9001])
    for (const name of Object.keys(lines)) {
      const o = ride(course, seed, name);
      assert.ok(o.finished, `${name} ${seed}`);
      if (["fast", "safe"].includes(name)) assert.equal(o.falls + o.strikes + o.missed, 0, JSON.stringify(o));
    }
  const { time } = ride(course, 147, "fast");
  assert.ok(time > 28 && time < 36, String(time));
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

test("the cranes keep clear of the rime, and one flies down the avenue", () => {
  const r = new Descent(147, {}, undefined, course);
  for (const m of course.company)
    for (let z = m.way[0].z; z <= m.way.at(-1).z; z += 0.5) for (const o of r.obstacles) assert.ok(Math.hypot(o.x - wayAt(m, z), o.z - z) > o.radius + 2.5, `${z}`);
  for (const z of torii) assert.ok(Math.abs(wayAt(course.company[0], z) - avenueX(z)) < 1.2, String(z));
});
