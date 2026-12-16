import { readFileSync, writeFileSync } from "node:fs";
const label = process.argv[2];
if (!/^[a-z-]+$/.test(label ?? "")) throw new Error("Provide a safe run label");
const report = JSON.parse(
  readFileSync("validation-artifacts/playwright-results.json", "utf8"),
);
const tests = [];
function visit(suites) {
  for (const suite of suites) {
    for (const spec of suite.specs ?? [])
      for (const test of spec.tests) {
        tests.push({
          name: spec.title,
          status: test.status,
          attempts: test.results.map((r) => ({
            status: r.status,
            durationMs: r.duration,
            errors: (r.errors ?? []).map((e) => e.message),
          })),
        });
      }
    visit(suite.suites ?? []);
  }
}
visit(report.suites ?? []);
writeFileSync(
  `artifacts/white-descent/${label}.json`,
  JSON.stringify(
    {
      capturedAt: new Date().toISOString(),
      node: process.version,
      stats: report.stats,
      tests,
    },
    null,
    2,
  ) + "\n",
);
console.log(`${label}: ${tests.length} cases saved`);
