// Supplemental evaluation after the physics freeze. Run from the repository root.
// No change to the acceptance matrix or to model parameters.
import { loadCore } from "../../../harness/white-descent/load-core.mjs";
import { provenance } from "../../../harness/white-descent/provenance.mjs";
import { violation } from "../../../harness/white-descent/oracle.mjs";
import { digest } from "../../../harness/white-descent/runner.mjs";
import { writeFileSync } from "node:fs";
const { Descent, randomSequence } = loadCore();
const maxTicks = 21600;
const report = { provenance: provenance(), maxTicks, results: [] };
// Consecutive LCG seeds produced narrowly clustered first draws. Keep that
// original cohort and separately cover the planned steering range explicitly.
const disableAvoid = process.argv.includes("--no-avoid");
if (disableAvoid) report.disabled = "avoid";
const grid = process.argv.includes("--grid");
for (let k = 0; k < 100; k++) {
  const seed = grid ? 300500 + 1071 * k : 200000 + k;
  const random = randomSequence(seed ^ 0xdeadbeef);
  const amplitude = grid
    ? (50 + Math.floor(k / 10) * 5) / 100
    : 0.5 + random() * 0.45;
  const period = grid
    ? 480 + Math.round(((k % 10) * 600) / 9)
    : Math.round((4 + random() * 5) * 120);
  const direction = (grid ? (k + Math.floor(k / 10)) % 2 === 0 : random() < 0.5)
    ? 1
    : -1;
  for (const press of [false, true]) {
    const schedule = Array.from({ length: maxTicks }, (_, i) => {
      const steer =
        direction * amplitude * Math.sin((2 * Math.PI * i) / period);
      const input = { steer, tuck: false, brake: false };
      if (press && Math.abs(steer) >= 0.45) input.edge = 1;
      return input;
    });
    const inputDigest = digest(schedule);
    for (const model of ["sidecut", "relaxation"]) {
      // The beginner layout has no explicit edge button.
      for (const assistance of press ? ["expert"] : ["beginner", "expert"]) {
        if (disableAvoid && assistance !== "beginner") continue;
        const race = new Descent(seed, { model, assistance });
        if (disableAvoid) {
          // Isolated counterfactual. All other beginner parameters stay fixed.
          if (typeof race.avoid !== "function") throw Error("Missing assist");
          race.avoid = () => 0;
        }
        race.start();
        let s = race.snapshot(),
          speed = 0,
          slip = 0,
          count = 0,
          error = null;
        for (const input of schedule) {
          const prev = s;
          race.step(input);
          s = race.snapshot();
          error = violation(s, prev, input);
          if (error || s.phase === "finished") break;
          if (s.tick > 1200 && s.tick <= 7200) {
            speed += s.speed;
            slip += Math.abs(s.slipAngle);
            count++;
          }
        }
        if (s.phase !== "finished") error ??= "timeout";
        if (error) process.exitCode = 2;
        report.results.push({
          seed,
          amplitude,
          period,
          direction,
          press,
          model,
          assistance,
          inputDigest,
          error,
          tick: s.tick,
          falls: s.falls,
          strikes: s.collisions.strikes,
          meanSpeed: speed / count,
          meanSlip: slip / count,
          finalDigest: digest(s),
        });
      }
    }
  }
}
writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n", {
  flag: "wx",
});
