import { loadCore } from "../../harness/white-descent/load-core.mjs";
const { Descent, height } = loadCore();
const rows = [];
for (const seed of [1, 23, 42, 147, 2026, 65537])
  for (const h of [0.5, 0.8, 1.1, 1.55, 3.2])
    for (const distance of [0, 4, 8, 12, 16, 20]) {
      const r = new Descent(
        seed,
        { assistance: "expert" },
        { variant: "B0", layout: "open" },
      );
      r.obstacles.splice(0, r.obstacles.length, {
        id: 1,
        x: 0,
        z: 75,
        base: height(0, 75, seed),
        radius: 0.7,
        height: h,
        type: "rock",
      });
      r.start();
      let max = 0,
        at = null;
      while (r.phase === "skiing" && r.z < 90 && r.tick < 5400) {
        const jump = distance > 0 && r.z >= 75 - distance && at === null;
        if (jump) at = { tick: r.tick, z: r.z, speed: r.speed };
        r.step({ steer: 0, tuck: true, brake: false, jump });
        max = Math.max(max, r.y - height(r.x, r.z, seed));
      }
      rows.push({
        seed,
        h,
        distance,
        at,
        maxClearance: max,
        strikes: r.strikes,
        falls: r.falls,
        landings: r.landings,
        z: r.z,
        tick: r.tick,
      });
    }
console.log(
  JSON.stringify(
    {
      description:
        "Actual engine; single isolated rock at z=75; one-tick jump; continuous tuck",
      rows,
    },
    null,
    2,
  ),
);
