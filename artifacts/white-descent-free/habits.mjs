// #153 phase 6: what whole Free Ride runs of one habit score, per course.
// From the repo root: node artifacts/white-descent-free/habits.mjs
const { habits, habit } = await import("../../harness/white-descent/free-habits.mjs");
const { courses } = (await import("../../harness/white-descent/load-core.mjs")).loadCore();
for (const c of courses)
  console.log(c.id.padEnd(15), Object.entries(habits).map(([k, v]) => { const r = habit(c, v); return `${k} ${r.score} (${r.time.toFixed(0)}s)`; }).join(" | "));
