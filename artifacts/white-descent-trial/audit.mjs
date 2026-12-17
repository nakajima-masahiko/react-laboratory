// Read-only evidence audit. No simulation, engine, runner, oracle or ranking imports.
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
const root = process.argv[2] || "artifacts/white-descent-trial/short";
const read = (name) => readFileSync(join(root, name));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const digest = (value) => sha(JSON.stringify(value));
const verify = (data, expected) => {
  assert.equal(digest(data.results), expected);
  for (const dict of [data.programs, data.traces])
    for (const [id, value] of Object.entries(dict)) assert.equal(digest(value), id);
  const counts = {};
  for (const row of data.results) {
    const trace = data.traces[row.trajectory], inputs = data.programs[row.input];
    assert.equal(inputs[0].at, 0);
    assert.equal(row.problem, null);
    const [tick, , , z, speed, , , strikes, boundary] = trace.at(-1);
    assert.equal(tick, row.ticks);
    assert.equal(strikes, row.strikes);
    assert.equal(boundary, row.boundary);
    if (z === 360) {
      assert.equal(row.time, tick / 120);
      assert.equal(row.status, boundary ? "excursion" : "valid");
    } else {
      assert.equal(tick, 5400);
      assert.equal(row.time, null);
      assert.equal(row.status, speed === 0 && inputs.at(-1).brake ? "stopped" : "timeout");
    }
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  }
  return counts;
};
const raw = gunzipSync(read("runs.json.gz"));
const summary = JSON.parse(read("summary.json")), data = JSON.parse(raw);
const counts = verify(data, summary.recordsHash);
const flank = JSON.parse(gunzipSync(read("flank.json.gz")));
const flankCounts = verify(flank, flank.recordsHash);
const groups = new Map();
const open = new Map();
for (const row of data.results) {
  const key = [row.seed, row.policy].join("/");
  if (row.layout === "open") {
    open.set(key, row);
    continue;
  }
  if (!groups.has(key)) groups.set(key, {});
  groups.get(key)[row.variant] = row;
}
const refs = JSON.parse(readFileSync("harness/white-descent/fixtures/rolling-reference.json"));
assert.equal(refs.length, 120);
for (const ref of refs) {
  const row = open.get([ref.seed, ref.policy].join("/"));
  for (const k of ["input", "time", "prefix"]) assert.equal(row[k], ref[k]);
}
assert.equal(groups.size, 430);
for (const group of groups.values()) {
  const rows = Object.values(group);
  assert.equal(rows.length, 7);
  assert.equal(new Set(rows.map((r) => r.input)).size, 1);
  for (const v of ["spray", "sound", "camera", "C"]) {
    const { variant, ...rest } = group[v];
    assert.deepEqual({ ...rest, variant: "B0" }, group.B0);
  }
}
// Counterexamples retained after exploration. A finish with a boundary hit
// and a moving skier at the budget must never count as successful times.
const outside = groups.get("1068387/random").B0;
assert.equal(outside.status, "excursion");
assert.equal(outside.boundary, 1);
const short = groups.get("1361390/variable").B;
assert.equal(short.status, "timeout");
const replay = process.argv[3];
if (replay) assert.ok(raw.equals(gunzipSync(readFileSync(replay))));
console.log(JSON.stringify({
  runId: summary.runId, counts, flankCounts, baselineMatches: refs.length,
  matchedGroups: groups.size, identicalPresentationPairs: groups.size * 4,
  simulatedSeconds: data.results.reduce((t, r) => t + r.ticks, 0) / 120,
  uncompressedSha256: sha(raw), byteIdenticalReplay: replay ? true : null,
  examples: [outside, short],
}, null, 2));
