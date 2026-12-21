// #153 phase 4: the same lines on every course in every condition, same
// physics, seeds and tick budget. From the repo root:
//   node artifacts/white-descent-weather/lines.mjs > artifacts/white-descent-weather/lines.json
import { core, lines, ride } from "../../harness/white-descent/course-lines.mjs";
const seeds = [147, 1, 23, 100041, 339056];
const out = {};
for (const course of core.courses)
  for (const w of core.weatherOrder) {
    const c = core.conditions(course, w), row = (out[`${course.id} ${w}`] = {});
    for (const name of Object.keys(lines)) {
      const rides = seeds.map((s) => ride(c, s, name));
      const mean = (k) => +(rides.reduce((a, r) => a + r[k], 0) / rides.length).toFixed(2);
      row[name] = { finished: rides.filter((r) => r.finished).length, time: mean("time"), score: mean("score"), falls: mean("falls"), strikes: mean("strikes"), top: mean("top") };
    }
    row.medals = c.medals.map((m) => m[1]);
  }
console.log(JSON.stringify(out).replace(/\{"finished"/g, '\n  {"finished"').replace(/"([a-z-]+ [a-z]+)":/g, '\n"$1":'));
