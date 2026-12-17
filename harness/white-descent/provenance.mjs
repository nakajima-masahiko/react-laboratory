import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { cpus, platform, arch } from "node:os";
const hash = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
export function provenance(command = process.argv.slice(1).join(" ")) {
  let commit = "unavailable";
  try {
    commit = execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim();
  } catch {
    /* explicit unavailable */
  }
  const sourceHashes = {},
    verificationHashes = {};
  for (const directory of [
    "src/experiments/white-descent",
    "harness/white-descent",
  ])
    for (const file of readdirSync(directory).sort()) {
      if (/\.(?:ts|tsx|mjs|css)$/.test(file))
        sourceHashes[`${directory}/${file}`] = hash(`${directory}/${file}`);
    }
  const paths = [
    "AGENTS.md",
    "docs/white-descent-trial/CONTRACT.md",
    "docs/white-descent-feedback/CONTRACT.md",
    "docs/ai-rules.md",
    "docs/white-descent-verification/CONTRACT.md",
    "package.json",
    "package-lock.json",
    "eslint.config.js",
    "vite.config.ts",
    "playwright.config.ts",
    "playwright.white-descent.config.ts",
    "scripts/test-white-descent.mjs",
    "harness/white-descent/contract-lock.json",
    ".agents/skills/white-descent-verify/SKILL.md",
    ".github/workflows/white-descent-verify.yml",
  ];
  paths.push(
    ...readdirSync("harness/white-descent/fixtures")
      .filter((f) => f.endsWith(".json"))
      .map((f) => `harness/white-descent/fixtures/${f}`),
  );
  paths.push(
    ...readdirSync("tests/browser")
      .filter((f) => /^(white-descent|kart-rush|html-in-canvas).*\.ts$/.test(f))
      .map((f) => `tests/browser/${f}`),
  );
  for (const path of paths.sort()) verificationHashes[path] = hash(path);
  return {
    commit,
    command,
    node: process.version,
    v8: process.versions.v8,
    os: platform(),
    arch: arch(),
    cpu: cpus()[0]?.model ?? "unavailable",
    logicalCPUs: cpus().length,
    sourceHashes,
    verificationHashes,
    builtCandleCoreHash: existsSync("vendor/candle-core/dist/index.js")
      ? hash("vendor/candle-core/dist/index.js")
      : null,
  };
}
