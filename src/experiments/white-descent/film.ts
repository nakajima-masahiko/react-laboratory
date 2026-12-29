import type { ReplayView } from "./camera";
import { Descent, emptyInput } from "./engine";
import { mp4Head, type Sample, type Track } from "./mp4";
import type { Orbit } from "./orbit";
import { Replay, skiedOn, type SavedRun } from "./replay";
import { mountDescent } from "./scene";
import type { Sky } from "./sky";
import { paced } from "./pace";
import { conditions } from "./weather";
import { currentWear } from "./progress";

// A saved run as a video file (#154). Every frame is drawn at its own moment
// and encoded, however long the device takes over it, so the film never drops
// a frame and slow motion is as smooth as full speed.
export const FPS = 30;
export const BITRATE = 6_000_000;
// Multiples of 16: some phones' encoders take nothing else.
export const shapes = {
  tall: { width: 720, height: 1280 },
  wide: { width: 1280, height: 720 },
};
export type Shape = keyof typeof shapes;
/** How long the last picture stays after the finish (s). */
const REST = 1;
/** Run shown to the camera, not filmed, before a part from the middle (s): the
 *  view settles and the tracks lie behind the skier. */
const LEAD = 2;
const FOLD = 8 * 2 ** 20;

export type Cut = { from: number; to: number; rate: number };
export const framesOf = (cut: Cut, end: number) =>
  Math.max(1, Math.round(((cut.to - cut.from) / cut.rate + (cut.to >= end ? REST : 0)) * FPS));

export const canFilm = () =>
  typeof VideoEncoder === "function" && typeof VideoFrame === "function";

// Best picture first; every phone plays the last.
const codecs = ["avc1.64001f", "avc1.4d001f", "avc1.42001f"];
const setup = (codec: string, shape: Shape): VideoEncoderConfig => ({
  codec,
  ...shapes[shape],
  bitrate: BITRATE,
  framerate: FPS,
  avc: { format: "avc" },
});
/** The first codec that really encodes a picture: some devices say yes to one
 *  they then fail on. */
async function findCodec(shape: Shape) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, shapes[shape]);
  canvas.getContext("2d")!.fillRect(0, 0, canvas.width, canvas.height);
  for (const codec of codecs) {
    let encoder: VideoEncoder | undefined;
    try {
      const config = setup(codec, shape);
      if (!(await VideoEncoder.isConfigSupported(config)).supported) continue;
      let good = false;
      encoder = new VideoEncoder({
        output: (_, meta) => (good ||= Boolean(meta?.decoderConfig?.description)),
        error: () => {},
      });
      encoder.configure(config);
      const frame = new VideoFrame(canvas, { timestamp: 0 });
      encoder.encode(frame, { keyFrame: true });
      frame.close();
      await encoder.flush();
      if (good) return codec;
    } catch {
      // The next one, then.
    } finally {
      if (encoder && encoder.state !== "closed") encoder.close();
    }
  }
  throw new Error("この端末では動画を作れません。");
}

