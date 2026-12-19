// Full-course performance probe (#152). The scene pushes every frame time
// and, every HUD tick, the renderer's counters; the summary gives p50/p95
// frame times, long frames, draw calls and memory where the browser has
// it, and says whether the GPU is a software renderer, so emulated or
// headless numbers are never mistaken for a real device's.
export type PerfSummary = {
  frames: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  // Frames over 50 ms (missed three 60 Hz vsyncs).
  long: number;
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  resolution: number;
  quality: string;
  viewport: string;
  dpr: number;
  renderer: string;
  software: boolean;
  // JS heap in MB (Chromium only), null elsewhere.
  heapMB: number | null;
};
const SIZE = 3600;
export class PerfProbe {
  private times = new Float32Array(SIZE);
  private count = 0;
  private next = 0;
  private long = 0;
  info = {
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    resolution: 1,
    quality: "",
  };
  renderer = "unknown";
  // One frame's time in ms. A gap over a second is a hidden tab or a
  // debugger stop, not a frame, and is left out.
  push(ms: number) {
    if (!(ms > 0) || ms > 1000) return;
    this.times[this.next] = ms;
    this.next = (this.next + 1) % SIZE;
    this.count = Math.min(SIZE, this.count + 1);
    if (ms > 50) this.long++;
  }
  reset() {
    this.count = this.next = this.long = 0;
  }
  summary(): PerfSummary {
    const sorted = Array.from(this.times.subarray(0, this.count)).sort(
      (a, b) => a - b,
    );
    const at = (q: number) =>
      sorted.length
        ? +sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))].toFixed(2)
        : 0;
    const memory = (performance as { memory?: { usedJSHeapSize: number } })
      .memory;
    const p50 = at(0.5);
    return {
      frames: sorted.length,
      p50,
      p95: at(0.95),
      p99: at(0.99),
      max: sorted.length ? +sorted[sorted.length - 1].toFixed(2) : 0,
      long: this.long,
      fps: p50 ? +(1000 / p50).toFixed(1) : 0,
      ...this.info,
      viewport: `${innerWidth}x${innerHeight}`,
      dpr: devicePixelRatio,
      renderer: this.renderer,
      software: /swiftshader|llvmpipe|software|basic render/i.test(
        this.renderer,
      ),
      heapMB: memory ? +(memory.usedJSHeapSize / 2 ** 20).toFixed(1) : null,
    };
  }
}
// The GPU's name, where the browser tells it (Safari reports "Apple GPU").
export function gpuName(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  return String(
    gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  );
}
// The readout shows when the page is opened with ?wdPerf=1.
export const perfPanelOn = () =>
  new URLSearchParams(location.search).has("wdPerf");
