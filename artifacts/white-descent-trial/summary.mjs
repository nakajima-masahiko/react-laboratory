import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const { results } = JSON.parse(gunzipSync(readFileSync(new URL("short/runs.json.gz", import.meta.url))));
const groups = new Map();
for (const row of results) {
  const key = [row.set, row.layout, row.variant, row.policy].join(",");
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(row);
}
const metrics = ["time", "peak", "exit155", "finishSpeed", "loss", "meanSlip", "radius", "groundTicks", "recovery"];
console.log(["set,layout,variant,policy,n,valid,stopped,timeout,excursion,violation,strikes,falls,boundary", ...metrics.flatMap((k) => [k+"N", k+"Mean"])].join(","));
for (const [key, group] of groups) {
  const count = (status) => group.filter((r) => r.status === status).length;
  const sum = (k) => group.reduce((s, r) => s + r[k], 0);
  const mean = (k) => {
    const rows = group.filter((r) => r[k] !== null && (k !== "time" || r.status === "valid"));
    return [rows.length, rows.length ? (rows.reduce((s, r) => s + r[k], 0) / rows.length).toFixed(6) : ""];
  };
  console.log([key, group.length, ...["valid","stopped","timeout","excursion","violation"].map(count),
    ...["strikes","falls","boundary"].map(sum), ...metrics.flatMap(mean)].join(","));
}
