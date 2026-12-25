// The video file of a replay (#154): its index has to lead to every frame.
import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./load-core.mjs";
const { mp4Head } = loadCore();

const inside = new Set(["moov", "trak", "mdia", "minf", "stbl"]);
function boxes(bytes, from = 0, to = bytes.length, found = {}) {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  for (let at = from; at < to; ) {
    const size = view.getUint32(at),
      name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    assert.ok(size >= 8, `${name}: ${size}`);
    found[name] = { at, size, words: [] };
    // The frames themselves come after the head.
    if (name === "mdat") return found;
    assert.ok(at + size <= to, `${name} runs over`);
    if (inside.has(name)) boxes(bytes, at + 8, at + size, found);
    else
      for (let i = at + 12; i + 4 <= at + size; i += 4) found[name].words.push(view.getInt32(i));
    at += size;
  }
  return found;
}
const track = (samples) => ({
  width: 720, height: 1280, fps: 30, setup: new Uint8Array([1, 100, 0, 31, 255]), samples,
});
const film = (count) =>
  Array.from({ length: count }, (_, i) => ({ size: 100 + ((i * 37) % 91), key: i % 60 === 0, shown: i }));

test("the file's index finds every frame, whatever their number", () => {
  for (const count of [1, 29, 30, 31, 60, 95, 3000]) {
    const samples = film(count),
      head = mp4Head(track(samples)),
      b = boxes(head);
    assert.equal(b.mdat.at + 8, head.length);
    assert.equal(b.mdat.size - 8, samples.reduce((n, s) => n + s.size, 0));
    assert.deepEqual(b.stts.words, [1, count, 1000]);
    assert.equal(b.ctts, undefined, "in order: no shifts");
    assert.deepEqual(b.stss.words.slice(1), samples.flatMap((s, i) => (s.key ? [i + 1] : [])));
    // Walk the chunks as a player does.
    const sizes = b.stsz.words.slice(2),
      starts = b.stco.words.slice(1),
      rows = Array.from({ length: b.stsc.words[0] }, (_, i) => b.stsc.words.slice(1 + i * 3, 4 + i * 3));
    const places = [];
    starts.forEach((start, c) => {
      const [, many] = rows.findLast(([first]) => first <= c + 1);
      for (let k = 0, at = start; k < many; k++) {
        places.push(at);
        at += sizes[places.length - 1];
      }
    });
    let at = head.length;
    const want = samples.map((s) => (at += s.size) - s.size);
    assert.deepEqual(places, want, `${count} frames`);
  }
});
test("frames handed over out of order are shown in order", () => {
  const samples = film(4);
  [0, 3, 1, 2].forEach((shown, i) => (samples[i].shown = shown));
  const { ctts } = boxes(mp4Head(track(samples)));
  assert.deepEqual(ctts.words, [3, 1, 0, 1, 2000, 2, -1000]);
});
