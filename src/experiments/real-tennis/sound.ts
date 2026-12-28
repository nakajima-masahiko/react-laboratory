/** 効果音。音源ファイルを使わず Web Audio で合成する。ボタンを押すまで音は鳴らさない */
import type { GameEvent } from './game/engine';

export class TennisSound {
  private context: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  enabled = false;

  async toggle(): Promise<boolean> {
    if (!this.context) {
      const c = new AudioContext();
      this.context = c;
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    this.enabled = !this.enabled;
    if (this.enabled) await this.context.resume();
    else await this.context.suspend();
    return this.enabled;
  }

  private burst(freq: number, q: number, gain: number, length: number, delay = 0): void {
    const c = this.context;
    if (!c || !this.noise) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + length);
    src.connect(filter).connect(g).connect(c.destination);
    src.start(t, Math.random() * 0.5, length + 0.02);
  }

  private tone(freq: number, to: number, gain: number, length: number): void {
    const c = this.context;
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + length);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  play(events: GameEvent[]): void {
    if (!this.enabled) return;
    for (const e of events) {
      if (e.type === 'hit') {
        const near = e.side === 0 ? 1 : 0.45;
        const power = Math.min(1, e.speed / 170);
        if (e.shot === 'slice') {
          // 面でこする音。長めで高い
          this.tone(300, 150, 0.22 * near, 0.08);
          this.burst(2600, 0.7, 0.34 * near, 0.15);
        } else if (e.shot === 'drop') {
          this.tone(250, 150, 0.2 * near, 0.07);
          this.burst(1300, 1, 0.16 * near, 0.09);
        } else if (e.shot === 'lob') {
          this.tone(260, 110, 0.34 * near, 0.13);
          this.burst(1000, 1.1, 0.24 * near, 0.08);
        } else {
          this.tone(330 + 160 * power, 120, 0.42 * near, 0.09);
          this.burst(1500 + 900 * power, 1.4, 0.55 * near * (0.5 + power * 0.5), 0.07);
          // 強い球は、低い響きを足して重く聞かせる
          if (power > 0.72) this.tone(120, 55, 0.5 * near * power, 0.14);
        }
        // 芯で当たった時の澄んだ響き。時機が外れた時は、枠に当たったような鈍い音
        if (e.just) this.tone(1320, 1280, 0.11, 0.16);
        else if (e.quality < 0.7 && e.side === 0) this.burst(520, 3, 0.3, 0.06);
        // 長いラリーでは、客席が少しずつざわつく
        if (e.rally >= 8) this.burst(620, 0.5, Math.min(0.12, 0.03 + (e.rally - 8) * 0.008), 0.5, 0.08);
      } else if (e.type === 'bounce') {
        this.tone(190, 80, 0.16, 0.07);
        this.burst(900, 1, 0.12, 0.05);
      } else if (e.type === 'beat') {
        // 等間隔の拍で、次の瞬間を耳でも予測できるようにする
        this.tone(e.left > 0 ? 620 : 1040, e.left > 0 ? 600 : 1000, e.left > 0 ? 0.13 : 0.24, e.left > 0 ? 0.05 : 0.11);
      } else if (e.type === 'net') this.burst(320, 0.8, 0.35, 0.2);
      else if (e.type === 'miss') this.burst(700, 0.6, 0.1, 0.18);
      else if (e.type === 'point' || e.type === 'over') {
        // 拍手: 短い破裂音をばらまく
        const n = e.type === 'over' ? 130 : Math.round(20 + 80 * e.excite);
        for (let i = 0; i < n; i++) this.burst(1100 + Math.random() * 1200, 1.1, 0.035, 0.035, 0.1 + Math.random() * (e.type === 'over' ? 3 : 1.4));
      }
    }
  }

  dispose(): void {
    void this.context?.close();
    this.context = null;
  }
}
