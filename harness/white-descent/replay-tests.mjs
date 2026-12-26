// #154, first stage: a saved run plays back as it was skied.
import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.mjs";
import { hold } from "./free-habits.mjs";
const core = loadCore();
const { courses, conditions, northRidge, Descent, SkiSession, Field, FreeRide } = core;
const { MoveRecorder, Replay, readSaved, older, LONGEST, playTape, emptyInput, ENGINE_VERSION } = core;

// Weaving, tucking, braking, jumping, with turns and grabs in the air.
const steer = (r) =>
  r.grounded
    ? {
        // Beside drops, along the way round them.
        steer: r.course.narrows
          ? hold(r)
          : Math.max(-1, Math.min(1, (Math.sin(r.z / 60) * 14 - r.x) * 0.06 - r.heading)),
        tuck: r.tick % 400 < 300,
        brake: r.tick % 900 > 860,
        jump: r.tick % 500 === 0,
      }
    : { steer: r.airTime > 0.05 ? 1 : 0, tuck: r.airTime > 0.05, brake: false };
function ski(course, mode = "race", drive = steer) {
  const s = new SkiSession(147, undefined, course), r = s.race;
  const field = new Field(r), free = new FreeRide(r), moves = new MoveRecorder();
  free.switch(mode === "free");
  const seen = [];
  r.onStep = (input) => {
    field.follow(input);
    free.follow(input);
    moves.sample(r, free.on ? free.judge : null);
    seen.push({
      tick: r.tick, x: r.x, y: r.y, z: r.z, speed: r.speed, heading: r.heading,
      grounded: r.grounded, fallen: r.fallRemaining > 0, spin: free.judge.spin,
    });
  };
  s.dispatch("start");
  while (r.phase === "skiing" && r.tick < 120 * LONGEST) {
    s.setInput(drive(r));
    s.stepTicks(1);
  }
  // A driver that cannot get down fails here instead of never ending.
  assert.equal(r.phase, "finished", `${course.id}: stuck at ${r.z} m`);
  const run = {
    score: r.time, time: r.time, missed: 0, topSpeed: r.topSpeed * 3.6,
    falls: r.falls, splits: [...r.splits],
  };
  const saved = {
    v: 1, at: Date.now(), engine: ENGINE_VERSION, course: course.id,
    weather: course.weather ?? "clear", seed: 147, mode, run, tricks: free.judge.score,
    tape: field.recorder.tape(run.score, run.time), moves: moves.moves,
  };
  return { saved, seen, falls: r.falls };
}
const play = (saved, course) => {
  const race = new Descent(saved.seed, {}, undefined, course);
  return { race, replay: new Replay(saved, race, emptyInput()) };
};

