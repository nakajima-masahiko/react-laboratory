// #153 phase 5: the AI skiers and the ghost. Same engine, same step, only
// Input: no rival is ever placed anywhere after the start.
import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.mjs";
import { hold } from "./free-habits.mjs";
const core = loadCore();
const { courses, conditions, weatherOrder, rivals, rivalOrder, RivalRun, forecast } = core;
const { Descent, SkiSession, Field, playTape, readTape, STEP, northRidge, snowGarden } = core;

for (const base of courses)
  test(`${base.id}: rivals finish every condition cleanly, each move within the speed limit (#153)`, () => {
    for (const w of weatherOrder)
      for (const seed of [147, 23, 339056]) {
        const c = conditions(base, w);
        const score = {};
        for (const id of rivalOrder) {
          const at = `${c.id} ${w} ${seed} ${id}`;
          const run = new RivalRun(id, c, seed), r = run.race;
          run.start();
          assert.equal(r.z, 0, at);
          let x = r.x, z = r.z;
          while (r.phase === "skiing" && r.tick < 120 * 240) {
            run.step();
            const moved = Math.hypot(r.x - x, r.z - z);
            if (moved > c.cap.tuck * STEP + 1e-9) assert.fail(`${at}: jumped ${moved} m at ${z}`);
            x = r.x;
            z = r.z;
          }
          assert.equal(r.phase, "finished", at);
          assert.deepEqual([r.falls, r.strikes, r.drops, r.missed.length], [0, 0, 0, 0], at);
          score[id] = run.result.score;
        }
        assert.ok(score.falcon < score.fox && score.fox < score.swan, `${c.id} ${w} ${seed}`);
        // A target for everyone: gold pace, about silver, and a medal.
        assert.ok(score.falcon < c.medals[0][1] + 5, `${c.id} ${w} falcon ${score.falcon}`);
        assert.ok(score.swan <= c.medals.at(-1)[1], `${c.id} ${w} swan ${score.swan}`);
      }
  });

test("a rival's inputs alone, on a plain engine, ski the same run (#153)", () => {
  for (const c of courses)
    for (const id of rivalOrder) {
      const run = new RivalRun(id, c, 147), plain = new Descent(147, {}, undefined, c);
      run.start();
      plain.start();
      plain.x = rivals[id].lane;
      plain.y = plain.ground(plain.x, 0);
      while (run.race.phase === "skiing") {
        run.step();
        plain.step(run.input);
      }
      assert.deepEqual(plain.snapshot(), run.race.snapshot(), `${c.id} ${id}`);
    }
});

