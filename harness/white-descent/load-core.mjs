import ts from "typescript";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { performance } from "node:perf_hooks";
const files = [
  "cross",
  "music",
  "festival-music",
  "drive-music",
  "order",
  "trial",
  "carving",
  "grid",
  "bells",
  "bell-tone",
  "birch-ways",
  "valley-lanes",
  "secret-valley-1300",
  "secret-valley",
  // Bears and pits, and the course that has them.
  "traps",
  "bear-hollow",
  "mirror-lake",
  "reindeer-pass",
  "festival",
  "comers",
  "company",
  "monkeys",
  "cubs",
  "bear-tricks",
  "dash",
  "lake-life",
  "avalanche-run",
  "aurora-pipe",
  "alpen-bahn",
  "snow-shrine",
  "fjord-run",
  "prayer-ridge",
  "ember-run",
  "bear-pose",
  "board-pose",
  "leopard-pose",
  "rabbit-pose",
  "bear-walk",
  "bear-nap",
  "brood",
  "reindeer-pose",
  // Course data (#153): NORTH RIDGE and the added courses.
  "courses",
  "weather",
  "pace",
  "engine",
  "rivals",
  "ghost",
  "replay",
  "mp4",
  "orbit",
  "field",
  "tricks",
  // Highlights, crystals and goals.
  "crystal-places",
  "crystals",
  "highlights",
  "goals",
  "daily",
  "cups",
  "free-ride",
  // What the maps of a run draw.
  "ride-map",
  "overview-pins",
  // The analysis of a finished race.
  "analysis",
  // Name tags kept apart.
  "tags",
  "session",
  "controllers",
  // Graphics quality levels and the auto-quality controller (#152).
  "quality",
  // The full course's jointed skier pose (#153), measured by pose-tests.
  "skier-pose",
  "skier-rhythm",
];
export const mutations = {
  "paused-clock": {
    file: "engine",
    from: 'if (this.phase !== "skiing") return;',
    to: 'if (this.phase !== "skiing") { this.time += STEP; return; }',
  },
  "input-leak": {
    file: "session",
    from: "Object.assign(this.input, emptyInput());",
    to: "/* isolated mutant: retain input */",
  },
  "nan-position": {
    file: "engine",
    from: "this.time += STEP;",
    to: "this.x = NaN; this.time += STEP;",
  },
  "double-finish": {
    file: "engine",
    from: "this.finishCount += 1;",
    to: "this.finishCount += 2;",
  },
  "auto-retention": {
    file: "session",
    from: "this.auto = false;",
    to: "/* isolated mutant: retain automation */",
  },
};
export function loadCore(mutation, { flat = false } = {}) {
  const started = performance.now(),
    dir = mkdtempSync(resolve(".ski-build-"));
  try {
    writeFileSync(join(dir, "package.json"), '{"type":"commonjs"}');
    for (const file of files) {
      let source = readFileSync(
        `src/experiments/white-descent/${file}.ts`,
        "utf8",
      );
      if (flat && file === "engine") {
        // A level test piste, including the real mesh sampler and normal.
        const pattern =
          /export function vertexHeight[\s\S]*?(?=export function height\()/;
        if (!pattern.test(source))
          throw Error("Level piste fixture not installed");
        source = source.replace(
          pattern,
          "export function vertexHeight(){return 2400;}\n",
        );
      }
      const m = mutation && mutations[mutation];
      if (mutation && !m)
        throw new Error(`Unknown isolated mutation: ${mutation}`);
      if (m?.file === file) {
        if (source.split(m.from).length !== 2)
          throw new Error(
            `Mutation anchor must match exactly once: ${mutation}`,
          );
        source = source.replace(m.from, m.to);
      }
      const compiled = ts.transpileModule(source, {
        fileName: `${file}.ts`,
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
        },
      });
      writeFileSync(join(dir, `${file}.js`), compiled.outputText);
    }
    const require = createRequire(import.meta.url);
    return {
      ...require(join(dir, "engine.js")),
      ...require(join(dir, "trial.js")),
      ...require(join(dir, "order.js")),
      ...require(join(dir, "cross.js")),
      ...require(join(dir, "music.js")),
      ...require(join(dir, "festival-music.js")),
      ...require(join(dir, "drive-music.js")),
      ...require(join(dir, "carving.js")),
      ...require(join(dir, "session.js")),
      ...require(join(dir, "controllers.js")),
      ...require(join(dir, "quality.js")),
      ...require(join(dir, "courses.js")),
      ...require(join(dir, "alpen-bahn.js")),
      ...require(join(dir, "snow-shrine.js")),
      ...require(join(dir, "fjord-run.js")),
      ...require(join(dir, "prayer-ridge.js")),
      ...require(join(dir, "ember-run.js")),
      ...require(join(dir, "grid.js")),
      ...require(join(dir, "traps.js")),
      ...require(join(dir, "comers.js")),
      ...require(join(dir, "company.js")),
      ...require(join(dir, "festival.js")),
      ...require(join(dir, "board-pose.js")),
      ...require(join(dir, "leopard-pose.js")),
      ...require(join(dir, "rabbit-pose.js")),
      ...require(join(dir, "monkeys.js")),
      ...require(join(dir, "bells.js")),
      ...require(join(dir, "bell-tone.js")),
      valley1300: require(join(dir, "secret-valley-1300.js")).valley1300,
      ...require(join(dir, "cubs.js")),
      ...require(join(dir, "bear-tricks.js")),
      ...require(join(dir, "dash.js")),
      ...require(join(dir, "lake-life.js")),
      ...require(join(dir, "bear-pose.js")),
      ...require(join(dir, "bear-walk.js")),
      ...require(join(dir, "bear-nap.js")),
      ...require(join(dir, "brood.js")),
      ...require(join(dir, "reindeer-pose.js")),
      ...require(join(dir, "weather.js")),
      ...require(join(dir, "pace.js")),
      ...require(join(dir, "rivals.js")),
      ...require(join(dir, "ghost.js")),
      ...require(join(dir, "replay.js")),
      ...require(join(dir, "mp4.js")),
      orbit: require(join(dir, "orbit.js")),
      ...require(join(dir, "field.js")),
      ...require(join(dir, "tricks.js")),
      ...require(join(dir, "crystals.js")),
      ...require(join(dir, "highlights.js")),
      ...require(join(dir, "goals.js")),
      ...require(join(dir, "daily.js")),
      ...require(join(dir, "cups.js")),
      ...require(join(dir, "free-ride.js")),
      ...require(join(dir, "ride-map.js")),
      ...require(join(dir, "overview-pins.js")),
      ...require(join(dir, "tags.js")),
      ...require(join(dir, "analysis.js")),
      ...require(join(dir, "skier-pose.js")),
      ...require(join(dir, "skier-rhythm.js")),
      compileMs: performance.now() - started,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
