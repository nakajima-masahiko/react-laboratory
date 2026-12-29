// Where the snow crystals of every course lie (crystals.ts): on the very line
// that the AI skier Fox takes, so that each string can be skied from the last,
// over the jumps as well. Run again after a course has changed:
//   node harness/white-descent/bake-crystals.mjs
import { writeFileSync } from "node:fs";
import { loadCore } from "./load-core.mjs";
const { courses, RivalRun } = loadCore();
// Metres between two crystals, how many to a string, and about how far apart strings are.
const GAP = 9, MANY = 6, EVERY = 95, FIRST = 22;
const out = {};
for (const c of courses) {
  const run = new RivalRun("fox", c, 147), r = run.race, path = [];
  run.start();
  // From where the player stands on the start line.
  r.x = 0;
  r.y = r.ground(0, 0);
  while (r.phase === "skiing") {
    run.step();
    path.push({ x: r.x, z: r.z, up: Math.max(0, r.y - r.rim(r.x, r.z)) });
  }
  const at = (z) => path.find((p) => p.z >= z);
  // One leads into every gate, with its last crystal between the poles.
  // Between gates far apart lie more, over a leap if there is one near.
  const long = GAP * (MANY - 1);
  const strings = [];
  const lay = (from, gap = GAP) =>
    strings.push(Array.from({ length: MANY }, (_, i) => {
      const p = at(from + i * gap);
      return [p.x, p.z, p.up].map((v) => Math.round(v * 10) / 10);
    }));
  let end = 35;
  // The first one right after the start, where nothing else happens yet.
  if (c.gates.every((g) => g.z - long > FIRST + long + 14)) lay(FIRST), (end = FIRST + long);
  for (const g of [...c.gates.map((g) => g.z), c.length + 5]) {
    const into = g - long,
      begin = end;
    // Room for so many between the last one and this one.
    const room = into - end,
      more = Math.floor((room - 25) / EVERY);
    for (let k = 1; k <= more; k++) {
      const z = begin + (room * k) / (more + 1) - long / 2;
      const leap = path.find((p) => p.up > 0.7 && p.z > z - 15 && p.z < z + 30);
      const from = leap ? leap.z - GAP * 2 : z;
      if (from > end + 14 && from + long < into - 14) lay(from), (end = from + long);
      else if (z > end + 14 && z + long < into - 14) lay(z), (end = z + long);
    }
    // Closer together where the first gate stands right below the start.
    const start = Math.max(into, FIRST);
    if (g < c.length - 20) lay(start, (g - start) / (MANY - 1)), (end = g);
  }
  out[c.id] = strings;
}
const lines = Object.entries(out).map(([id, s]) => `  "${id}": [\n${s.map((r) => `    ${JSON.stringify(r)},`).join("\n")}\n  ],`);
writeFileSync(
  "src/experiments/white-descent/crystal-places.ts",
  `// Written by harness/white-descent/bake-crystals.mjs: x, z and the height over\n// the snow (m) of every crystal, string by string. Do not edit by hand.\nimport type { CourseId } from "./courses";\n\nexport const crystalPlaces: Record<CourseId, readonly (readonly [number, number, number])[][]> = {\n${lines.join("\n")}\n};\n`,
);
for (const [id, s] of Object.entries(out)) console.log(id, s.length, s.filter((r) => r.some((p) => p[2] > 0.6)).length);
