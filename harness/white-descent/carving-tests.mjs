import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.mjs";
import { violation } from "./oracle.mjs";
import { run } from "./runner.mjs";
const core = loadCore();
const idle = { steer: 0, tuck: false, brake: false };
test("flat terrain cannot create kinetic energy and real snow dissipates it", () => {
  const { Descent } = loadCore(null, { flat: true });
  for (const snow of ["packed", "powder", "ice"]) {
    const r = new Descent(147, { snow });
    r.start();
    for (let i = 0; i < 500; i++) r.step({ ...idle, steer: 1, tuck: true });
    assert.equal(r.speed, 0);
    assert.equal(r.z, 0);
    r.speed = 12;
    for (let i = 0; i < 240; i++) {
      const v = r.speed;
      r.step(idle);
      assert.ok(r.speed < v);
    }
  }
});
test("fixed input carving and jumps reproduce exactly at 30, 60 and 120 Hz", () => {
  for (const model of ["sidecut", "relaxation"]) {
    const states = [30, 60, 120].map((fps) => {
      const r = new core.Descent(42, { model });
      r.start();
      for (let t = 0; t < 30; t++) {
        const input = {
          ...idle,
          steer: Math.sin(t),
          edge: t % 2,
          jump: t === 10 || t === 15,
        };
        for (let i = 0; i < fps; i++) r.advance(1 / fps, input);
      }
      assert.equal(r.jumps, 2);
      return r.snapshot();
    });
    assert.deepEqual(states[0], states[1]);
    assert.deepEqual(states[1], states[2]);
  }
});
test("sub-frame tap launches once, pause freezes air and interruptions clear held and pending actions", () => {
  const s = new core.SkiSession();
  s.dispatch("start");
  s.touch(1, "steer", 1);
  s.touch(2, "edge", 1);
  s.touch(3, "jump", 1);
  s.touch(3, "jump", null);
  s.stepTicks(20);
  assert.equal(s.race.jumps, 1);
  assert.ok(!s.race.grounded);
  s.dispatch("pointercancel");
  const paused = s.snapshot();
  s.stepTicks(60);
  assert.deepEqual(s.snapshot(), paused);
  s.dispatch("resume");
  s.stepTicks(240);
  assert.equal(s.race.landings, 1);
  s.key("Space", true);
  s.dispatch("resize");
  s.dispatch("resume");
  s.stepTicks(1);
  assert.deepEqual(s.input, idle);
  assert.equal(s.race.jumps, 1);
  s.key("Space", true);
  s.stepTicks(360);
  assert.equal(s.race.jumps, 2);
});
test("expert landing with excessive pitch falls, freezes on pause, recovers automatically", () => {
  const r = new core.Descent(147, { assistance: "expert" });
  r.start();
  for (let i = 0; i < 720; i++) r.step(idle);
  for (let i = 0; i < 170; i++) r.step({ ...idle, brake: true, jump: i === 0 });
  assert.equal(r.falls, 1);
  assert.ok(r.lastLandingAngle > 0.64);
  assert.ok(r.fallRemaining > 0);
  r.pause();
  const paused = r.snapshot();
  r.step(idle);
  assert.deepEqual(r.snapshot(), paused);
  r.resume();
  for (let i = 0; i < 300; i++) r.step(idle);
  assert.equal(r.fallRemaining, 0);
  assert.ok(r.speed > 0);
});
test("swept tree and rock intersections include grazing and descending crossings, exclude overhead passes", () => {
  for (const type of ["tree", "rock"]) {
    const r = new core.Descent(147, { assistance: "expert" });
    r.start();
    const o = r.obstacles.find((v) => v.type === type);
    const a = { x: o.x, z: o.z - 8, y: o.base },
      b = { ...a, z: o.z + 8 };
    const t = core.impact(a, b, o);
    assert.ok(t > 0 && t < 0.5);
    const high = o.base + o.height + 2;
    assert.equal(core.impact({ ...a, y: high }, { ...b, y: high }, o), null);
    assert.ok(
      core.impact({ ...a, y: high }, { ...b, y: high - 4 }, o) !== null,
    );
    // At 28 m/s both endpoints of this grazing chord miss the expanded trunk.
    r.x = o.x + o.radius + 0.419;
    r.z = o.z - 0.115;
    r.y = core.height(r.x, r.z, r.seed);
    r.speed = 28;
    const outside = (z) => Math.hypot(r.x - o.x, z - o.z) > o.radius + 0.42;
    assert.ok(outside(r.z) && outside(r.z + 28 / 120));
    r.step({ ...idle, tuck: true });
    assert.equal(r.strikes, 1);
    assert.equal(r.falls, 1);
    for (let i = 0; i < 480; i++) r.step(idle);
    assert.ok(r.z > o.z);
    assert.equal(r.strikes, 1);
  }
});
test("air oracle rejects excessive speed, NaN, penetration and impossible ballistics", () => {
  const s = new core.SkiSession();
  s.dispatch("start");
  s.key("Space", true);
  s.stepTicks(12);
  const before = s.snapshot();
  s.stepTicks(1);
  const now = s.snapshot();
  assert.equal(violation(now, before, s.input), null);
  for (const [change, kind] of [
    [{ speed: 29 }, "speed-limit"],
    [{ airPitch: NaN }, "non-finite"],
    [{ y: now.ground.height - 0.001 }, "ground-contact"],
    [{ verticalSpeed: now.verticalSpeed + 1 }, "ballistic-flight"],
  ]) {
    assert.equal(violation({ ...now, ...change }, before, s.input), kind);
  }
});
test("terrain lift and sustained berm turns finish within the original limit", () => {
  const straight = run(core, {
    seed: 147,
    controller: "straight",
    maxTicks: 21600,
  });
  assert.ok(straight.completed && straight.crests > 0);
  assert.equal(straight.crests, straight.landings);
  const turn = run(core, { seed: 147, controller: "turn", maxTicks: 21600 });
  assert.ok(turn.completed);
  assert.equal(turn.failureKind, null);
});

