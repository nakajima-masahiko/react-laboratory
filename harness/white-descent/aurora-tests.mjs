// AURORA PIPE: a half-pipe full of animals that ride from wall to wall
// (festival.ts), and the skier who bursts through the middle.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, auroraCourse: c, auroraPipe: pipe, medal } = core;
const { boarderAt, bumpsInto, BOARDER, pipeChampion, pipeRabbits, pipeParades, pipeRound, pipeShare, PIPE_REACH, PIPE_FENCE } = core;
const { Recorder, MoveRecorder, Replay } = core;
const seeds = [147, 1, 23, 100041, 339056];
const clamp = (v) => Math.max(-1, Math.min(1, v));
const descent = (seed = 147, options = {}) => new Descent(seed, options, undefined, c);
const put = (r, x, z, speed) => {
  r.start();
  Object.assign(r, { x, z, speed, y: r.ground(x, z) });
};
const only = (r, o) => c.comers.forEach((k) => k !== o && r.touched.set(k, -9));

test("only AURORA PIPE has a half-pipe, and it is always night there", () => {
  for (const o of courses) {
    assert.equal(Boolean(o.pipe), o === c, o.id);
    assert.equal(o.hour, o === c ? "night" : undefined, o.id);
    if (o !== c) assert.ok(!(o.comers ?? []).some((k) => k.kind === "boarder"));
  }
  assert.ok(c.secret);
});

test("every line finishes; nobody falls, whatever they do, nor from the last big jump", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds)
      for (const name of Object.keys(lines)) {
        const r = ride(c, seed, name, { assistance });
        assert.ok(r.finished, `${assistance} ${seed} ${name}`);
        if (["random", "crash", "boundary"].includes(name)) continue;
        // In the air once: over the last big jump, which the way round avoids.
        const round = ["safe", "no-brake"].includes(name);
        assert.deepEqual([r.falls, r.strikes, r.crests], [0, 0, round ? 0 : 1], `${assistance} ${seed} ${name}`);
        if (!round) assert.ok(r.air > 3, `${name} ${r.air}`);
      }
});

test("the walls carry the skier up and turn the skis back: over a metre up, never out, never in the air", () => {
  for (const seed of seeds)
    for (const assistance of ["beginner", "expert"])
      for (const tuck of [true, false]) {
        const r = descent(seed, { assistance });
        r.start();
        let high = 0;
        while (r.phase === "skiing") {
          const side = Math.floor(r.z / 70) % 2 ? 1 : -1;
          r.step({ steer: pipeShare(pipe, r.z) > 0.5 ? side : clamp(-r.x * 0.1), tuck, brake: false });
          if (pipeShare(pipe, r.z) < 0.5) continue;
          assert.ok(Math.abs(r.x) <= PIPE_REACH && r.grounded, `${seed} ${r.z}`);
          high = Math.max(high, r.y - r.ground(0, r.z));
        }
        assert.ok(high > 1.2, `${high}`);
        assert.equal(r.falls, 0);
      }
});

test("the way round is free of everything, stays outside, and is slower", () => {
  const safe = ride(c, 147, "safe"), fast = ride(c, 147, "fast");
  assert.ok(safe.time > fast.time + 5, `${safe.time} ${fast.time}`);
  for (const b of c.comers)
    for (let z = 90; z < c.length; z += 0.5)
      for (let d = -8; d <= 12; d += 4) assert.equal(bumpsInto(b, z, pipeRound + d, z, 0), false);
  assert.ok(Math.abs(pipeRound) > PIPE_FENCE + 10);
});

test("the animals never stand still nor jump about, and set off long before the skier is there", () => {
  for (const b of c.comers) {
    assert.ok(b.z - b.at > 2.5 * c.cap.tuck);
    let last = boarderAt(b, b.at);
    for (let p = b.at; p < b.z + 60; p += 0.25) {
      const now = boarderAt(b, p), step = Math.hypot(now.x - last.x, now.z - last.z);
      assert.ok(step < 0.5, `${b.who} ${b.z} ${p} ${step}`);
      assert.ok(Math.abs(now.x) <= 17, `${now.x}`);
      last = now;
    }
  }
  const r = descent();
  const b = pipeRabbits[4], z = b.z - 40;
  put(r, 0, z, 0);
  r.approach(z, 0);
  const before = r.come(b);
  for (let i = 0; i < 120; i++) r.approach(z, 1 / 120);
  assert.ok(r.come(b) > before + 10);
});

test("the penguins: not too many, each lot at another play", () => {
  const all = pipeParades.flat();
  assert.ok(all.length <= 20, `${all.length}`);
  assert.deepEqual([...new Set(all.map((b) => b.play))].sort(), ["leap", "ring", "spin", "surf", "train"]);
  // One on another's belly stays there, and the two are run into as one.
  for (const top of all.filter((b) => b.on))
    for (let p = top.at; p < top.z + 40; p += 2) {
      const a = boarderAt(top, p), b = boarderAt(top.on, p);
      assert.deepEqual([a.x, a.z, bumpsInto(top, p, a.x, a.z, 0), bumpsInto(top.on, p, a.x, a.z, 0)], [b.x, b.z, false, true]);
    }
});

