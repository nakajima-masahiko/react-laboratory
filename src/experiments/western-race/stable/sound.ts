/** 厩舎の音。ブラシのこする音、鼻を鳴らす音、低いいななき。素材は使わず、その場で作る */
import { mix, smooth } from '../motion/vec';
import type { Tool } from './mind';

export class StableSound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private rubbing: { gain: GainNode; band: BiquadFilterNode } | null = null;
  muted = false;

  /** ブラウザの決まりで、画面に触れたときに始める */
  start(): void {
    try {
      if (!this.ctx) this.build(new AudioContext());
      if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null; // 音が出せない端末でも、触れ合いは続ける
    }
  }
  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : 0.8;
    this.out.connect(ctx.destination);
    const n = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(band).connect(gain).connect(this.out);
    src.start();
    this.rubbing = { gain, band };
  }
  mute(on: boolean): void {
    this.muted = on;
    if (this.out) this.out.gain.value = on ? 0 : 0.8;
  }
  hush(on: boolean): void {
    void (on ? this.ctx?.suspend() : this.ctx?.resume())?.catch(() => undefined);
  }

  /** こする音。手はブラシより低く小さい */
  rub(tool: Tool | null, pace: number): void {
    const { ctx, rubbing: r } = this;
    if (!ctx || !r) return;
    const k = tool ? smooth(0.03, 0.9, pace) : 0;
    r.gain.gain.setTargetAtTime(k * (tool === 'brush' ? 0.16 : 0.045), ctx.currentTime, 0.05);
    if (tool) r.band.frequency.setTargetAtTime(tool === 'brush' ? mix(1500, 3200, k) : mix(500, 900, k), ctx.currentTime, 0.06);
  }

  /** ふるえながら消える出口。hz はふるえの速さ */
  private flutter(level: number, long: number, hz: number, end: number): { to: GainNode; t: number } | null {
    const { ctx, out } = this;
    if (!ctx || !out) return null;
    const t = ctx.currentTime + 0.02;
    const body = ctx.createGain();
    body.gain.setValueAtTime(0.0001, t);
    body.gain.exponentialRampToValueAtTime(level, t + long * 0.18);
    body.gain.setValueAtTime(level, t + long * 0.45);
    body.gain.exponentialRampToValueAtTime(0.0005, t + long);
    body.connect(out);
    const to = ctx.createGain();
    to.gain.value = 0.55;
    const slow = ctx.createOscillator();
    slow.frequency.setValueAtTime(hz, t);
    slow.frequency.linearRampToValueAtTime(end, t + long);
    const depth = ctx.createGain();
    depth.gain.value = 0.45;
    slow.connect(depth).connect(to.gain);
    slow.start(t);
    slow.stop(t + long);
    to.connect(body);
    return { to, t };
  }
  private hiss(to: AudioNode, t: number, long: number, hz: number, q: number): void {
    const { ctx, noise } = this;
    if (!ctx || !noise) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = hz;
    f.Q.value = q;
    src.connect(f).connect(to);
    src.start(t, Math.random(), long);
  }
  /** 蹄が土を踏む、低くやわらかい音 */
  hoof(speed: number): void {
    const { ctx, out } = this;
    if (!ctx || !out) return;
    const t = ctx.currentTime + 0.005;
    const level = mix(0.16, 0.4, smooth(1, 8, speed));
    const body = ctx.createGain();
    body.gain.setValueAtTime(level, t);
    body.gain.exponentialRampToValueAtTime(0.0005, t + 0.13);
    body.connect(out);
    this.hiss(body, t, 0.13, 210, 0.9);
    this.hiss(body, t, 0.05, 900, 0.7);
  }
  /** 「ブルルッ」と鼻を鳴らす */
  snort(level: number): void {
    const v = this.flutter(level * 0.5, 0.75, 27, 17);
    if (!v) return;
    this.hiss(v.to, v.t, 0.75, 420, 0.8);
    this.hiss(v.to, v.t, 0.5, 1300, 0.7);
  }
  /** 人を迎えるときの、口を閉じた低い声。deep が大きい馬ほど低い */
  nicker(level: number, deep: number): void {
    const long = 1.05;
    const v = this.flutter(level * 0.42, long, 19, 12);
    if (!this.ctx || !v) return;
    const base = 150 - 9 * deep;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base, v.t);
    o.frequency.linearRampToValueAtTime(base * 1.45, v.t + long * 0.35);
    o.frequency.linearRampToValueAtTime(base * 0.8, v.t + long);
    for (const [hz, q] of [[330, 2.2], [760, 3], [1500, 4]]) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = hz;
      f.Q.value = q;
      o.connect(f).connect(v.to);
    }
    o.start(v.t);
    o.stop(v.t + long);
    this.hiss(v.to, v.t, long * 0.8, 700, 0.6);
  }
  dispose(): void {
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}
