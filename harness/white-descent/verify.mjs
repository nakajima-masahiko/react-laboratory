/** One entry point; each selected stage is a real command with bounded wall time. */
import { spawn } from "node:child_process";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  copyFileSync,
  existsSync,
  createWriteStream,
} from "node:fs";
import { resolve, join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { availableParallelism } from "node:os";
import { performance } from "node:perf_hooks";
import { provenance } from "./provenance.mjs";
const args = process.argv.slice(2),
  options = { level: "core" };
for (let i = 0; i < args.length; i++) {
  if (
    !["--level", "--run-id", "--out", "--only"].includes(args[i]) ||
    !args[i + 1]
  )
    throw new Error(
      "Usage: ski:verify -- --level core|full --run-id <id> --out <new-dir>",
    );
  options[args[i].slice(2)] = args[++i];
}
if (!["core", "full"].includes(options.level))
  throw new Error("level must be core or full");
const stageNames = [
  "type-core",
  "lint",
  "legacy-physics",
  "harness-tests",
  "carving-tests",
  "skier-tests",
  "weather-tests",
  "secret-valley-tests",
  "hidden-course-tests",
  "world-tour-tests",
  "saved-run-tests",
  "feedback",
  "play",
  "trial-tests",
  "trial-matrix",
  "comparison",
  "fixed-36",
  "exploration-100",
  "build-instrumented",
  "browser-feedback",
  "browser-trial",
  "browser-ui-parity",
  "build-release",
  "release-guard",
  "existing-physics",
  "existing-browser",
  "demo",
];
const selection = options.only ? options.only.split(",") : null;
if (
  selection &&
  (options.level !== "full" ||
    new Set(selection).size !== selection.length ||
    selection.some((name) => !stageNames.includes(name)))
)
  throw new Error(
    "Invalid --only selection: use full level and known unique stage names",
  );
const runId =
  options["run-id"] ??
  `verify-${new Date().toISOString().replace(/[:.]/g, "-")}-${process.pid}`;
if (!/^[a-zA-Z0-9_-]+$/.test(runId)) throw new Error("Unsafe run ID");
const root = resolve(
  options.out ?? `validation-artifacts/white-descent/${runId}`,
);
mkdirSync(dirname(root), { recursive: true });
mkdirSync(root); // Never silently reuse stale evidence.
// Independent stages share the machine; `slots` bounds how many CPUs they take at once.
const cpus = availableParallelism();
let slots = cpus;
// Browser tests at once. A slow machine can be told to take fewer.
const pages = Number(process.env.WD_WORKERS) || (cpus >= 4 ? 3 : 1);
const env = {
  ...process.env,
  WD_PRODUCTION: "",
  WD_REGRESSION: "",
  WD_BROWSER_STAGE: "ui",
  WD_BASE_URL: "",
  VITE_WHITE_DESCENT_TEST: "",
  WD_WORKERS: String(pages),
  WD_PORT: "",
  // Recording every test costs a quarter of the CPU. A failure is recorded
  // by the diagnosis run instead.
  WD_TRACE: "off",
  WD_RUN_ID: runId,
  WD_ARTIFACT_ROOT: root,
};
const report = {
  schemaVersion: 1,
  runId,
  level: options.level,
  selection,
  provenance: provenance(),
  status: "running",
  parallelism: { cpus, pages },
  startedAt: new Date().toISOString(),
  stages: [],
};
const save = () =>
  writeFileSync(
    join(root, "verify.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
let blocked = false;
const launched = [];
let running = 0;
const waiting = [];
/** Starts waiting stages in order, as long as the next one fits. */
const admit = () => {
  while (
    waiting.length &&
    (running === 0 || running + waiting[0].weight <= slots)
  ) {
    const next = waiting.shift();
    running += next.weight;
    next.resolve();
  }
};
const acquire = (weight) =>
  new Promise((resolve) => {
    waiting.push({ weight, resolve });
    admit();
  });
const release = (weight) => {
  running -= weight;
  admit();
};
/**
 * The CPUs a stage keeps busy: `node --test` runs its files side by side, one
 * fewer than there are CPUs. Counted as one, such stages crowded each other
 * out and reached the time limit on a slow machine.
 */
const weightOf = (argv) =>
  argv[0] === "--test"
    ? Math.min(argv.length - 1, Math.max(1, cpus - 1))
    : 1;
/** Waits for every stage launched so far. */
const settle = () => Promise.all(launched.splice(0));
/** Queues a stage; call settle() before anything that depends on it. */
function stage(...args) {
  const done = runStage(...args);
  launched.push(done);
  return done;
}
function spawnLogged(command, argv, { stageEnv, timeout, logPath }) {
  return new Promise((done) => {
    const log = createWriteStream(logPath, { flags: "wx" });
    let expired = false,
      killer;
    const child = spawn(command, argv, {
      env: stageEnv,
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    const kill = (signal) => {
      try {
        if (process.platform !== "win32") process.kill(-child.pid, signal);
        else child.kill(signal);
      } catch {
        /* already stopped */
      }
    };
    const timer = setTimeout(() => {
      expired = true;
      kill("SIGTERM");
      killer = setTimeout(() => kill("SIGKILL"), 2000);
    }, timeout);
    const finish = (result) => {
      clearTimeout(timer);
      clearTimeout(killer);
      if (expired) kill("SIGKILL");
      log.end(() => done({ ...result, expired }));
    };
    child.once("error", (error) => finish({ code: null, error: error.message }));
    child.once("exit", (code, signal) => finish({ code, signal }));
  });
}
/**
 * Repeats only the failed browser tests, alone and with a trace, into their
 * own folder. It explains a failure and never changes the stage's status.
 */
async function diagnose(entry, command, argv, stageEnv) {
  const lastRun = join(
    root,
    "browser",
    stageEnv.WD_BROWSER_STAGE,
    "artifacts",
    ".last-run.json",
  );
  if (!existsSync(lastRun)) return;
  const folder = join(root, "diagnosis", entry.name);
  mkdirSync(folder, { recursive: true });
  copyFileSync(lastRun, join(folder, "last-run.json"));
  const logPath = join(folder, "diagnosis.log");
  const result = await spawnLogged(
    command,
    [...argv, ...(argv.includes("--") ? [] : ["--"]), "--last-failed"],
    {
      stageEnv: {
        ...stageEnv,
        WD_ARTIFACT_ROOT: folder,
        WD_WORKERS: "1",
        WD_TRACE: "on",
        PLAYWRIGHT_LAST_RUN_OUTPUT_FILE: join(folder, "last-run.json"),
      },
      timeout: 300000,
      logPath,
    },
  );
  entry.diagnosis = {
    note: "failed tests repeated alone with a trace; not a retry",
    passedAlone: !result.expired && result.code === 0,
    log: logPath,
  };
}
async function runStage(
  name,
  command,
  argv,
  { full = false, timeout = 120000, extraEnv = {}, browser = false } = {},
) {
  const selected =
    (!full || options.level === "full") &&
    (!selection || selection.includes(name));
  const entry = {
    name,
    selected,
    status: "not-run",
    reason: selected
      ? "previous-stage-failed"
      : selection
        ? "not-selected"
        : "excluded-by-core-level",
    command: [command, ...argv],
    timeoutMs: timeout,
  };
  report.stages.push(entry);
  save();
  if (!selected || blocked) return;
  const weight = weightOf(argv);
  await acquire(weight);
  // An earlier stage may have failed while this one waited.
  if (blocked) return release(weight);
  const start = performance.now(),
    logPath = join(root, `${name}.log`),
    stageEnv = { ...env, ...extraEnv };
  entry.status = "running";
  entry.startedAt = new Date().toISOString();
  delete entry.reason;
  save();
  const result = await spawnLogged(command, argv, {
    stageEnv,
    timeout,
    logPath,
  });
  Object.assign(entry, {
    status: result.expired
      ? "timed-out"
      : result.code === 0
        ? "passed"
        : "failed",
    exitCode: result.code,
    signal: result.signal ?? null,
    error: result.error ?? null,
    durationMs: performance.now() - start,
    log: logPath,
  });
  if (entry.status !== "passed") blocked = true;
  console.log(`${name}: ${entry.status} (${Math.round(entry.durationMs)}ms)`);
  // On GitHub the console is easier to reach than the uploaded logs.
  if (entry.status !== "passed")
    console.log(readFileSync(logPath, "utf8").split("\n").slice(-60).join("\n"));
  save();
  if (browser && entry.status === "failed") {
    await diagnose(entry, command, argv, stageEnv);
    save();
  }
  release(weight);
}
// The lock is review friction and reproducibility, NOT an authorization/security boundary.
try {
  const locked = JSON.parse(
    readFileSync("harness/white-descent/contract-lock.json", "utf8"),
  );
  for (const [path, sha] of Object.entries(locked.files))
    if (createHash("sha256").update(readFileSync(path)).digest("hex") !== sha)
      throw new Error(
        `Acceptance baseline changed: ${path}; independent review and owner approval required`,
      );
  report.contract = locked;
  save();
} catch (error) {
  report.stages.push({
    name: "contract",
    selected: true,
    status: "failed",
    error: error.message,
  });
  blocked = true;
  save();
}
const node = process.execPath;
// Checks without a browser: single-threaded and independent of each other.
// The longest starts first.
stage("carving-tests", node, [
  "--test",
  "harness/white-descent/carving-tests.mjs",
  // Course data and line comparison (#153).
  "harness/white-descent/course-tests.mjs",
  "harness/white-descent/condition-tests.mjs",
]);
// Apart from those above, which with every course come near the time limit.
stage("skier-tests", node, [
  "--test",
  // The full course's jointed skier, measured (#153).
  "harness/white-descent/pose-tests.mjs",
  // The AI skiers and the ghost (#153).
  "harness/white-descent/rival-tests.mjs",
]);
stage(
  "trial-matrix",
  node,
  [
    "harness/white-descent/cli.mjs",
    "--trial",
    join(root, "short"),
    ...(options.level === "core" ? ["--fixed"] : []),
  ],
  { timeout: 300000 },
);
stage(
  "comparison",
  node,
  ["harness/white-descent/carving-compare.mjs", join(root, "trials")],
  { full: true, timeout: 240000 },
);
stage("type-core", node, [
  "node_modules/typescript/bin/tsc",
  "--ignoreConfig",
  "--noEmit",
  "--strict",
  "--target",
  "ES2022",
  "--module",
  "ESNext",
  "--moduleResolution",
  "bundler",
  "--lib",
  "ES2022,DOM",
  "--skipLibCheck",
  "src/experiments/white-descent/engine.ts",
  "src/experiments/white-descent/session.ts",
  "src/experiments/white-descent/controllers.ts",
]);
stage("lint", "npm", ["run", "lint"]);
stage("legacy-physics", "npm", ["run", "test:white-descent"]);
stage("harness-tests", "npm", ["run", "test:ski-harness"]);
stage("feedback", node, [
  "harness/white-descent/feedback.mjs",
  join(root, "feedback"),
]);
stage("play", node, [
  "harness/white-descent/play.mjs",
  join(root, "play"),
]);
stage("trial-tests", node, [
  "--test",
  "harness/white-descent/trial-tests.mjs",
]);
stage("fixed-36", "npm", [
  "run",
  "ski:simulate",
  "--",
  "--matrix",
  "fixed",
  "--run-id",
  runId,
  "--out",
  join(root, "fixed.json"),
]);
stage(
  "exploration-100",
  "npm",
  [
    "run",
    "ski:simulate",
    "--",
    "--matrix",
    "exploration",
    "--run-id",
    `${runId}-exploration`,
    "--out",
    join(root, "exploration.json"),
  ],
  { full: true },
);
stage("existing-physics", "npm", ["run", "test:kart-rush"]);
// Every line on every course, a file for each weather (#153).
stage("weather-tests", node, [
  "--test",
  "harness/white-descent/snowfall-tests.mjs",
  "harness/white-descent/dusk-tests.mjs",
  "harness/white-descent/night-tests.mjs",
]);
// More of what carving-tests once ran alone. Last, so that they
// do not slow each other down: together they came to its time limit in CI.
stage("secret-valley-tests", node, [
  "--test",
  "harness/white-descent/secret-tests.mjs",
  "harness/white-descent/trap-tests.mjs",
]);
stage("hidden-course-tests", node, [
  "--test",
  "harness/white-descent/lake-tests.mjs",
  "harness/white-descent/reindeer-tests.mjs",
  "harness/white-descent/avalanche-tests.mjs",
  "harness/white-descent/aurora-tests.mjs",
  "harness/white-descent/monkey-tests.mjs",
  "harness/white-descent/cub-tests.mjs",
  "harness/white-descent/bear-trick-tests.mjs",
  // The lord of the lake and the skating foxes.
  "harness/white-descent/life-tests.mjs",
  // The friends that run ahead on the secret courses.
  "harness/white-descent/company-tests.mjs",
]);
// The courses of the world tour, one for each country.
stage("world-tour-tests", node, [
  "--test",
  "harness/white-descent/alps-tests.mjs",
  "harness/white-descent/shrine-tests.mjs",
  "harness/white-descent/fjord-tests.mjs",
  "harness/white-descent/himal-tests.mjs",
  "harness/white-descent/ember-tests.mjs",
]);
stage("saved-run-tests", node, [
  "--test",
  // The three paces a run can be skied at.
  "harness/white-descent/pace-tests.mjs",
  // Free Ride: tricks and places to find (#153).
  "harness/white-descent/free-tests.mjs",
  // Highlights, crystals, stamps and the run of the day.
  "harness/white-descent/highlight-tests.mjs",
  // Saved runs and their playback (#154).
  "harness/white-descent/replay-tests.mjs",
  "harness/white-descent/mp4-tests.mjs",
]);
await settle();
stage("build-instrumented", "npm", ["run", "build"], {
  full: true,
  extraEnv: { VITE_WHITE_DESCENT_TEST: "1" },
});
await settle();
// Browser tests mostly wait for the real-time game, so several share the CPUs
// (see playwright.white-descent.config.ts). The two trial groups draw little
// and run side by side on their own ports.
slots = pages >= 3 ? 2 : 1;
stage("browser-feedback", "npm", ["run", "test:browser:white-descent"], {
  full: true,
  timeout: 900000,
  browser: true,
  extraEnv: { WD_BROWSER_STAGE: "feedback" },
});
stage("browser-trial", "npm", ["run", "test:browser:white-descent"], {
  full: true,
  timeout: 1000000,
  browser: true,
  extraEnv: {
    WD_BROWSER_STAGE: "trial",
    WD_WORKERS: String(Math.min(2, pages)),
    WD_PORT: "4174",
  },
});
await settle();
// #152 phase 4 added the device matrix and the leak test (about 3.5 min):
// the group ran 15-19 min before, so 20 min no longer left headroom.
stage("browser-ui-parity", "npm", ["run", "test:browser:white-descent"], {
  full: true,
  timeout: 1800000,
  browser: true,
});
await settle();
// Always restore the public build after an instrumented run, even if E2E failed.
const previousBlock = blocked;
if (
  options.level === "full" &&
  report.stages.some(
    (s) => s.name === "build-instrumented" && s.status !== "not-run",
  )
)
  blocked = false;
stage("build-release", "npm", ["run", "build"], {
  full: true,
  extraEnv: { VITE_WHITE_DESCENT_TEST: "" },
});
await settle();
blocked ||= previousBlock;
stage("release-guard", "npm", ["run", "test:browser:white-descent"], {
  full: true,
  browser: true,
  extraEnv: { WD_PRODUCTION: "1", WD_BROWSER_STAGE: "release" },
});
stage(
  "existing-browser",
  "npm",
  [
    "run",
    "test:browser:white-descent",
    "--",
    "--grep",
    "abyss race (1440x900|390x844) / light|DOM fallback|lint boundary regression",
  ],
  {
    full: true,
    timeout: 600000,
    browser: true,
    extraEnv: {
      WD_REGRESSION: "1",
      WD_BROWSER_STAGE: "regression",
      WD_WORKERS: String(Math.min(2, pages)),
      WD_PORT: "4174",
    },
  },
);
await settle();
stage("demo", node, ["harness/white-descent/demo.mjs"], {
  full: true,
  timeout: 240000,
});
await settle();
report.finishedAt = new Date().toISOString();
report.status = report.stages.some((s) =>
  ["failed", "timed-out"].includes(s.status),
)
  ? "failed"
  : selection
    ? "passed-selected"
    : options.level === "full"
      ? "passed"
      : "passed-core-only";
report.unverified = [
  ...report.stages.filter((s) => s.status === "not-run").map((s) => s.name),
  "physical iPhone/iPad/Android",
  "Safari/WebKit",
  "human fun/art evaluation",
];
save();
console.log(
  JSON.stringify({
    runId,
    status: report.status,
    report: join(root, "verify.json"),
  }),
);
process.exitCode = report.status === "failed" ? 1 : 0;
