// #153: every line on 40 seeds per course and assist level; writes
// lines.json beside this script. Run from the repo root:
//   node artifacts/white-descent-courses/summary.mjs
import { writeFileSync } from "node:fs";
import { core, lines, ride } from "../../harness/white-descent/course-lines.mjs";
const out = {};
for (const course of core.courses)
  for (const assistance of ["beginner", "expert"])
    for (const name of Object.keys(lines)) {
      const runs = Array.from({ length: 40 }, (_, i) =>
        ride(course, i * 7919 + 3, name, { assistance }),
      );
      const mean = (k) => +(runs.reduce((a, r) => a + r[k], 0) / runs.length).toFixed(2);
      (out[course.id] ??= {})[`${assistance} ${name}`] = {
        finished: runs.filter((r) => r.finished).length,
        time: mean("time"),
        score: mean("score"),
        missed: mean("missed"),
        falls: runs.reduce((a, r) => a + r.falls, 0),
        strikes: runs.reduce((a, r) => a + r.strikes, 0),
        top: Math.max(...runs.map((r) => r.top)),
        impact: Math.max(...runs.map((r) => r.impact)),
      };
    }
writeFileSync(new URL("./lines.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
for (const [id, rows] of Object.entries(out)) {
  console.log(id);
  console.table(rows);
}
