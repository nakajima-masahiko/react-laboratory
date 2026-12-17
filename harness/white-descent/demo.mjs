import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium } from "@playwright/test";
const root = resolve(
  process.env.WD_ARTIFACT_ROOT ?? "validation-artifacts/ski-demo",
);
const dir = join(root, "demo");
mkdirSync(dir, { recursive: true });
const id = `ski-${process.env.WD_RUN_ID ?? Date.now()}`;
const cliArgs = ["node_modules/playwright/cli.js", "cli", `-s=${id}`];
const cli = (...args) =>
  execFileSync(process.execPath, [...cliArgs, ...args], {
    encoding: "utf8",
    timeout: 120000,
    env: process.env,
  });
const preview = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    "4180",
    "--strictPort",
  ],
  { stdio: ["ignore", "pipe", "pipe"] },
);
let serverError = "";
preview.stderr.on("data", (d) => (serverError += d.toString()));
preview.on("error", (e) => {
  serverError = e.message;
});
const url =
  "http://127.0.0.1:4180/react-laboratory/#/experiments/white-descent";
const raw = join(dir, "raw.webm"),
  video = join(dir, "walkthrough.webm");
const config = join(dir, "cli-config.json"),
  scenario = join(dir, "scenario.js");
writeFileSync(
  config,
  JSON.stringify({
    browser: {
      browserName: "chromium",
      launchOptions: {
        headless: true,
        executablePath:
          process.env.PW_EXECUTABLE_PATH || chromium.executablePath(),
      },
      contextOptions: { viewport: { width: 1280, height: 720 } },
    },
  }),
);
writeFileSync(
  scenario,
  `async page => {
 await page.getByRole('button',{name:'滑走をはじめる'}).waitFor();
 await page.waitForTimeout(2000); // presentation hold after locator readiness
 await page.getByRole('button',{name:'滑走をはじめる'}).click();
 await page.waitForFunction(()=>Number(document.querySelector('[data-testid="wd-speed"]')?.textContent)>10);
 try {
  await page.keyboard.down('KeyA');await page.waitForTimeout(2500);await page.keyboard.up('KeyA');
  await page.keyboard.down('KeyD');await page.waitForTimeout(3500);await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyW');await page.waitForTimeout(2500);await page.keyboard.down('Space');await page.waitForTimeout(800);await page.keyboard.up('Space');await page.waitForTimeout(2700);await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');await page.waitForTimeout(4500);await page.keyboard.up('KeyS');
  await page.getByRole('button',{name:'一時停止',exact:true}).click();
  await page.getByRole('button',{name:'滑走を再開'}).waitFor();await page.waitForTimeout(1500);
  await page.getByRole('button',{name:'滑走を再開'}).click();await page.waitForTimeout(7000);
 } finally {for(const key of ['KeyA','KeyD','KeyW','KeyS','Space'])await page.keyboard.up(key);}
}`,
);
let recording = false,
  opened = false,
  log = "";
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (preview.exitCode !== null)
      throw new Error(`Preview failed: ${serverError}`);
    try {
      const response = await fetch(url.split("#")[0]);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      /* waiting for the owned preview */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!ready) throw new Error("Owned preview did not become ready");
  log += cli("open", url, `--config=${config}`);
  opened = true;
  log += cli(
    "run-code",
    "async page => { await page.getByRole('button',{name:'滑走をはじめる'}).waitFor(); }",
  );
  log += cli("video-start", raw, "--size=1280x720", "--fps=25");
  recording = true;
  log += cli("video-show-actions", "--duration=800", "--position=top-left");
  log += cli("run-code", `--filename=${scenario}`);
  log += cli("video-hide-actions");
  log += cli("video-stop");
  recording = false;
  // Stop the owned 3D workload before CPU-heavy encoding; preserve the same codec and timeout.
  log += cli("close");
  opened = false;
  preview.kill("SIGTERM");
  const original = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration,size:stream=width,height",
        "-of",
        "json",
        raw,
      ],
      { encoding: "utf8" },
    ),
  );
  const duration = Number(original.format.duration),
    start = duration > 66 ? 6 : 0,
    length = Math.min(60, duration - start);
  execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-ss",
      String(start),
      "-i",
      raw,
      "-t",
      String(length),
      "-an",
      "-vf",
      "fps=20",
      "-c:v",
      "libvpx-vp9",
      "-b:v",
      "0",
      "-crf",
      "34",
      "-cpu-used",
      "5",
      "-row-mt",
      "1",
      "-threads",
      "2",
      video,
    ],
    { timeout: 120000 },
  );
  const metadata = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration,size:stream=width,height",
        "-of",
        "json",
        video,
      ],
      { encoding: "utf8" },
    ),
  );
  const finalDuration = Number(metadata.format.duration);
  if (finalDuration < 30 || finalDuration > 60.1)
    throw new Error(`Demo duration out of scope: ${finalDuration}`);
  const frames = [
    1,
    Math.floor(finalDuration / 2),
    Math.floor(finalDuration - 1),
  ];
  for (let i = 0; i < frames.length; i++)
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-ss",
      String(frames[i]),
      "-i",
      video,
      "-frames:v",
      "1",
      join(dir, `frame-${i}.png`),
    ]);
  writeFileSync(
    join(dir, "video.json"),
    JSON.stringify(
      {
        runId: process.env.WD_RUN_ID,
        url,
        backend: "Playwright CLI",
        sourceDuration: duration,
        trim: [start, start + length],
        speedChanged: false,
        metadata,
        frames,
        manualVisualReviewRequired: true,
        apiUsed: false,
        audio: false,
        scenario: "start / turn left-right / tuck / jump / brake / pause-resume",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(JSON.stringify({ video, frames, metadata }));
} finally {
  if (recording)
    try {
      log += cli("video-stop");
    } catch {
      /* retain failure in stage log */
    }
  if (opened)
    try {
      log += cli("close");
    } catch {
      /* parent group timeout is the final safeguard */
    }
  preview.kill("SIGTERM");
  writeFileSync(join(dir, "cli.log"), log);
}
