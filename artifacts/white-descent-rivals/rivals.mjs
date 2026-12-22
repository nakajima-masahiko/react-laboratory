// #153 phase 5: every rival on every course in every condition, five seeds.
// From the repo root:
//   node artifacts/white-descent-rivals/rivals.mjs [--json]
import { loadCore } from "../../harness/white-descent/load-core.mjs";
const core = loadCore();
const seeds = process.argv.includes("--quick") ? [147, 1] : [147, 1, 23, 100041, 339056];
const rows = [];
for (const base of core.courses)
  for (const w of process.argv.includes("--quick") ? ["clear"] : core.weatherOrder)
    for (const id of core.rivalOrder) {
      const c = core.conditions(base, w);
      const runs = seeds.map((seed) => {
        const r = new core.RivalRun(id, c, seed);
        const fails = [];
        let last = -1;
        r.start();
        while (r.race.phase === "skiing" && r.race.tick < 28800) {
          r.step();
          if (r.race.falls + r.race.drops > last && last >= 0) fails.push(Math.round(r.race.z));
          last = r.race.falls + r.race.drops;
        }
        return { seed, finished: r.race.phase === "finished", ...r.result, fails, missedGates: r.race.missed, air: r.race.jumps + r.race.crests, top: Math.round(r.race.topSpeed * 3.6), bounds: r.race.boundaryContacts };
      });
      rows.push({ course: base.id, weather: w, id, gold: c.medals[0][1], silver: c.medals[1][1], bronze: c.medals[2][1], runs });
    }
if (process.argv.includes("--json")) console.log(JSON.stringify(rows).replace(/\{"course"/g, '\n{"course"'));
else
  for (const r of rows)
    console.log(r.course.padEnd(15), r.weather.padEnd(9), r.id.padEnd(7), r.runs.map((x) => (x.finished ? x.score.toFixed(1) : "DNF") + (x.missedGates.length ? "m" + x.missedGates : "") + (x.fails.length ? "f" + x.fails : "")).join(" | "), ` [${r.gold} ${r.silver} ${r.bronze}] top ${r.runs[0].top} air ${r.runs[0].air}`);