test("airborne strike stops horizontal travel without premature landing at seed 100041", () => {
  const fixture = JSON.parse(
    readFileSync("harness/white-descent/fixtures/air-impact.json", "utf8"),
  );
  const hit = run(core, {
    seed: fixture.seed,
    fixture: {
      ...fixture,
      maxTicks: 8460,
      events: fixture.events.filter((e) => e.at < 8460),
    },
  });
  assert.equal(hit.failureKind, null);
  assert.equal(hit.final.tick, 8460);
  assert.ok(hit.final.collisions.obstacle !== null);
  assert.equal(hit.final.speed, 0);
  assert.equal(hit.final.events.at(-1).tick, hit.final.tick);
  assert.equal(hit.final.grounded, false);
  const recovered = run(core, { seed: fixture.seed, fixture });
  assert.equal(recovered.failureKind, null);
  assert.equal(recovered.completed, true);
  assert.equal(recovered.final.falls, hit.final.falls + 1);
  assert.equal(recovered.final.fallRemaining, 0);
  assert.ok(recovered.final.z > hit.final.z);
});

test("assistance never steers across the hazard and preserves linked turns", () => {
  const race = new core.Descent(339056);
  race.start();
  const o = race.obstacles[0];
  race.z = o.z - 20;
  for (const sign of [-1, 1]) {
    race.x = o.x + 2 * sign;
    race.travelHeading = -sign * Math.atan(3 / 20);
    assert.equal(race.avoid(20), 0);
    // A projected hit on the exact centre must preserve the current side.
    race.travelHeading = -sign * Math.atan(2 / 20);
    assert.ok(race.avoid(20) * sign > 0);
    race.travelHeading = 0;
    assert.ok(race.avoid(20) * sign > 0);
  }
  // A full, unmodified run with the exact input from grid cell 36.
  const r = new core.Descent(339056);
  r.start();
  for (let i = 0; i < 21600 && r.phase === "skiing"; i++)
    r.step({ ...idle, steer: -0.65 * Math.sin((2 * Math.PI * i) / 880) });
  assert.equal(r.phase, "finished");
  assert.equal(r.strikes, 0);
});

