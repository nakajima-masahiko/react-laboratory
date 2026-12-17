// Run on the unchanged merge tree. Retain a fingerprint before altering Descent.
import { loadCore } from "./load-core.mjs";
import { seeds, original, actions, budget } from "./trial-inputs.mjs";
import { digest } from "./runner.mjs";
import { writeFileSync } from "node:fs";
const { Descent, randomSequence } = loadCore();
const rows = [];
for (const seed of seeds)
  for (const policy of original) {
    const events = actions(policy, seed, randomSequence);
    const race = new Descent(seed);
    race.start();
    race.speed = 18;
    let index = 0;
    const trace = [];
    for (let t = 0; t < budget; t++) {
      if (t === events[index + 1]?.at) index++;
      race.step(events[index]);
      if (race.z >= 360) break;
      trace.push([
        race.x,
        race.y,
        race.z,
        race.speed,
        race.heading,
        race.travelHeading,
        race.edgeAngle,
        race.falls,
      ]);
    }
    rows.push({
      seed,
      policy,
      input: digest(events),
      prefix: digest(trace),
      time: race.z >= 360 ? race.tick / 120 : null,
    });
  }
writeFileSync(process.argv[2], JSON.stringify(rows, null, 2) + "\n", {
  flag: "wx",
});
