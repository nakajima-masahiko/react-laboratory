import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { spawnSync } from "node:child_process";
import { loadCore, mutations } from "./load-core.mjs";
import { run, validateFixture } from "./runner.mjs";
import { violation, expectedPhase, compareSnapshots } from "./oracle.mjs";
const core = loadCore();
const faults = JSON.parse(
  readFileSync("harness/white-descent/fixtures/faults.json", "utf8"),
);
const temp = mkdtempSync(resolve(".ski-test-"));
after(() => rmSync(temp, { recursive: true, force: true }));
const artifactRoot = process.env.WD_ARTIFACT_ROOT;
function save(name, data) {
  if (artifactRoot)
    writeFileSync(
      join(artifactRoot, name),
      JSON.stringify(
        { runId: process.env.WD_RUN_ID ?? "standalone", ...data },
        (_key, value) =>
          typeof value === "number" && !Number.isFinite(value)
            ? { nonFinite: String(value) }
            : value,
        2,
      ) + "\n",
    );
}

test("same seed and inputs repeat exactly; PRNG seeds remain independent", () => {
  const a = run(core, {
    seed: 42,
    inputSeed: 123,
    controller: "random",
    maxTicks: 21600,
  });
  const b = run(core, {
    seed: 42,
    inputSeed: 123,
    controller: "random",
    maxTicks: 21600,
  });
  assert.equal(a.stateDigest, b.stateDigest);
  assert.equal(a.inputDigest, b.inputDigest);
  assert.deepEqual(a.final, b.final);
  const c = run(core, {
    seed: 42,
    inputSeed: 124,
    controller: "random",
    maxTicks: 21600,
  });
  assert.notEqual(a.inputDigest, c.inputDigest);
  assert.deepEqual(compareSnapshots(a.final, b.final), []);
  save("determinism.json", {
    exact: true,
    reproduced: 2,
    attempts: 2,
    stateDigest: a.stateDigest,
    inputDigest: a.inputDigest,
    toleranceNode: 0,
    toleranceBrowser: 1e-9,
  });
});

test("full input fixture replays through exactly the same core path", () => {
  const a = run(core, {
    seed: 23,
    inputSeed: 321,
    controller: "alternating",
    maxTicks: 21600,
  });
  const b = run(core, { seed: 23, fixture: validateFixture(a.replay) });
  assert.equal(a.stateDigest, b.stateDigest);
  assert.equal(a.inputDigest, b.inputDigest);
  assert.equal(b.terminationReason, "finished");
});

test("exhaustive short event words agree with independent state/input model", () => {
  const alphabet = [
    "start",
    "retry",
    "reset",
    "pause",
    "resume",
    "step",
    "left",
    "touch",
    "blur",
    "resize",
    "hidden",
    "pointercancel",
  ];
  let paths = 0,
    transitions = 0;
  function check(word) {
    const s = new core.SkiSession(147);
    let phase = "ready";
    for (const action of word) {
      const before = s.snapshot();
      if (action === "step") s.stepTicks(1);
      else if (action === "left") s.key("ArrowLeft", true);
      else if (action === "touch") s.touch(1, "tuck", 1);
      else {
        s.dispatch(action);
        phase = expectedPhase(phase, action);
      }
      const state = s.snapshot();
      transitions++;
      assert.equal(state.phase, phase, word.join(","));
      assert.equal(
        violation(
          state,
          before,
          state.input,
          ["step", "left", "touch"].includes(action) ? null : action,
        ),
        null,
        word.join(","),
      );
      if (action === "step" && phase !== "skiing")
        assert.deepEqual(state, before);
    }
    paths++;
  }
  function visit(word) {
    check(word);
    if (word.length === 4) return;
    for (const a of alphabet) visit([...word, a]);
  }
  visit([]);
  assert.equal(paths, 22621);
  save("state-model.json", {
    alphabet,
    maximumWordLength: 4,
    paths,
    transitions,
    formalVerification: false,
  });
});

test("finished state suffixes cannot advance or count finish twice; reset/retry are real initialization", () => {
  let suffixes = 0;
  for (const first of [
    "pause",
    "resume",
    "blur",
    "resize",
    "hidden",
    "pointercancel",
    "step",
  ])
    for (const second of ["pause", "resume", "step"]) {
      const s = new core.SkiSession(42);
      s.dispatch("start");
      s.setInput({ steer: 0, tuck: true, brake: false });
      s.stepTicks(10000);
      assert.equal(s.race.phase, "finished");
      const before = s.race.snapshot();
      for (const a of [first, second]) {
        if (a === "step") s.stepTicks(3);
        else s.dispatch(a);
      }
      assert.deepEqual(s.race.snapshot(), before);
      assert.equal(s.race.finishCount, 1);
      suffixes++;
      s.dispatch("retry");
      assert.equal(s.race.tick, 0);
      assert.equal(s.race.finishCount, 0);
      assert.deepEqual(s.input, core.emptyInput());
      s.dispatch("reset");
      assert.equal(s.race.phase, "ready");
      assert.equal(s.race.z, 0);
    }
  save("finished-model.json", { suffixes, finishCount: 1 });
});