test("full-course cracks trip grounded skis and a jump clears them (#150)", () => {
  const { Descent, cracks, crackAt } = core;
  assert.equal(crackAt(0, cracks[0].start), cracks[0]);
  assert.equal(crackAt(cracks[0].right, cracks[0].start), null);
  // Gliding straight on: one stumble at the lip, no fall, most speed lost.
  const glide = new Descent(147);
  glide.start();
  let before = 0;
  while (glide.z < cracks[0].start - 0.5) {
    before = glide.speed;
    glide.step(idle);
  }
  assert.ok(glide.grounded);
  while (glide.z < cracks[0].end + 2) glide.step(idle);
  assert.equal(glide.drops, 1);
  assert.equal(glide.falls, 0);
  assert.ok(glide.speed < before * 0.5);
  // The same line with a jump at the lip lands past it without a stumble.
  const jump = new Descent(147);
  jump.start();
  while (jump.z < cracks[0].start - 6) jump.step(idle);
  jump.step({ ...idle, jump: true });
  while (jump.z < cracks[0].end + 2) jump.step(idle);
  assert.equal(jump.drops, 0);
  assert.equal(jump.falls, 0);
  // Trial layouts never have cracks.
  const trial = new Descent(147, {}, { variant: "B0", layout: "open" });
  trial.start();
  trial.z = cracks[0].start + 1;
  trial.x = 0;
  trial.step(idle);
  assert.equal(trial.drops, 0);
});

test("low boulders clear with a jump; the tall ones beside them do not (#150)", () => {
  const { Descent, boulders } = core;
  const [low, tall] = boulders;
  assert.ok(low.height < 1.2 && tall.height > 3);
  for (const [o, expectStrike] of [
    [low, 0],
    [tall, 1],
  ]) {
    const r = new Descent(147, { assistance: "expert" });
    r.start();
    r.x = o.x;
    r.z = o.z - 7;
    r.y = core.height(r.x, r.z, 147);
    // Jump about half a flight before the rock, so it passes under the apex.
    r.speed = 14;
    r.step({ ...idle, jump: true });
    for (let i = 0; i < 240 && r.z < o.z + 4; i++) r.step(idle);
    assert.equal(r.strikes, expectStrike, `${o.height} m boulder`);
  }
});

test("full-course gates score in order, add no physics and skip trial layouts (#151)", () => {
  const { Descent, gates, crossGate, medal, GATE_PENALTY } = core;
  assert.equal(gates.length, 13);
  assert.ok(gates.every((g, i) => i === 0 || g.z > gates[i - 1].z));
  assert.equal(crossGate(gates[0], gates[0].x, gates[0].z - 1, gates[0].x + 5, gates[0].z + 1), true);
  assert.equal(crossGate(gates[0], gates[0].x + 6, gates[0].z - 1, gates[0].x + 6, gates[0].z + 1), false);
  assert.equal(GATE_PENALTY, 3);
  assert.deepEqual([medal(80), medal(90), medal(100), medal(120)], ["gold", "silver", "bronze", null]);
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  // Straight tuck: misses every gate, finishes exactly as before.
  const straight = new Descent(147);
  straight.start();
  while (straight.phase === "skiing") straight.step({ steer: 0, tuck: true, brake: false });
  assert.equal(straight.gate, 13);
  assert.deepEqual(straight.missed, gates.map((_, i) => i));
  assert.equal(straight.splits.length, 13);
  assert.ok(Math.abs(straight.time - 71.4) < 1e-6, String(straight.time));
  // Steering for each gate in turn (and round the first crack) passes all.
  const route = [...gates, { x: -15, z: 495 }].sort((a, b) => a.z - b.z);
  const r = new Descent(147);
  r.start();
  let w = 0;
  while (r.phase === "skiing") {
    while (w < route.length && r.z >= route[w].z) w++;
    const t = route[w] ?? { x: 0, z: 1800 };
    const err = Math.atan2(t.x - r.x, Math.max(14, t.z - r.z)) - r.heading;
    r.step({ steer: clamp(err * 2.5), tuck: Math.abs(err) < 0.12, brake: false });
  }
  assert.deepEqual(r.missed, []);
  assert.equal(r.falls + r.strikes + r.drops, 0);
  assert.ok(r.splits.every((t, i) => i === 0 || t > r.splits[i - 1]));
  assert.equal(medal(r.time), "gold");
  // Retry clears the gate bookkeeping; trial layouts never score gates.
  r.start();
  assert.deepEqual([r.gate, r.missed.length, r.splits.length], [0, 0, 0]);
  const trial = new Descent(147, {}, { variant: "B0", layout: "open" });
  trial.start();
  while (trial.phase === "skiing" && trial.z < 400) trial.step({ steer: 0, tuck: true, brake: false });
  assert.equal(trial.gate, 0);
});