const codes = {
  primaries: { bt709: 1, bt470bg: 5, smpte170m: 6 } as Record<string, number>,
  transfer: { bt709: 1, smpte170m: 6, "iec61966-2-1": 13 } as Record<string, number>,
  matrix: { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 } as Record<string, number>,
};
function colorOf(space?: VideoColorSpaceInit): Track["color"] {
  const primaries = codes.primaries[space?.primaries ?? ""],
    transfer = codes.transfer[space?.transfer ?? ""],
    matrix = codes.matrix[space?.matrix ?? ""];
  return primaries === undefined || transfer === undefined || matrix === undefined
    ? undefined
    : { primaries, transfer, matrix, full: Boolean(space?.fullRange) };
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function filmReplay({
  host,
  saved,
  cut,
  shape,
  view,
  orbit,
  sky,
  lowMotion,
  signal,
  onProgress,
}: {
  /** Shows the pictures as they are taken. */
  host: HTMLDivElement;
  saved: SavedRun;
  cut: Cut;
  shape: Shape;
  view: ReplayView;
  orbit: Orbit;
  sky?: Sky;
  lowMotion: boolean;
  signal: AbortSignal;
  onProgress: (done: number, all: number) => void;
}): Promise<Blob> {
  const codec = await findCodec(shape);
  signal.throwIfAborted();
  const course = paced(
    conditions(skiedOn(saved), saved.weather),
    saved.pace ?? "standard",
  );
  const race = new Descent(saved.seed, { lowMotion }, undefined, course);
  const input = emptyInput();
  const replay = new Replay(saved, race, input);
  let problem = "";
  let draw!: (dt: number) => HTMLCanvasElement;
  const wear = currentWear();
  const unmount = mountDescent(host, race, input, () => {}, (m) => (problem ||= m), undefined, sky, {
    camera: () => view,
    quality: () => "high",
    gates: () => saved.mode === "race",
    replay,
    wear: () => wear,
    orbit: { ...orbit },
    film: { ...shapes[shape], ready: (d) => (draw = d) },
  });
  let encoder: VideoEncoder | undefined;
  try {
    const samples: Sample[] = [];
    // Finished stretches go into blobs, which a browser may move out of memory.
    const parts: Blob[] = [];
    let open: Uint8Array<ArrayBuffer>[] = [],
      weight = 0;
    let config: VideoDecoderConfig | undefined;
    const fold = () => {
      parts.push(new Blob(open));
      open = [];
      weight = 0;
    };
    encoder = new VideoEncoder({
      output: (chunk, meta) => {
        config ??= meta?.decoderConfig;
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        open.push(data);
        weight += data.length;
        samples.push({
          size: data.length,
          key: chunk.type === "key",
          shown: Math.round((chunk.timestamp * FPS) / 1e6),
        });
        if (weight > FOLD) fold();
      },
      error: (e) => (problem ||= `動画を作れませんでした（${e.name}）。`),
    });
    encoder.configure(setup(codec, shape));
    let rested = performance.now();
    const check = () => {
      signal.throwIfAborted();
      if (problem) throw new Error(problem);
    };
    // Lets the page breathe, and the encoder catch up.
    const breathe = async () => {
      while (encoder!.encodeQueueSize > 3 || performance.now() - rested > 40) {
        await wait(0);
        rested = performance.now();
        check();
      }
    };
    const start = Math.max(0, cut.from - LEAD);
    replay.seek(start);
    for (let i = 0; i < Math.round((cut.from - start) * FPS); i++) {
      draw(1 / FPS);
      await breathe();
    }
    // Not back by a hair: that would wipe the tracks.
    replay.seek(Math.max(replay.time, cut.from));
    replay.rate = cut.rate;
    replay.playing = true;
    const all = framesOf(cut, replay.end);
    // The scene is drawn mirrored and the page turns it round (.wd-scene
    // canvas); in the file it has to stand the right way by itself.
    const { width, height } = shapes[shape];
    const sheet = document.createElement("canvas");
    Object.assign(sheet, { width, height });
    const paper = sheet.getContext("2d", { alpha: false })!;
    paper.setTransform(-1, 0, 0, 1, width, 0);
    for (let i = 0; i < all; i++) {
      // The first picture is the very start of the part.
      paper.drawImage(draw(i ? 1 / FPS : 0), 0, 0);
      check();
      const frame = new VideoFrame(sheet, {
        timestamp: Math.round((i * 1e6) / FPS),
        duration: Math.round(1e6 / FPS),
      });
      encoder.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
      frame.close();
      onProgress(i + 1, all);
      await breathe();
    }
    await encoder.flush();
    check();
    if (samples.length !== all || !config?.description)
      throw new Error("動画を作れませんでした。もう一度お試しください。");
    fold();
    const { description } = config;
    const head = mp4Head({
      ...shapes[shape],
      fps: FPS,
      setup: ArrayBuffer.isView(description)
        ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength)
        : new Uint8Array(description),
      color: colorOf(config.colorSpace),
      samples,
    });
    return new Blob([head, ...parts], { type: "video/mp4" });
  } finally {
    if (encoder && encoder.state !== "closed") encoder.close();
    unmount();
  }
}