test("a replay follows the run it was saved from, on every course (#154)", (t) => {
  for (const base of courses)
    for (const w of ["clear", "night"]) {
      const course = conditions(base, w), at = `${base.id} ${w}`;
      const { saved, seen, falls } = ski(course);
      const read = readSaved(structuredClone(saved));
      assert.deepEqual(read, saved, at);
      const { race, replay } = play(read, course);
      let path = 0, height = 0, speed = 0;
      for (const [i, s] of seen.entries()) {
        replay.seek(s.tick / 120);
        path = Math.max(path, Math.hypot(race.x - s.x, race.z - s.z));
        height = Math.max(height, Math.abs(race.y - s.y));
        // Away from a stumble or a strike, where the speed itself jumps.
        const near = seen.slice(Math.max(0, i - 24), i + 25);
        if (near.every((n) => Math.abs(n.speed - s.speed) < 1.5 && !n.fallen))
          speed = Math.max(speed, Math.abs(race.speed - s.speed));
      }
      t.diagnostic(`${at}: ${path.toFixed(3)} m, height ${height.toFixed(2)} m, ${speed.toFixed(2)} m/s, ${falls} falls`);
      assert.ok(path < (falls ? 0.8 : 0.15), `${at}: ${path} m off the path`);
      assert.ok(height < 0.6, `${at}: ${height} m off in height`);
      assert.ok(speed < 1, `${at}: ${speed} m/s off`);
      replay.seek(replay.end);
      assert.equal(race.phase, "finished", at);
      assert.ok(Math.abs(race.z - course.length) < 0.01, at);
    }
});
test("the curve between samples has no corners (#154)", (t) => {
  const course = courses.find((c) => c.id === "alpine-express");
  const { saved, seen, falls } = ski(course);
  assert.equal(falls, 0);
  const { race, replay } = play(saved, course);
  // Largest change of direction from one drawn frame to the next, at 60 a
  // second, on the replay's curve and on the ghost's straight pieces.
  const worst = (place) => {
    let most = 0, before = null, last = null;
    for (let t = 1; t < replay.end - 1; t += 1 / 60) {
      replay.seek(t);
      const p = place(t);
      if (last && race.speed > 8) {
        const d = Math.atan2(p.x - last.x, p.z - last.z);
        if (before !== null) most = Math.max(most, Math.abs(d - before));
        before = d;
      } else before = null;
      last = p;
    }
    return most;
  };
  const curve = worst(() => ({ x: race.x, z: race.z }));
  const ghost = worst((at) => playTape(saved.tape, at * 120, () => 0));
  // The run itself: seen[n - 1] is tick n.
  const real = worst((at) => seen[Math.round(at * 120) - 1]);
  t.diagnostic(`run ${real.toFixed(4)} rad, replay ${curve.toFixed(4)} rad, ghost ${ghost.toFixed(4)} rad`);
  assert.ok(curve < real * 1.2, `${curve} against ${real} rad`);
  assert.ok(ghost > real * 1.5, "the check can tell a corner");
});
test("a skier put back up the course is not drawn on the way there (#154)", () => {
  const course = courses.find((c) => c.id === "alpine-express");
  const { saved } = ski(course);
  // From sample 300 on, 40 m back up and 5 m aside.
  const { data } = saved.tape;
  for (let k = 300; k < data.length / 6 - 1; k++) {
    data[k * 6] += 500;
    data[k * 6 + 2] -= 4000;
  }
  const { race, replay } = play(saved, course);
  const [before, after] = [299, 300].map((k) => data[k * 6 + 2] / 100);
  for (let t = 29; t < 31; t += 1 / 120) {
    replay.seek(t);
    assert.ok(race.speed < 45, `${race.speed} m/s at ${t}`);
    // Sample k is at tick 12 k + 1.
    const since = t - (300 * 12 + 1) / 120;
    if (since < -0.1) assert.ok(race.z < before + 0.01, `${race.z} at ${t}`);
    else if (since > 0)
      assert.ok(race.z > after - 0.01 && race.z < after + since * 45 + 0.01, `${race.z} at ${t}`);
  }
});
test("SECRET VALLEY: over the edge once, set back, and on: the replay shows just that (#154)", () => {
  const course = courses.find((c) => c.narrows);
  // Straight on where the path bends, the first time.
  let set = false, z = 0;
  const { saved, seen } = ski(course, "race", (r) => {
    if (r.z < z - 6) set = true;
    z = r.z;
    if (!set && r.z > 140) return { steer: 1, tuck: false, brake: false };
    // Set back at the mouth of the lanes: down the first of them, slowly.
    if (set && r.x > -14 && r.z < 615)
      return { steer: hold(r, course.centre(r.z + 6) - 6), tuck: false, brake: r.speed > 7 };
    return steer(r);
  });
  const back = seen.findIndex((s, i) => i && s.z < seen[i - 1].z - 6);
  assert.ok(back > 0, "the run goes over the edge");
  const { race, replay } = play(readSaved(structuredClone(saved)), course);
  let path = 0, height = 0;
  for (const [i, s] of seen.entries()) {
    replay.seek(s.tick / 120);
    // Within the tenth of a second of the set-back it waits at the fall.
    if (Math.abs(i - back) <= 12) {
      const ends = [seen[back - 12], seen[back - 1], seen[back]];
      assert.ok(ends.some((e) => Math.hypot(race.x - e.x, race.z - e.z) < 5), `between at ${s.tick}`);
      continue;
    }
    path = Math.max(path, Math.hypot(race.x - s.x, race.z - s.z));
    height = Math.max(height, Math.abs(race.y - s.y));
    assert.ok(race.speed < 45, `${race.speed} m/s at ${s.tick}`);
  }
  assert.ok(path < 0.8, `${path} m off the path`);
  assert.ok(height < 2, `${height} m off in height`);
});
test("seeking gives the same picture as playing there, either way (#154)", () => {
  const { saved } = ski(northRidge, "free");
  const a = play(saved, northRidge), b = play(saved, northRidge);
  const state = ({ race, replay }) =>
    JSON.stringify([
      race.x, race.y, race.z, race.heading, race.travelHeading, race.speed, race.edgeAngle,
      race.grounded, race.airTime, race.airPitch, race.fallRemaining, race.phase, replay.trick,
    ]);
  for (let i = 0; i < 600; i++) a.replay.advance(1 / 60);
  const there = a.replay.time;
  assert.ok(Math.abs(there - 10) < 1e-6);
  b.replay.seek(1e9);
  assert.equal(b.race.phase, "finished");
  assert.equal(b.replay.playing, false);
  b.replay.seek(there);
  assert.equal(b.race.phase, "skiing");
  assert.equal(state(b), state(a));
  b.replay.seek(-5);
  assert.equal(b.replay.time, 0);
});
test("rate, pause, the end and playing again (#154)", () => {
  const { saved } = ski(northRidge);
  const { race, replay } = play(saved, northRidge);
  for (const rate of [0.25, 0.5, 1, 2]) {
    replay.seek(5);
    replay.rate = rate;
    for (let i = 0; i < 60; i++) replay.advance(1 / 60);
    assert.ok(Math.abs(replay.time - 5 - rate) < 1e-9);
  }
  replay.toggle();
  const { time } = replay;
  replay.advance(1);
  assert.equal(replay.time, time);
  replay.toggle();
  for (let i = 0; i < 4000; i++) replay.advance(0.1);
  assert.equal(replay.time, replay.end);
  assert.equal(replay.playing, false);
  replay.toggle();
  assert.equal(replay.time, 0);
  assert.equal(race.phase, "skiing");
  assert.equal(race.z < 0.5, true);
});
test("Free Ride's spins come back, always the way they went (#154)", () => {
  const { saved, seen } = ski(northRidge, "free");
  assert.ok(Math.max(...seen.map((s) => Math.abs(s.spin))) > 6, "the run has a full turn");
  const { replay } = play(saved, northRidge);
  let before = null, worst = 0;
  for (const s of seen) {
    replay.seek(s.tick / 120);
    const off = replay.trick.spin - s.spin;
    worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))));
    if (before !== null) {
      const step = replay.trick.spin - before;
      assert.ok(Math.abs(Math.atan2(Math.sin(step), Math.cos(step))) < 0.3, `jump at ${s.tick}`);
    }
    before = replay.trick.spin;
  }
  assert.ok(worst < 0.6, `${worst} rad`);
});
test("a broken, foreign or future record is not played (#154)", () => {
  const { saved } = ski(northRidge);
  assert.ok(readSaved(saved));
  for (const bad of [
    null, 3, "x", [], {},
    { ...saved, v: 2 },
    { ...saved, course: "moon" },
    { ...saved, course: "alpine-express" },
    { ...saved, weather: "rain" },
    { ...saved, mode: "lesson" },
    { ...saved, seed: 1.5 },
    { ...saved, at: NaN },
    { ...saved, tricks: undefined },
    { ...saved, engine: 2 },
    { ...saved, run: { ...saved.run, time: "1" } },
    { ...saved, tape: { ...saved.tape, data: saved.tape.data.slice(6) .with(0, NaN) } },
    { ...saved, moves: saved.moves.slice(4) },
    { ...saved, moves: saved.moves.with(3, null) },
  ])
    assert.equal(readSaved(bad), null);
  assert.equal(older(saved), false);
  assert.equal(older({ ...saved, engine: "white-descent-1.0" }), true);
  assert.equal(LONGEST, 600);
});
test("a record's size (#154)", (t) => {
  for (const course of courses) {
    const { saved } = ski(course);
    const size = JSON.stringify(saved).length;
    t.diagnostic(`${course.id}: ${Math.round(saved.run.time)} s, ${Math.round(size / 1000)} kB`);
    assert.ok(size < 80_000, `${course.id}: ${size}`);
  }
});
test("going round the skier: the whole way, never under or through them (#154)", () => {
  const { behind, turn, zoom, offset, takeOver } = core.orbit;
  const o = behind();
  assert.ok(offset(o).z < -5 && Math.abs(offset(o).x) < 1e-9 && offset(o).y > 1);
  // Dragged to the right from behind, the camera goes to the skier's left.
  turn(o, 50, 0);
  assert.ok(offset(o).x < -1);
  // All eight sides come by in one turn, and it ends where it began.
  const sides = new Set(), start = o.yaw;
  for (let i = 0; i < 1000; i++) {
    turn(o, (2 * Math.PI) / 0.008 / 1000, 0);
    sides.add(Math.floor(o.yaw / (Math.PI / 4)));
  }
  assert.equal(sides.size, 8);
  assert.ok(Math.abs(o.yaw - start) < 1e-6);
  for (const dy of [1e4, -1e4]) {
    turn(o, 0, dy);
    assert.ok(Math.abs(o.pitch) < Math.PI / 2 - 0.05);
    for (const by of [1e-4, 1e4]) {
      zoom(o, by);
      assert.ok(o.away >= 3 && o.away <= 30);
    }
  }
  // Another view hands its place over exactly; first person has none to give.
  takeOver(o, 8.5, 0.6, 0.1);
  const at = offset(o);
  assert.ok(Math.hypot(at.x - 8.5, at.y - 0.6, at.z - 0.1) < 1e-9);
  takeOver(o, 0, 0.8, 0.32);
  assert.deepEqual({ ...o }, { ...behind() });
});