test("Free Ride and the lesson score no gates and run the same physics; lesson steps advance only on their input (#151)", () => {
  const { Descent, advanceLesson, startLesson, lessonSteps, LESSON_HOLD } = core;
  // The same straight tuck with scoring off: no gate bookkeeping, same run.
  const free = new Descent(147);
  free.scoring = false;
  free.start();
  while (free.phase === "skiing") free.step({ steer: 0, tuck: true, brake: false });
  assert.deepEqual([free.gate, free.missed.length, free.splits.length], [0, 0, 0]);
  assert.ok(Math.abs(free.time - 71.4) < 1e-6, String(free.time));
  assert.equal(free.tick, 8568);
  // The lesson: steer both ways, hold tuck, hold brake, jump.
  const idle = { steer: 0, tuck: false, brake: false };
  let l = startLesson();
  assert.deepEqual(lessonSteps, ["steer", "tuck", "brake", "jump"]);
  // Nothing advances without input, and the wrong input does not count.
  for (const input of [idle, { ...idle, tuck: true }, { ...idle, brake: true }]) l = advanceLesson(l, input, 5, true);
  assert.equal(l.step, 0);
  l = advanceLesson(l, { ...idle, steer: -1 }, 0.1, false);
  assert.deepEqual([l.step, l.left, l.right], [0, true, false]);
  l = advanceLesson(l, { ...idle, steer: 0.4 }, 0.1, false);
  assert.equal(l.step, 0, "a light touch is not a turn");
  l = advanceLesson(l, { ...idle, steer: 1 }, 0.1, false);
  assert.equal(l.step, 1);
  // Tuck must be held without a break; tuck with brake does not count.
  l = advanceLesson(l, { ...idle, tuck: true }, LESSON_HOLD.tuck - 0.1, false);
  l = advanceLesson(l, idle, 0.1, false);
  assert.deepEqual([l.step, l.held], [1, 0]);
  l = advanceLesson(l, { ...idle, tuck: true, brake: true }, 9, false);
  assert.equal(l.step, 1);
  l = advanceLesson(l, { ...idle, tuck: true }, LESSON_HOLD.tuck, false);
  assert.equal(l.step, 2);
  l = advanceLesson(l, { ...idle, brake: true }, LESSON_HOLD.brake, false);
  assert.equal(l.step, 3);
  l = advanceLesson(l, { ...idle, tuck: true }, 1, false);
  assert.equal(l.step, 3);
  l = advanceLesson(l, idle, 0, true);
  assert.equal(l.step, lessonSteps.length);
  // Done stays done.
  assert.equal(advanceLesson(l, { ...idle, steer: 1 }, 1, true), l);
});

