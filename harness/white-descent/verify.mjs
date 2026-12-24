/** One entry point; each selected stage is a real command with bounded wall time. */
import { spawn } from "node:child_process";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  createWriteStream,
} from "node:fs";
import { resolve, join, dirname } from "node:path";
import { createHash } from "node:crypto";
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
const env = {
  ...process.env,
  WD_PRODUCTION: "",
  WD_REGRESSION: "",
  WD_BROWSER_STAGE: "ui",
  WD_BASE_URL: "",
  VITE_WHITE_DESCENT_TEST: "",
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
  startedAt: new Date().toISOString(),
  stages: [],
};
const save = () =>
  writeFileSync(
    join(root, "verify.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
let blocked = false;
async function stage(
  name,
  command,
  argv,
  { full = false, timeout = 120000, extraEnv = {} } = {},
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
  const start = performance.now(),
    logPath = join(root, `${name}.log`),
    log = createWriteStream(logPath, { flags: "wx" });
  entry.status = "running";
  delete entry.reason;
  save();
  let expired = false;
  const child = spawn(command, argv, {
    env: { ...env, ...extraEnv },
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
  let killer;
  const timer = setTimeout(() => {
    expired = true;
    kill("SIGTERM");
    killer = setTimeout(() => kill("SIGKILL"), 2000);
  }, timeout);
  const result = await new Promise((resolve) => {
    child.once("error", (error) =>
      resolve({ code: null, error: error.message }),
    );
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
  clearTimeout(timer);
  clearTimeout(killer);
  if (expired) kill("SIGKILL");
  await new Promise((resolve) => log.end(resolve));
  Object.assign(entry, {
    status: expired ? "timed-out" : result.code === 0 ? "passed" : "failed",
    exitCode: result.code,
    signal: result.signal ?? null,
    error: result.error ?? null,
    durationMs: performance.now() - start,
    log: logPath,
  });
  if (entry.status !== "passed") blocked = true;
  console.log(`${name}: ${entry.status} (${Math.round(entry.durationMs)}ms)`);
  save();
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
await stage("type-core", node, [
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
await stage("lint", "npm", ["run", "lint"]);
await stage("legacy-physics", "npm", ["run", "test:white-descent"]);
await stage("harness-tests", "npm", ["run", "test:ski-harness"]);
await stage("carving-tests", node, [
  "--test",
  "harness/white-descent/carving-tests.mjs",
  // Course data and line comparison (#153).
  "harness/white-descent/course-tests.mjs",
  "harness/white-descent/secret-tests.mjs",
  "harness/white-descent/trap-tests.mjs",
  // The full course's jointed skier, measured (#153).
  "harness/white-descent/pose-tests.mjs",
  // The AI skiers and the ghost (#153).
  "harness/white-descent/rival-tests.mjs",
  // Free Ride: tricks and places to find (#153).
  "harness/white-descent/free-tests.mjs",
  // Saved runs and their playback (#154).
  "harness/white-descent/replay-tests.mjs",
]);
await stage("feedback", node, [
  "harness/white-descent/feedback.mjs",
  join(root, "feedback"),
]);
await stage("play", node, [
  "harness/white-descent/play.mjs",
  join(root, "play"),
]);
await stage("trial-tests", node, [
  "--test",
  "harness/white-descent/trial-tests.mjs",
]);
await stage(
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
await stage(
  "comparison",
  node,
  ["harness/white-descent/carving-compare.mjs", join(root, "trials")],
  { full: true, timeout: 240000 },
);
await stage("fixed-36", "npm", [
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
await stage(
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
await stage("build-instrumented", "npm", ["run", "build"], {
  full: true,
  extraEnv: { VITE_WHITE_DESCENT_TEST: "1" },
});
await stage("browser-feedback", "npm", ["run", "test:browser:white-descent"], {
  full: true,
  timeout: 900000,
  extraEnv: { WD_BROWSER_STAGE: "feedback" },
});
await stage("browser-trial", "npm", ["run", "test:browser:white-descent"], {
  full: true,
  timeout: 1000000,
  extraEnv: { WD_BROWSER_STAGE: "trial" },
});
// #152 phase 4 added the device matrix and the leak test (about 3.5 min):
// the group ran 15-19 min before, so 20 min no longer left headroom.
await stage("browser-ui-parity", "npm", ["run", "test:browser:white-descent"], {
  full: true,
  timeout: 1800000,
});
// Always restore the public build after an instrumented run, even if E2E failed.
const previousBlock = blocked;
if (
  options.level === "full" &&
  report.stages.some(
    (s) => s.name === "build-instrumented" && s.status !== "not-run",
  )
)
  blocked = false;
await stage("build-release", "npm", ["run", "build"], {
  full: true,
  extraEnv: { VITE_WHITE_DESCENT_TEST: "" },
});
blocked ||= previousBlock;
await stage("release-guard", "npm", ["run", "test:browser:white-descent"], {
  full: true,
  extraEnv: { WD_PRODUCTION: "1", WD_BROWSER_STAGE: "release" },
});
await stage("existing-physics", "npm", ["run", "test:kart-rush"]);
await stage(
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
    extraEnv: { WD_REGRESSION: "1", WD_BROWSER_STAGE: "regression" },
  },
);
await stage("demo", node, ["harness/white-descent/demo.mjs"], {
  full: true,
  timeout: 240000,
});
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
