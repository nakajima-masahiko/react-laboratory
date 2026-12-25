// Puts encoded H.264 frames into an MP4 file (ISO/IEC 14496-12, -15): one
// video track, every frame shown for the same time. Pure data, no browser API.
export type Sample = {
  size: number; // bytes
  key: boolean;
  /** Which frame of the film it is; an encoder may hand them over out of order. */
  shown: number;
};
export type Track = {
  width: number;
  height: number;
  fps: number;
  /** The decoder's setup record (avcC) from the encoder. */
  setup: Uint8Array;
  /** Colour as the codes of ISO/IEC 23091-2; left out when not known. */
  color?: { primaries: number; transfer: number; matrix: number; full: boolean };
  samples: Sample[];
};

const TICKS = 1000; // per frame
const RUN = 30; // frames in one chunk

const u16 = (...v: number[]) => v.flatMap((n) => [(n >>> 8) & 255, n & 255]);
const u32 = (...v: number[]) =>
  v.flatMap((n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
type Bytes = number[] | Uint8Array;
function box(name: string, ...parts: Bytes[]) {
  const size = parts.reduce((n, p) => n + p.length, 8);
  const out = new Uint8Array(size);
  out.set([...u32(size), ...text(name)]);
  let at = 8;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const full = (name: string, version: number, flags: number, ...parts: Bytes[]) =>
  box(name, u32(version * 2 ** 24 + flags), ...parts);
// A table's length, then its rows.
const table = (rows: number[][]) => {
  const out = new Uint8Array(4 + rows.reduce((n, r) => n + r.length * 4, 0));
  const view = new DataView(out.buffer);
  view.setUint32(0, rows.length);
  let at = 4;
  for (const v of rows.flat()) {
    view.setInt32(at, v | 0);
    at += 4;
  }
  return out;
};
/** Equal values in a row, as [how many, value]. */
function runs(values: number[]) {
  const out: number[][] = [];
  for (const v of values) {
    const last = out[out.length - 1];
    if (last?.[1] === v) last[0]++;
    else out.push([1, v]);
  }
  return out;
}

const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** All of the file before the frames, which follow it in the order given. The
 *  index stands in front, so a player can start before it has read the rest. */
export function mp4Head(track: Track): Uint8Array<ArrayBuffer> {
  const { width, height, fps, samples } = track;
  const scale = fps * TICKS,
    length = samples.length * TICKS;
  const starts: number[] = [];
  let bytes = 0;
  samples.forEach((s, i) => {
    if (i % RUN === 0) starts.push(bytes);
    bytes += s.size;
  });
  const late = samples.map((s, i) => (s.shown - i) * TICKS);
  const last = samples.length % RUN;
  const chunks = [[1, RUN, 1]];
  if (last && starts.length === 1) chunks[0][1] = last;
  else if (last) chunks.push([starts.length, last, 1]);
  const c = track.color;
  const entry = box(
    "avc1",
    [0, 0, 0, 0, 0, 0, ...u16(1)],
    new Uint8Array(16),
    u16(width, height),
    u32(0x480000, 0x480000, 0),
    u16(1),
    new Uint8Array(32),
    u16(24, 0xffff),
    box("avcC", track.setup),
    c
      ? box("colr", text("nclx"), u16(c.primaries, c.transfer, c.matrix), [c.full ? 128 : 0])
      : [],
  );
  const type = box("ftyp", text("isom"), u32(512), text("isomiso2avc1mp41"));
  const index = (from: number) =>
    box(
      "moov",
      full(
        "mvhd", 0, 0,
        u32(0, 0, scale, length, 0x10000),
        u16(0x100, 0),
        u32(0, 0),
        MATRIX,
        new Uint8Array(24),
        u32(2),
      ),
      box(
        "trak",
        full(
          "tkhd", 0, 3,
          u32(0, 0, 1, 0, length, 0, 0),
          u16(0, 0, 0, 0),
          MATRIX,
          u32(width * 65536, height * 65536),
        ),
        box(
          "mdia",
          full("mdhd", 0, 0, u32(0, 0, scale, length), u16(0x55c4, 0)),
          full("hdlr", 0, 0, u32(0), text("vide"), u32(0, 0, 0), text("Video\0")),
          box(
            "minf",
            full("vmhd", 0, 1, u16(0, 0, 0, 0)),
            box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))),
            box(
              "stbl",
              full("stsd", 0, 0, u32(1), entry),
              full("stts", 0, 0, table([[samples.length, TICKS]])),
              late.some(Boolean) ? full("ctts", 1, 0, table(runs(late))) : [],
              full("stss", 0, 0, table(samples.flatMap((s, i) => (s.key ? [[i + 1]] : [])))),
              full("stsc", 0, 0, table(chunks)),
              full("stsz", 0, 0, u32(0), table(samples.map((s) => [s.size]))),
              full("stco", 0, 0, table(starts.map((s) => [from + s]))),
            ),
          ),
        ),
      ),
    );
  // The index is as long whatever the places in it say.
  const from = type.length + index(0).length + 8;
  const moov = index(from);
  const out = new Uint8Array(from);
  out.set(type);
  out.set(moov, type.length);
  out.set([...u32(bytes + 8), ...text("mdat")], from - 8);
  return out;
}