test("multi-touch ownership, capture release and automation interruption share real UI state", () => {
  const s = new core.SkiSession(42);
  s.dispatch("start");
  s.touch(1, "steer", -1);
  s.touch(2, "tuck", 1);
  s.touch(3, "steer", 1);
  assert.deepEqual(s.input, { steer: -1, tuck: true, brake: false });
  s.touch(1, "steer", null);
  assert.equal(s.input.steer, 0);
  assert.equal(s.input.tuck, true);
  s.auto = true;
  s.dispatch("blur");
  s.dispatch("resume");
  s.updateAuto();
  assert.equal(s.auto, false);
  assert.deepEqual(s.input, core.emptyInput());
  s.key("KeyW", true);
  s.dispatch("pointercancel");
  assert.deepEqual(s.input, core.emptyInput());
});

test("observation copies cannot mutate game; finite surface normals and bounds are checked", () => {
  const s = new core.SkiSession(23);
  s.dispatch("start");
  s.stepTicks(100);
  const copy = s.snapshot();
  copy.position.x = 999;
  copy.input.steer = 999;
  copy.ground.normal.y = 999;
  assert.ok(s.race.x < 65);
  assert.equal(s.input.steer, 0);
  assert.ok(s.snapshot().ground.normal.y <= 1);
  assert.throws(() => s.stepTicks(Infinity));
  assert.throws(() => s.stepTicks(1.5));
  for (const x of [-65, 0, 65])
    for (const z of [0, 5, 10, 100, 1800])
      assert.ok(
        Math.abs(
          Math.hypot(...Object.values(core.surfaceAt(x, z, 23).normal)) - 1,
        ) < 1e-9,
      );
});

test("negative control timeouts remain explicit failures, and invalid inputs are rejected", () => {
  const r = run(core, { seed: 42, controller: "brake", maxTicks: 120 });
  assert.equal(r.terminationReason, "tick-limit");
  assert.equal(r.completed, false);
  for (const fixture of [
    { schemaVersion: 1, seed: -1, maxTicks: 10, events: [] },
    { schemaVersion: 1, seed: 4294967296, maxTicks: 10, events: [] },
    null,
    {},
    { schemaVersion: 1, seed: 1, maxTicks: 0, events: [] },
  ])
    assert.throws(() => validateFixture(fixture));
  assert.throws(() =>
    validateFixture({
      schemaVersion: 1,
      seed: 1,
      maxTicks: 10,
      events: [
        {
          at: 0,
          action: "input",
          input: { steer: NaN, tuck: false, brake: false },
        },
      ],
    }),
  );
  const p = spawnSync(
    process.execPath,
    [
      "harness/white-descent/cli.mjs",
      "--controller",
      "brake",
      "--max-ticks",
      "2",
      "--out",
      join(temp, "timeout.json"),
    ],
    { encoding: "utf8" },
  );
  assert.equal(p.status, 2);
  assert.equal(
    JSON.parse(readFileSync(join(temp, "timeout.json"))).results[0]
      .terminationReason,
    "tick-limit",
  );
  const invalid = spawnSync(
    process.execPath,
    ["harness/white-descent/cli.mjs", "--runs", "NaN"],
    { encoding: "utf8" },
  );
  assert.equal(invalid.status, 1);
});

test("isolated intentional faults are actually detected with named invariants; baseline survives every fixture", () => {
  const report = [];
  for (const [name, { kind, fixture }] of Object.entries(faults)) {
    assert.ok(mutations[name]);
    const baseline = run(core, { seed: fixture.seed, fixture });
    assert.equal(baseline.failureKind, null, `${name} false positive`);
    const faulty = run(loadCore(name), { seed: fixture.seed, fixture });
    assert.equal(
      faulty.failureKind,
      kind,
      `${name} was not killed by its semantic oracle`,
    );
    assert.notEqual(faulty.terminationReason, "tick-limit");
    report.push({
      mutation: name,
      expected: kind,
      observed: faulty.failureKind,
      killed: true,
      tick: faulty.final.tick,
      fixture,
      failure: faulty.failure,
      stateDigest: faulty.stateDigest,
      inputDigest: faulty.inputDigest,
      replayCommand: `npm run ski:simulate -- --fixture <run-directory>/fault-${name}.fixture.json --mutation ${name} --out <new-output.json>`,
    });
    save(`fault-${name}.fixture.json`, fixture);
  }
  save("mutations.json", {
    total: report.length,
    killed: report.length,
    survivors: 0,
    compileErrorsCountAsKills: false,
    results: report,
  });
});