test("into an animal: slower, once, never down; a jump clears a penguin", () => {
  for (const b of [pipeRabbits[2], pipeRabbits[8], pipeParades[0][0]]) {
    const r = descent();
    put(r, 0, b.z - 30, 20);
    only(r, b);
    r.approach(r.z, 0);
    while (!r.touched.has(b) && r.z < b.z + 8) {
      const at = boarderAt(b, r.come(b));
      Object.assign(r, { x: at.x, speed: 20 });
      r.step({ steer: 0, tuck: false, brake: false });
    }
    assert.deepEqual([r.touched.has(b), r.tumbles, r.falls], [true, 1, 0], b.who);
    assert.ok(r.speed < 14 && r.snapshot().traps.boarder);
  }
  const b = pipeParades[0][0], at = boarderAt(b, b.z);
  assert.equal(bumpsInto(b, b.z, at.x, at.z, 0), true);
  assert.equal(bumpsInto(b, b.z, at.x, at.z, BOARDER.penguin.tall + 0.05), false);
});

test("the champion flies from wall to wall, high over the skier's head", () => {
  let over = 0;
  for (let p = pipeChampion.at; p < pipeChampion.z; p += 0.5) {
    const at = boarderAt(pipeChampion, p);
    if (!at.over) continue;
    over++;
    assert.ok(at.z > p - 1);
    assert.equal(bumpsInto(pipeChampion, p, at.x, at.z, 0), false);
    // Room for a skier, even one that jumps, over the floor.
    if (Math.abs(at.x) < 7) assert.ok(pipe.tall(at.z) + at.up > 6, `${p}`);
  }
  assert.ok(over > 150, `${over}`);
});

test("through the gaps: some line meets nobody, and straight down the middle meets a few", () => {
  const r = descent(), way = lines.fast(c);
  r.start();
  while (r.phase === "skiing") r.step(way(r));
  assert.equal(r.tumbles, 0);
  assert.equal(medal(r.time, c.medals), "gold", `${r.time}`);
  const middle = descent();
  middle.start();
  while (middle.phase === "skiing") middle.step({ steer: 0, tuck: true, brake: false });
  assert.ok(middle.tumbles >= 2 && middle.time > r.time + 1);
  assert.ok(r.cheers > 5);
});

test("a replay shows the animals where they were, and the same ones bumped", () => {
  const r = descent(), tape = new Recorder(), moves = new MoveRecorder();
  r.onStep = (input) => (tape.sample(r, input), moves.sample(r, null));
  r.start();
  const seen = [];
  while (r.phase === "skiing") {
    r.step({ steer: 0, tuck: true, brake: false });
    if (r.tick % 240 === 0) seen.push([r.time, c.comers.map((o) => r.come(o))]);
  }
  const run = { score: r.time, time: r.time, missed: 0, topSpeed: r.topSpeed, falls: 0, splits: [] };
  const saved = { v: 1, at: 1, engine: core.ENGINE_VERSION, course: c.id, weather: "clear", seed: 147, mode: "race", run, tricks: 0, tape: tape.tape(run.score, run.time), moves: moves.moves };
  const shown = descent(), replay = new Replay(saved, shown, { steer: 0, tuck: false, brake: false });
  for (const [time, fronts] of seen) {
    replay.seek(time);
    c.comers.forEach((o, i) => {
      const at = shown.come(o);
      if (fronts[i] !== null && at !== null) assert.ok(Math.abs(at - fronts[i]) < 1, `${time} ${at} ${fronts[i]}`);
    });
  }
  assert.equal(c.comers.filter((o) => shown.touched.has(o)).length, r.tumbles);
});

test("the festival's music: four layers of one length that join in on the way and never clip", () => {
  const layers = core.lanternHop();
  assert.equal(new Set(layers.map((l) => l.length)).size, 1);
  assert.equal(layers.length, core.layerFrom.length);
  let peak = 0;
  for (let i = 0; i < layers[0].length; i++) peak = Math.max(peak, Math.abs(layers.reduce((sum, l) => sum + l[i], 0)));
  assert.ok(peak < 1 && peak > 0.3, `${peak}`);
  for (const l of layers) assert.ok(l.some((v) => Math.abs(v) > 0.05));
  const heard = (z) => layers.reduce((n, _, i) => n + core.layerAt(i, z), 0);
  assert.equal(heard(0), 1);
  for (let z = 0; z < c.length; z += 10) assert.ok(heard(z + 10) >= heard(z));
  assert.equal(heard(900), 4);
});

test("past the finish the snow is level enough for everyone to meet, for the same finish line", () => {
  for (const seed of seeds) {
    const r = descent(seed);
    assert.ok(Math.abs(r.ground(0, c.length + 18) - r.ground(0, c.length + 34)) < 1.6);
    assert.ok(r.ground(0, c.length - 10) - r.ground(0, c.length) > 2);
  }
});
