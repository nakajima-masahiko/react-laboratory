// #151 phase 4: a 30-60 s demo of the finished game at 1280x720.
// The title, mode pick, start and the result card are real clicks; the run
// is real time, steered by an in-page autopilot (setInput every frame) for
// each gate in turn, so the clip shows gates, splits and a medal. The whole
// run is recorded, then cut to the opening and the finish.
// URL_BASE=... node demo.mjs <out-dir>
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-v1"] = process.argv.slice(2);
const raw = `${out}/raw`;
mkdirSync(raw, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const size = { width: 1280, height: 720 };
const c = await b.newContext({ viewport: size, recordVideo: { dir: raw, size } });
const p = await c.newPage();
const t0 = Date.now();
const marks = {};
const mark = (name) => (marks[name] = (Date.now() - t0) / 1000);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await p.goto(base + "?wdSeed=147#/experiments/white-descent");
const game = p.getByTestId("white-descent");
await p.getByRole("button", { name: "滑走をはじめる" }).waitFor();
await p.getByLabel("視点").selectOption("chase");
mark("title");
// Hold on the title, then pick the race and start.
await p.waitForTimeout(2500);
await p.getByTestId("wd-mode-free").click();
await p.waitForTimeout(700);
await p.getByTestId("wd-mode-race").click();
await p.waitForTimeout(700);
await p.getByRole("button", { name: "滑走をはじめる" }).click();
mark("start");
await p.waitForFunction(() => document.querySelector("[data-testid=white-descent]")?.dataset.phase === "skiing");
mark("skiing");
// Autopilot: aim for the next gate (and round the first crack).
await p.evaluate(() => {
  const api = window.__WHITE_DESCENT__;
  const gates = [[-14, 188], [14, 320], [-14, 452], [14, 584], [-12, 716], [14, 848], [10, 940], [-14, 1060], [12, 1192], [-14, 1324], [14, 1456], [-14, 1588], [8, 1720]];
  const route = [...gates, [-15, 495]].map(([x, z]) => ({ x, z })).sort((a, b) => a.z - b.z);
  let w = 0;
  const drive = () => {
    const s = api.snapshot();
    if (s.phase !== "skiing") return api.setInput({ steer: 0, tuck: false, brake: false });
    while (w < route.length && s.z >= route[w].z) w++;
    const t = route[w] ?? { x: 0, z: 1800 };
    const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
    api.setInput({ steer: Math.max(-1, Math.min(1, err * 2.5)), tuck: Math.abs(err) < 0.12, brake: false });
    requestAnimationFrame(drive);
  };
  requestAnimationFrame(drive);
});
await game.and(p.locator("[data-phase=finished]")).waitFor({ timeout: 200_000 });
mark("finished");
// Let the result and the celebration play.
await p.waitForTimeout(7000);
mark("end");
const result = {
  score: await p.getByTestId("wd-result-score").textContent(),
  gates: await p.getByTestId("wd-result-gates").textContent(),
  medal: await p.locator("[data-medal]").getAttribute("data-medal").catch(() => null),
};
await c.close();
await b.close();
const [file] = readdirSync(raw).filter((f) => f.endsWith(".webm"));
renameSync(`${raw}/${file}`, `${raw}/full.webm`);
// The opening (title, pick, countdown, first gates) and the finish.
const open = [Math.max(0, marks.title - 0.3), marks.skiing + 24];
const close = [marks.finished - 6, marks.end];
const ff = (...args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args]);
const filter =
  `[0:v]trim=${open[0]}:${open[1]},setpts=PTS-STARTPTS[a];` +
  `[0:v]trim=${close[0]}:${close[1]},setpts=PTS-STARTPTS[b];` +
  `[a][b]concat=n=2:v=1[v]`;
ff("-i", `${raw}/full.webm`, "-filter_complex", filter, "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "28", "-preset", "veryfast", "-movflags", "+faststart", `${out}/demo.mp4`);
const length = Number(
  execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `${out}/demo.mp4`]).toString(),
);
// One frame every 3 s for the review sheet.
mkdirSync(`${out}/frames`, { recursive: true });
ff("-i", `${out}/demo.mp4`, "-vf", "fps=1/3,scale=640:-1", `${out}/frames/f%02d.jpg`);
writeFileSync(`${out}/demo.json`, JSON.stringify({ marks, cut: { open, close }, length, result, errors }, null, 1));
console.log(JSON.stringify({ marks, length, result, errors }));
