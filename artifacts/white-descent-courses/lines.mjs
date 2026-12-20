// #153: line comparison table for a course (the same lines the tests run).
// Run from the repo root:
//   node artifacts/white-descent-courses/lines.mjs [course-id] [seeds-json]
import { core, lines, ride } from "../../harness/white-descent/course-lines.mjs";
const course = core.courseById(process.argv[2] ?? "alpine-express");
const seeds = JSON.parse(process.argv[3] ?? "[147,1,23,100041,339056]");
const rows = [];
for (const seed of seeds)
  for (const name of Object.keys(lines)) rows.push(ride(course, seed, name));
console.table(rows);
