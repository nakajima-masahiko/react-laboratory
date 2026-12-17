import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { loadCore, mutations } from "./load-core.mjs";
import { run, digest, validateFixture, InputError } from "./runner.mjs";
import { provenance } from "./provenance.mjs";
function parse(args) {
  const o = {};
  for (let i = 0; i < args.length; i++) {
    if (
      ![
        "--seed",
        "--controller",
        "--runs",
        "--out",
        "--run-id",
        "--max-ticks",
        "--matrix",
        "--fixture",
        "--mutation",
        "--minimize",
        "--trace",
      ].includes(args[i])
    )
      throw new InputError(`Unknown option ${args[i]}`);
    const key = args[i].slice(2);
    if (["trace", "minimize"].includes(key)) o[key] = true;
    else {
      if (!args[i + 1] || args[i + 1].startsWith("--"))
        throw new InputError(`Missing value for ${args[i]}`);
      o[key] = args[++i];
    }
  }
  return o;
}
const integer = (raw, fallback, lo, hi) => {
  const n = raw === undefined ? fallback : Number(raw);
  if (!Number.isSafeInteger(n) || n < lo || n > hi)
    throw new InputError(`Expected integer [${lo},${hi}], got ${raw}`);
  return n;
};
function minimize(core, fixture, kind) {
  let best = structuredClone(fixture),
    attempts = 0;
  const retains = (f) => {
    attempts++;
    return run(core, { seed: f.seed, fixture: f }).failureKind === kind;
  };
  let chunks = 2;
  while (best.events.length > 0) {
    let reduced = false;
    const size = Math.ceil(best.events.length / chunks);
    for (let i = 0; i < best.events.length; i += size) {
      const candidate = {
        ...best,
        events: best.events.filter(
          (_, index) => index < i || index >= i + size,
        ),
      };
      if (retains(candidate)) {
        best = candidate;
        chunks = Math.max(2, chunks - 1);
        reduced = true;
        break;
      }
    }
    if (!reduced) {
      if (chunks >= best.events.length) break;
      chunks = Math.min(best.events.length, chunks * 2);
    }
  }
  let lo = (best.events.at(-1)?.at ?? 0) + 1,
    hi = best.maxTicks;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (retains({ ...best, maxTicks: mid })) hi = mid;
    else lo = mid + 1;
  }
  best.maxTicks = lo;
  return {
    fixture: best,
    attempts,
    originalEvents: fixture.events.length,
    minimizedEvents: best.events.length,
    originalTicks: fixture.maxTicks,
    minimizedTicks: best.maxTicks,
    failureKind: kind,
  };
}
if (process.argv[2] === "--trial") {
  const [, , , root, option] = process.argv;
  if (
    !root ||
    root.startsWith("-") ||
    (option && option !== "--fixed") ||
    process.argv.length > 5
  )
    throw new InputError("Use --trial NEW_DIRECTORY [--fixed]");
  const { trialMatrix } = await import("./trial-runner.mjs");
  trialMatrix(root, option === "--fixed");
  process.exit(process.exitCode ?? 0);
}
try {
  const options = parse(process.argv.slice(2));
  if (options.mutation && !mutations[options.mutation])
    throw new InputError("Unknown isolated mutation");
  const core = loadCore(options.mutation);
  const seed = integer(options.seed, 42, 0, 0xffffffff),
    runs = integer(options.runs, 1, 1, 10000);
  const maxTicks = integer(options["max-ticks"], 21600, 1, 120000);
  const name = options.controller ?? "autopilot";
  if (!core.CONTROLLERS.includes(name))
    throw new InputError(`Unknown controller: ${name}`);
  const runId =
    options["run-id"] ??
    `ski-${new Date().toISOString().replace(/[:.]/g, "-")}-${process.pid}`;
  if (!/^[a-zA-Z0-9_-]+$/.test(runId)) throw new InputError("Unsafe run ID");
  const out = resolve(
    options.out ?? `validation-artifacts/white-descent/${runId}/simulate.json`,
  );
  mkdirSync(dirname(out), { recursive: true });
  const source = provenance();
  const configs = [];
  let acceptance;
  if (options.matrix) {
    if (!["fixed", "exploration", "all"].includes(options.matrix))
      throw new InputError("matrix: fixed|exploration|all");
    acceptance = JSON.parse(
      readFileSync("harness/white-descent/fixtures/acceptance.json", "utf8"),
    );
    if (options.matrix !== "exploration")
      for (const seed of acceptance.fixedSeeds)
        for (const controller of acceptance.fixedControllers)
          configs.push({
            seed,
            controller,
            inputSeed: seed,
            maxTicks: acceptance.maxTicks,
            set: "fixed",
          });
    if (options.matrix !== "fixed")
      for (let i = 0; i < acceptance.explorationRuns; i++)
        configs.push({
          seed: acceptance.explorationStart + i,
          inputSeed: (acceptance.explorationStart + i) ^ 0x5eed,
          controller: "random",
          maxTicks: acceptance.maxTicks,
          set: "exploration",
        });
  } else if (options.fixture) {
    const fixture = validateFixture(
      JSON.parse(readFileSync(options.fixture, "utf8")),
    );
    configs.push({ seed: fixture.seed, fixture });
  } else
    for (let i = 0; i < runs; i++)
      configs.push({
        seed: (seed + i) >>> 0,
        inputSeed: (seed + i) >>> 0,
        controller: name,
        maxTicks,
      });
  const began = performance.now(),
    results = [];
  for (let index = 0; index < configs.length; index++) {
    const config = configs[index],
      result = run(core, config, { trace: Boolean(options.trace) });
    result.id = `${runId}-${index.toString().padStart(4, "0")}`;
    result.set = config.set ?? "requested";
    result.expectedTimeout = Boolean(
      config.set === "fixed" &&
      acceptance.expectedTimeoutControllers.includes(config.controller),
    );
    if (result.failure || options.trace) {
      const path = join(dirname(out), `${result.id}.fixture.json`);
      writeFileSync(path, JSON.stringify(result.replay, null, 2) + "\n", {
        flag: "wx",
      });
      result.replayCommand = `npm run ski:simulate -- --fixture ${path}${options.mutation ? ` --mutation ${options.mutation}` : ""} --out <new-output.json>`;
      if (options.minimize && result.failureKind) {
        const minimized = minimize(
          core,
          config.fixture ?? result.replay,
          result.failureKind,
        );
        const minimizedPath = join(dirname(out), `${result.id}.minimal.json`);
        writeFileSync(
          minimizedPath,
          JSON.stringify(minimized.fixture, null, 2) + "\n",
          { flag: "wx" },
        );
        result.minimization = { ...minimized, path: minimizedPath };
      }
    }
    if (!options.trace && !result.failure) delete result.replay;
    results.push(result);
  }
  const simulationMs = performance.now() - began;
  const failed = results.filter(
    (r) => r.failureKind || (!r.completed && !r.expectedTimeout),
  );
  const groups = Object.fromEntries(
    ["fixed", "exploration", "requested"].map((set) => {
      const selected = results.filter((r) => r.set === set);
      return [
        set,
        {
          attempts: selected.length,
          finished: selected.filter((r) => r.completed).length,
          timeouts: selected.filter((r) => r.terminationReason === "tick-limit")
            .length,
          invariantFailures: selected.filter((r) => r.failureKind).length,
          simulationMs: selected.reduce((n, r) => n + r.elapsedMs, 0),
        },
      ];
    }),
  );
  const report = {
    schemaVersion: 1,
    runId,
    parentRunId: process.env.WD_RUN_ID ?? runId,
    provenance: source,
    engineVersion: core.ENGINE_VERSION,
    compileMs: core.compileMs,
    simulationMs,
    processMs: performance.now(),
    timingScope:
      "processMs includes Node startup, TypeScript transpilation and simulation before report serialization; file write/OS launch overhead excluded",
    virtualSeconds: results.reduce((n, r) => n + r.virtualSeconds, 0),
    finishRate: results.filter((r) => r.completed).length / results.length,
    groups,
    summary: {
      attempts: results.length,
      finished: results.filter((r) => r.completed).length,
      expectedTimeouts: results.filter(
        (r) => r.expectedTimeout && r.terminationReason === "tick-limit",
      ).length,
      unexpectedFailures: failed.length,
      semanticDigest: digest(
        results.map((r) => [
          r.seed,
          r.inputSeed,
          r.controller,
          r.terminationReason,
          r.stateDigest,
          r.inputDigest,
        ]),
      ),
    },
    processMemoryAtSummary: process.memoryUsage(),
    policyStats: Object.fromEntries(
      core.CONTROLLERS.map((policy) => {
        const attempts = results.filter((r) => r.controller === policy);
        const completed = attempts.filter((r) => r.completed);
        return [
          policy,
          {
            attempts: attempts.length,
            finished: completed.length,
            timeouts: attempts.filter(
              (r) => r.terminationReason === "tick-limit",
            ).length,
            meanFinishSeconds: completed.length
              ? completed.reduce((n, r) => n + r.virtualSeconds, 0) /
                completed.length
              : null,
            maximumSpeed: attempts.length
              ? Math.max(...attempts.map((r) => r.maximumSpeed))
              : null,
          },
        ];
      }),
    ),
    mutation: options.mutation ?? null,
    results,
  };
  writeFileSync(
    out,
    JSON.stringify(
      report,
      (_key, value) =>
        typeof value === "number" && !Number.isFinite(value)
          ? { nonFinite: String(value) }
          : value,
      2,
    ) + "\n",
    { flag: "wx" },
  );
  console.log(
    JSON.stringify({
      runId,
      out,
      ...report.summary,
      simulationMs,
      processMs: report.processMs,
      groups,
    }),
  );
  process.exitCode = failed.length ? 2 : 0;
} catch (error) {
  console.error(
    JSON.stringify({
      status:
        error instanceof InputError || error instanceof SyntaxError
          ? "invalid-input"
          : "harness-error",
      error: error.message,
    }),
  );
  process.exitCode = 1;
}