const steer = (r) => ({
  // Beside drops, along the way round them.
  steer: r.course.narrows
    ? hold(r)
    : Math.max(-1, Math.min(1, (Math.sin(r.z / 60) * 14 - r.x) * 0.06 - r.heading)),
  tuck: r.tick % 400 < 300,
  brake: r.tick % 900 > 860,
  jump: r.tick % 700 === 0,
});
const ski = (session, ticks = Infinity) => {
  const r = session.race;
  for (let i = 0; i < ticks && r.phase === "skiing"; i++) {
    session.setInput(steer(r));
    session.stepTicks(1);
  }
};
test("the player's run is bit-identical alone and with everyone along (#153)", () => {
  for (const c of [northRidge, snowGarden]) {
    const alone = new SkiSession(147, undefined, c), crowd = new SkiSession(147, undefined, c);
    const field = new Field(crowd.race);
    field.select(rivalOrder, null);
    for (const s of [alone, crowd]) s.dispatch("start");
    for (let i = 0; i < 60; i++) {
      ski(alone, 300);
      ski(crowd, 300);
      assert.deepEqual(crowd.snapshot(), alone.snapshot());
    }
  }
});
test("rivals keep the player's clock: start line, pause, retry, frames (#153)", () => {
  const s = new SkiSession(147), field = new Field(s.race);
  field.select(["swan", "falcon"], null);
  const where = () => field.figures().map((f) => [f.id, f.figure.x, f.figure.z]);
  assert.deepEqual(where(), [["falcon", rivals.falcon.lane, 0], ["swan", rivals.swan.lane, 0]]);
  s.dispatch("start");
  ski(s, 1000);
  for (const { race } of field.runs) assert.equal(race.tick, 1000);
  const then = where();
  s.dispatch("pause");
  s.race.advance(1, s.input);
  field.frame(1);
  assert.deepEqual(where(), then);
  // Nobody joins or leaves in mid-run.
  field.select([], null);
  assert.equal(field.runs.length, 2);
  s.dispatch("retry");
  ski(s, 1000);
  assert.deepEqual(where(), then);
  // In rendered frames instead of exact steps: the same places.
  s.dispatch("retry");
  while (s.race.tick < 1000) {
    s.setInput(steer(s.race));
    s.race.advance(STEP, s.input);
    field.frame(STEP);
  }
  assert.deepEqual(where(), then);
  s.dispatch("reset");
  field.frame(0.016);
  assert.deepEqual(where(), [["falcon", rivals.falcon.lane, 0], ["swan", rivals.swan.lane, 0]]);
});
test("the ranking shown at the finish is what the rivals then ski (#153)", () => {
  const s = new SkiSession(147, undefined, snowGarden), field = new Field(s.race);
  field.select(rivalOrder, null);
  s.dispatch("start");
  while (s.race.phase === "skiing") {
    s.setInput({ steer: 0, tuck: true, brake: false });
    s.stepTicks(1);
  }
  const ranking = field.ranking(75);
  assert.deepEqual(ranking.map((r) => r.score), ranking.map((r) => r.score).toSorted((a, b) => a - b));
  assert.equal(ranking.length, 4);
  for (let i = 0; i < 120 * 60; i++) field.frame(0.05);
  for (const run of field.runs) {
    assert.deepEqual(run.result, forecast(run.id, snowGarden, 147));
    assert.equal(ranking.find((r) => r.id === run.id).score, run.result.score);
  }
  // They coast to a stop behind the line, apart from each other.
  const parked = field.figures().map((f) => f.figure);
  for (const [i, a] of parked.entries()) {
    assert.ok(a.z > snowGarden.length + 10 && a.z < snowGarden.length + 40);
    for (const b of parked.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 3);
  }
});
test("the live place counts who is further down the course (#153)", () => {
  const s = new SkiSession(147), field = new Field(s.race);
  assert.equal(field.placing(), null);
  field.select(rivalOrder, null);
  s.dispatch("start");
  s.setInput({ steer: 0, tuck: false, brake: true });
  s.stepTicks(2400);
  const p = field.placing();
  assert.deepEqual([p.place, p.total], [4, 4]);
  assert.equal(p.other, "Swan");
  assert.ok(p.gap > 0);
});
test("the ghost retraces the recorded run within 20 cm, to the line (#153)", () => {
  for (const c of courses) {
    const s = new SkiSession(147, undefined, c), field = new Field(s.race);
    const seen = [];
    s.dispatch("start");
    while (s.race.phase === "skiing") {
      ski(s, 1);
      seen.push([s.race.tick, s.race.x, s.race.y, s.race.z, s.race.fallRemaining]);
    }
    const tape = field.recorder.tape(99, s.race.time);
    const text = JSON.stringify(tape);
    assert.ok(text.length < 45_000, `${c.id}: ${text.length} characters`);
    const read = readTape(JSON.parse(text), c.length);
    assert.equal(JSON.stringify(read), text);
    let worst = 0;
    for (const [tick, x, , z] of seen) {
      const f = playTape(read, tick, (a, b) => s.race.ground(a, b));
      worst = Math.max(worst, Math.hypot(f.x - x, f.z - z));
    }
    // A strike stops the skier within a sample; elsewhere it is centimetres.
    assert.ok(worst < (s.race.falls ? 1.2 : 0.2), `${c.id}: ${worst} m`);
    const end = playTape(read, 1e6, () => 0);
    assert.ok(Math.abs(end.z - c.length) < 0.01);
  }
});
test("a broken or foreign tape is no ghost (#153)", () => {
  const s = new SkiSession(147), field = new Field(s.race);
  s.dispatch("start");
  ski(s);
  const tape = field.recorder.tape(99, s.race.time);
  assert.ok(readTape(tape, 1800));
  for (const bad of [
    null, 3, "x", {}, { ...tape, v: 2 }, { ...tape, data: "x" },
    { ...tape, data: tape.data.slice(0, -1) },
    { ...tape, data: tape.data.slice(0, -60) },
    { ...tape, data: tape.data.with(9, null) },
    { ...tape, data: tape.data.with(9, 1e9) },
    { ...tape, time: Infinity },
  ])
    assert.equal(readTape(bad, 1800), null);
  assert.equal(readTape(tape, 2200), null);
  // The recorder starts afresh with the next run.
  s.dispatch("start");
  ski(s, 240);
  assert.equal(field.recorder.tape(1, 1).data.length, 6 * 20);
  assert.ok(new Descent(147).onStep === null);
});
test("name tags: the nearest stays put, nobody's covers another's", () => {
  const { liftTags } = core;
  const box = (x, y, far, width = 0.3) => ({ x, y, far, width, height: 0.08 });
  // Apart, or one above the other already: nothing moves.
  assert.deepEqual(liftTags([]), []);
  assert.deepEqual(liftTags([box(-0.5, 0, 20), box(0.5, 0, 30), box(0.5, 0.2, 40)]), [0, 0, 0]);
  let n = 7;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 4000; k++) {
    const tags = Array.from({ length: 2 + (k % 3) }, () =>
      box(rnd() - 0.5, rnd() * 0.2, 10 + rnd() * 100, 0.15 + rnd() * 0.3));
    const up = liftTags(tags);
    const near = tags.indexOf(tags.reduce((a, b) => (b.far < a.far ? b : a)));
    assert.equal(up[near], 0);
    assert.ok(up.every((v) => v >= 0 && v < 0.4), `${up}`);
    for (let i = 0; i < tags.length; i++)
      for (let j = 0; j < i; j++) {
        const a = tags[i], b = tags[j];
        assert.ok(
          Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
            Math.abs(a.y + up[i] - b.y - up[j]) >= 0.08,
          JSON.stringify({ tags, up }),
        );
      }
  }
});
test("the analysis tells the snow that was under the skis, in every weather", () => {
  const { ridden, underAt, conditions, alpineExpress, frozenCanyon, northRidge } = core;
  const met = new Set();
  for (const [course, weather] of [
    [northRidge, "clear"],
    [alpineExpress, "snowfall"],
    [northRidge, "night"],
    [frozenCanyon, "clear"],
  ]) {
    const layout = conditions(course, weather);
    const s = new SkiSession(147, undefined, layout), field = new Field(s.race), r = s.race;
    // What the engine itself skied on, step by step.
    const time = {};
    r.onStep = (input) => {
      field.follow(input);
      const under = r.grounded ? r.snow : "air";
      time[under] = (time[under] ?? 0) + 1 / 120;
    };
    s.dispatch("start");
    while (r.phase === "skiing") {
      s.setInput(steer(r));
      s.stepTicks(1);
    }
    const snow = ridden(layout, field.recorder.tape(1, r.time));
    const at = `${course.id} ${weather}`;
    for (const under of new Set([...Object.keys(time), ...snow.totals.map((t) => t.under)])) {
      const told = snow.totals.find((t) => t.under === under)?.time ?? 0;
      // Ten samples a second blur each change of snow a little.
      assert.ok(Math.abs(told - (time[under] ?? 0)) < 0.02 * r.time, `${at} ${under} ${told} ${time[under]}`);
      met.add(under);
    }
    assert.ok(Math.abs(snow.totals.reduce((t, v) => t + v.time, 0) - r.time) < 0.02, at);
    assert.ok(Math.abs(snow.totals.reduce((t, v) => t + v.share, 0) - 1) < 1e-9, at);
    // The stretches join up from the start to the finish.
    assert.equal(snow.spans[0].from, 0);
    assert.equal(snow.spans.at(-1).to, layout.length);
    snow.spans.slice(1).forEach((p, i) => {
      assert.equal(p.from, snow.spans[i].to);
      assert.notEqual(p.under, snow.spans[i].under);
      assert.equal(underAt(snow, (p.from + p.to) / 2), p.under);
    });
  }
  assert.deepEqual([...met].sort(), ["air", "ice", "packed", "powder"]);
});

