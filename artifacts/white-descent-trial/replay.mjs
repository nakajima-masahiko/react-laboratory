// Re-run one named row using its saved input events even if policy code changes.
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { attempt } from "../../harness/white-descent/trial-runner.mjs";
import { loadCore } from "../../harness/white-descent/load-core.mjs";
import { digest } from "../../harness/white-descent/runner.mjs";
const [seed, policy, variant, layout = "grove", hash] = process.argv.slice(2);
const file = policy === "flank" ? "flank" : "runs";
const data = JSON.parse(gunzipSync(readFileSync(new URL("short/" + file + ".json.gz", import.meta.url))));
const matches = data.results.filter((r) => r.seed === Number(seed) &&
  r.policy === policy && r.variant === variant && r.layout === layout &&
  (!hash || r.input === hash));
assert.equal(matches.length, 1, "Specify an unambiguous seed, policy, variant, layout and (for flank) input hash");
const expected = matches[0], events = data.programs[expected.input];
assert.equal(digest(events), expected.input);
const { log, ...row } = attempt(loadCore(), expected.seed, policy, layout, variant, events);
assert.deepEqual(JSON.parse(JSON.stringify({ ...row, input: expected.input, set: expected.set })), expected);
assert.deepEqual(JSON.parse(JSON.stringify(log)), data.traces[row.trajectory]);
console.log(JSON.stringify({ matched: true, row, events }, null, 2));