test("fault fixture reduction preserves named failure and replay exits nonzero", () => {
  const fixture = {
      ...faults["input-leak"].fixture,
      events: [
        { at: 0, action: "start" },
        {
          at: 0,
          action: "input",
          input: { steer: 0, tuck: false, brake: false },
        },
        { at: 0, action: "key", code: "ArrowLeft", down: true },
        { at: 1, action: "key", code: "ArrowRight", down: true },
        { at: 1, action: "key", code: "ArrowRight", down: false },
        { at: 2, action: "pause" },
      ],
    },
    path = join(temp, "input.json"),
    out = join(temp, "minimization.json");
  writeFileSync(path, JSON.stringify(fixture));
  const p = spawnSync(
    process.execPath,
    [
      "harness/white-descent/cli.mjs",
      "--fixture",
      path,
      "--mutation",
      "input-leak",
      "--minimize",
      "--out",
      out,
    ],
    { encoding: "utf8" },
  );
  assert.equal(p.status, 2, p.stderr);
  const result = JSON.parse(readFileSync(out)).results[0];
  assert.equal(result.failureKind, "input-release");
  assert.ok(result.minimization.attempts > 1);
  assert.equal(result.minimization.originalTicks, fixture.maxTicks);
  assert.equal(result.minimization.originalEvents, 6);
  assert.equal(result.minimization.minimizedEvents, 3);
  assert.equal(result.minimization.minimizedTicks, 3);
  const minimized = JSON.parse(readFileSync(result.minimization.path));
  assert.equal(
    run(loadCore("input-leak"), { seed: minimized.seed, fixture: minimized })
      .failureKind,
    "input-release",
  );
  assert.equal(
    run(core, { seed: minimized.seed, fixture: minimized }).failureKind,
    null,
  );
  save("input-leak.minimal.fixture.json", minimized);
  save("minimization.json", {
    ...result.minimization,
    reproduction: {
      mutation: "input-leak",
      fixture: minimized,
      command:
        "npm run ski:simulate -- --fixture <saved-minimal.json> --mutation input-leak --out <new-output.json>",
    },
    reproduced: 1,
    reproductionAttempts: 1,
  });
});

test("observed ground normal agrees with independent mesh-triangle cross product and velocity is measured displacement", () => {
  for (const seed of [1, 23, 147])
    for (const [x, z] of [
      [2, 3],
      [8, 7],
      [12, 15],
      [18, 17],
    ]) {
      const ix = Math.floor(x / 10) * 10,
        iz = Math.floor(z / 10) * 10;
      const point = (dx, dz) => ({
        x: ix + dx,
        y: core.vertexHeight(ix + dx, iz + dz, seed),
        z: iz + dz,
      });
      const [a, b, c] =
        x - ix + z - iz <= 10
          ? [point(0, 0), point(0, 10), point(10, 0)]
          : [point(10, 10), point(10, 0), point(0, 10)];
      const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z },
        v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
      const normal = {
        x: u.y * v.z - u.z * v.y,
        y: u.z * v.x - u.x * v.z,
        z: u.x * v.y - u.y * v.x,
      };
      const norm = Math.hypot(normal.x, normal.y, normal.z),
        actual = core.surfaceAt(x, z, seed);
      for (const k of ["x", "y", "z"])
        assert.ok(Math.abs(actual.normal[k] - normal[k] / norm) < 1e-9);
    }
  const s = new core.SkiSession(42);
  s.dispatch("start");
  s.setInput({ steer: 0.5, tuck: true, brake: false });
  s.stepTicks(120);
  const before = s.snapshot();
  s.stepTicks(1);
  const after = s.snapshot();
  for (const k of ["x", "y", "z"])
    assert.ok(
      Math.abs(
        after.velocity[k] - (after.position[k] - before.position[k]) * 120,
      ) < 1e-9,
    );
});

test("invalid selective Verify requests fail before any expensive stage", () => {
  for (const args of [
    ["--level", "core", "--only", "demo"],
    ["--level", "full", "--only", "not-a-stage"],
  ]) {
    const p = spawnSync(
      process.execPath,
      ["harness/white-descent/verify.mjs", ...args],
      { encoding: "utf8", timeout: 10000 },
    );
    assert.equal(p.status, 1);
    assert.match(p.stderr, /only|selection/i);
  }
});