test("the analysis of a race adds up to its clock and finds where it was slow (#154)", () => {
  const { traceOf, sections, gapAt, verdict, seconds, alpineExpress } = core;
  const skied = (course, slow) => {
    const s = new SkiSession(147, undefined, course), field = new Field(s.race), r = s.race;
    r.onStep = (input) => field.follow(input);
    s.dispatch("start");
    while (r.phase === "skiing") {
      const input = steer(r);
      s.setInput(r.z > slow && r.z < slow + 25 ? { ...input, brake: true, tuck: false } : input);
      s.stepTicks(1);
    }
    return { r, tape: field.recorder.tape(1, r.time) };
  };
  for (const course of [northRidge, alpineExpress ?? snowGarden]) {
    const slow = course.gates[1].z + 40;
    const a = skied(course, Infinity), b = skied(course, slow);
    assert.ok(b.r.time > a.r.time + 0.3, course.id);
    const best = traceOf(a.tape), run = traceOf(b.tape);
    const parts = sections(course, run, best);
    assert.equal(parts.length, course.gates.length + 1);
    // Every second lost is in one section, and only from the braking on.
    const sum = parts.reduce((t, p) => t + p.lost, 0);
    assert.ok(Math.abs(sum - (b.r.time - a.r.time)) < 1e-6);
    assert.ok(Math.abs(gapAt(run, best, course.length) - (b.r.time - a.r.time)) < 1e-6);
    assert.deepEqual(parts.slice(0, 2).map((p) => verdict(p.lost)), ["even", "even"]);
    assert.ok(parts[2].lost > 0.3 && parts[2].speed < parts[2].best, `${parts[2].lost}`);
    // The gates' own clock (the splits) agrees with the tape.
    b.r.splits.forEach((t, i) => assert.ok(Math.abs(run.at(course.gates[i].z).time - t) < 0.05, `${i}`));
    for (let z = 50; z < course.length - 20; z += 10) {
      assert.ok(run.at(z).time < run.at(z + 10).time);
      assert.ok(run.at(z).speed > 0 && run.at(z).speed < course.cap.tuck * 1.1);
    }
    assert.ok(sections(course, run, null).every((p) => p.lost === null && p.best === null));
  }
  assert.deepEqual([0.04, -0.04, 1.26, -3].map(seconds), ["±0.0", "±0.0", "+1.3", "−3.0"]);
});
