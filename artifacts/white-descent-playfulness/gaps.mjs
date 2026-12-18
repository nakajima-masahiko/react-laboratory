import { loadCore } from "../../harness/white-descent/load-core.mjs";
import { seeds } from "../../harness/white-descent/trial-inputs.mjs";
const { Descent, ravine } = loadCore();
const results = [];
// Local isolated module. Vary only the unsupported length for this design probe.
for (const length of [6, 10, 14, 18]) {
  ravine.end = 100 + length;
  for (const tuck of [false, true])
    for (const offset of [3, 6, 9, 12, 15]) {
      const samples = seeds.map((seed) => {
        const r = new Descent(seed, {}, { variant: "sound", layout: "play" });
        r.start();
        let at;
        while (r.z < 140 && !r.drops && r.tick < 2000) {
          const jump = !at && r.z >= 100 - offset;
          if (jump) at = [r.z, r.speed];
          r.step({ tuck, brake: false, steer: 0, jump });
        }
        return {
          seed,
          at,
          clear: r.z >= 140 && !r.drops && r.landings === 1 && !r.falls,
        };
      });
      results.push({
        length,
        tuck,
        offset,
        successful: samples.filter((s) => s.clear).length,
        samples,
      });
    }
}
console.log(JSON.stringify(results));