test("auto quality steps down on slow frames, back up only after a long fast window, and backs off from flapping (#152)", () => {
  const { AutoQuality, AUTO, levels, levelSettings, migrateQuality } = core;
  assert.deepEqual(levels, ["ultra", "high", "balanced", "lite"]);
  assert.deepEqual(levelSettings.balanced, { dpr: 1.5, fog: 680, spray: 1, lite: false }, "balanced is the former standard");
  assert.equal(levelSettings.lite.lite, true);
  assert.deepEqual(["standard", "light", "high", "lite", "auto", "bogus"].map(migrateQuality), ["auto", "lite", "high", "lite", "auto", undefined]);
  let now = 0;
  const run = (q, ms, frames) => {
    let changes = 0;
    for (let i = 0; i < frames; i++) {
      now += ms;
      if (q.frame(ms, now)) changes++;
    }
    return changes;
  };
  // Steady 30 fps (33 ms) sits between the thresholds: nothing moves.
  const steady = new AutoQuality("balanced");
  assert.equal(run(steady, 33, 3000), 0);
  assert.equal(steady.level, "balanced");
  // Slow frames: one level per window, then resolution below lite, to a floor.
  const slow = new AutoQuality("ultra");
  run(slow, 60, AUTO.DOWN_WINDOW + Math.ceil(AUTO.SETTLE_MS / 60));
  assert.equal(slow.level, "high");
  run(slow, 60, 2000);
  assert.equal(slow.level, "lite");
  assert.equal(slow.scale, AUTO.MIN_SCALE);
  // A single hitch never moves it.
  const hitch = new AutoQuality("balanced");
  for (let i = 0; i < 400; i++) {
    now += 16;
    hitch.frame(i === 200 ? 400 : 16, now);
  }
  assert.ok(["balanced", "high"].includes(hitch.level));
  assert.notEqual(hitch.level, "lite");
  // Fast frames climb, but no sooner than the up window and the back-off.
  const fast = new AutoQuality("lite");
  run(fast, 16, AUTO.UP_WINDOW - 1);
  assert.equal(fast.level, "lite", "no step up before a full window");
  run(fast, 16, 1);
  assert.equal(fast.level, "balanced");
  // The next step up waits for the back-off after that change.
  const changed = now;
  let next = 0;
  while (fast.level === "balanced") {
    now += 16;
    fast.frame(16, now);
    next = now;
  }
  assert.equal(fast.level, "high");
  assert.ok(next - changed >= AUTO.BACKOFF_MS, String(next - changed));
  // Flapping: a step up that is too much comes straight back down, and the
  // next try waits twice as long.
  const flap = new AutoQuality("balanced");
  // Frames of `ms` until the level changes; returns the time it did.
  const until = (q, ms) => {
    const from = q.level;
    for (let i = 0; i < 100000 && q.level === from; i++) {
      now += ms;
      q.frame(ms, now);
    }
    return now;
  };
  until(flap, 16);
  assert.equal(flap.level, "high");
  const down = until(flap, 60);
  assert.equal(flap.level, "balanced");
  const again = until(flap, 16);
  assert.equal(flap.level, "high");
  // It climbed again only after the doubled back-off.
  assert.ok(again - down >= AUTO.BACKOFF_MS * 2, String(again - down));
  // Gaps over a second (a hidden tab) are not frames.
  const gap = new AutoQuality("balanced");
  assert.equal(run(gap, 5000, 50), 0);
});
test("the pad's dead-zone setting moves only the steering threshold; standard is the #162 tuning (#152)", () => {
  const { resolvePad, neutralPad, padZones } = core;
  const zero = neutralPad();
  // Standard is exactly the old function, across a sweep with hysteresis.
  const old = (x, y, p) => {
    const brake = y >= (p.brake ? 0.4 : 0.62);
    const tuck = y <= -(p.tuck ? 0.3 : 0.48);
    const a = Math.abs(x);
    const steer = a < (p.steer ? 0.11 : 0.17) ? 0 : Math.sign(x) * Math.min(1, (a - 0.1) / 0.84);
    return { steer, tuck, brake };
  };
  let a = zero, b = zero;
  for (let i = 0; i <= 400; i++) {
    const x = Math.sin(i * 0.13) * 1.2, y = Math.cos(i * 0.07) * 1.1;
    a = resolvePad(x, y, a, padZones.standard.zone);
    b = old(x, y, b);
    assert.deepEqual(a, b, `step ${i}`);
  }
  // 0.2 steers with a narrow or standard zone, not with a wide one.
  assert.ok(resolvePad(0.2, 0, zero, padZones.narrow.zone).steer > 0);
  assert.ok(resolvePad(0.2, 0, zero, padZones.standard.zone).steer > 0);
  assert.equal(resolvePad(0.2, 0, zero, padZones.wide.zone).steer, 0);
  // Every zone still reaches full lock and keeps tuck and brake where they were.
  for (const { zone } of Object.values(padZones)) {
    assert.equal(resolvePad(-0.94, 0, zero, zone).steer, -1);
    assert.equal(resolvePad(1.3, 0, zero, zone).steer, 1);
    assert.deepEqual(resolvePad(0, -0.5, zero, zone), { steer: 0, tuck: true, brake: false });
    assert.deepEqual(resolvePad(0, 0.63, zero, zone), { steer: 0, tuck: false, brake: true });
    // Diagonal: steering and tuck together.
    const diagonal = resolvePad(0.7, -0.7, zero, zone);
    assert.ok(diagonal.steer > 0.5 && diagonal.tuck && !diagonal.brake);
  }
});
