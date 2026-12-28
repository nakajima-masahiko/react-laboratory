/** 蹄の音。音の素材は使わず、短い雑音と低い音から作る */
import { beatAt } from './race/race';
import type { RaceState } from './race/race';

export class HoofSound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private heard = 0;
  muted = false;

  /** ブラウザの決まりで、ボタンを押したときに始める */
  start(): void {
    try {
      if (!this.ctx) {
        const ctx = new AudioContext();
        this.ctx = ctx;
        this.out = ctx.createGain();
        this.out.connect(ctx.destination);
        this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.12), ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
      }
      this.mute(this.muted);
      void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null; // 音が出せない端末でも、走りは続ける
    }
  }
  mute(on: boolean): void {
    this.muted = on;
    if (this.out) this.out.gain.value = on ? 0 : 0.8;
  }

  /** 新しく着いた蹄の分だけ鳴らす。追う拍に当たる一歩は強く低く響かせる */
  follow(s: RaceState): void {
    const { prints, phase, v } = s.run;
    const last = prints[prints.length - 1];
    if (!last || last.t < this.heard - 1) this.heard = 0;
    for (const p of prints) {
      if (p.t <= this.heard) continue;
      this.heard = p.t;
      if (s.run.t - p.t > 0.1) continue;
      const b = beatAt({ ...s.run, phase });
      const strong = p.leg === 3 && v > 6.5 && Math.abs(b - Math.round(b)) < 0.2;
      this.thud(strong ? 1 : 0.34, strong ? 78 : 118 + p.leg * 7);
    }
  }
  private thud(level: number, pitch: number): void {
    const { ctx, out, noise } = this;
    if (!ctx || !out || !noise || this.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level * 0.75, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    gain.connect(out);
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(pitch * 1.7, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.6, t + 0.1);
    osc.connect(gain);
    osc.start(t);
    osc.stop(t + 0.14);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 500 + 700 * level;
    src.connect(low).connect(gain);
    src.start(t);
  }
  dispose(): void {
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}
