// Additional challenge to the left/right bypass. Run from the repository root.
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { loadCore } from "../../harness/white-descent/load-core.mjs";
import { provenance } from "../../harness/white-descent/provenance.mjs";
import { attempt } from "../../harness/white-descent/trial-runner.mjs";
import { digest } from "../../harness/white-descent/runner.mjs";
import { seeds, budget } from "../../harness/white-descent/trial-inputs.mjs";
const core = loadCore();
const results = [], programs = {}, traces = {};
for (const seed of seeds)
  for (const sign of [-1, 1])
    for (const a of [0.06, 0.1, 0.14, 0.18, 0.22, 0.26, 0.3, 0.35, 0.45, 0.65, 0.85])
      for (const t of [60, 120, 180, 240, 300, 360, 480]) {
        const events = [
          { at: 0, steer: a * sign, tuck: true, brake: false, jump: false },
          { at: t, steer: 0, tuck: true, brake: false, jump: false },
        ];
        const { log, ...row } = attempt(core, seed, "flank", "grove", "B0", events);
        const input = digest(events);
        programs[input] = events;
        traces[row.trajectory] = log;
        results.push({ ...row, input });
        if (row.problem) process.exitCode = 2;
      }
writeFileSync(process.argv[2], gzipSync(JSON.stringify({
  provenance: provenance(), budget, recordsHash: digest(results), results, programs, traces,
})), { flag: "wx" });
