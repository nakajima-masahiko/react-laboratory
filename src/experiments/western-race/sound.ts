/**
 * レースの音。音の素材は使わず、雑音と短い波から作る。
 * 追う拍を聞き分けられるように、低い音は自分の馬の蹄だけに使い、ほかの音は高めの音域に小さく置く。
 */
import { smooth } from './motion/vec';
import type { Print } from './motion/gait';
import { TOWN } from './race/course';
import type { Field } from './race/field';
import { beatAt } from './race/race';
import type { RaceState } from './race/race';
import { sinceWin } from './race/rerun';

/** 相手の蹄の音は、近い 3 頭までにする */
const NEAR = 3;
/** 続く音: 風と、見物人のざわめきの 3 つの音域 */
const VOWELS = [[620, 1.4], [1150, 2], [2500, 2.4]] as const;

/** 途切れずに続く雑音。大きさだけを変える */
interface Hum { gain: GainNode; level: number }

export class RaceSound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private wind: Hum | null = null;
  private crowd: Hum | null = null;
  /** 馬ごとの、最後に鳴らした蹄の時刻 */
  private heard: number[] = [];
  private last = 0;
  private nextCall = 0;
  private plucked = new Map<number, AudioBuffer>();
  muted = false;

  /** ブラウザの決まりで、ボタンを押したときに始める */
  start(): void {
    try {
      if (!this.ctx) this.build(new AudioContext());
      this.mute(this.muted);
      void this.ctx?.resume().catch(() => undefined);
    } catch {
      this.ctx = null; // 音が出せない端末でも、走りは続ける
    }
  }
  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    this.out = ctx.createGain();
    // 重なって割れないように、最後に大きさをそろえる
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -10;
    limit.ratio.value = 8;
    this.out.connect(limit).connect(ctx.destination);
    const n = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.wind = this.hum([[380, 0.6]], [0.13], 0.5);
    this.crowd = this.hum(VOWELS, [1.7, 2.3, 3.1], 0.45);
  }
  /** 雑音を音域ごとに通し、ゆっくり揺らす */
  private hum(bands: readonly (readonly [hz: number, q: number])[], sway: number[], depth: number): Hum | null {
    const { ctx, out, noise } = this;
    if (!ctx || !out || !noise) return null;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(out);
    bands.forEach(([hz, q], i) => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      src.playbackRate.value = 1 - i * 0.13;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = hz;
      band.Q.value = q;
      const swell = ctx.createGain();
      swell.gain.value = 1 / (1 + i * 0.7);
      const slow = ctx.createOscillator();
      slow.frequency.value = sway[i];
      const amount = ctx.createGain();
      amount.gain.value = depth * swell.gain.value;
      slow.connect(amount).connect(swell.gain);
      slow.start();
      src.connect(band).connect(swell).connect(gain);
      src.start();
    });
    return { gain, level: 0 };
  }
  private set(hum: Hum | null, level: number): void {
    if (!hum || !this.ctx || Math.abs(level - hum.level) < 0.004) return;
    hum.level = level;
    hum.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.25);
  }

  mute(on: boolean): void {
    this.muted = on;
    if (this.out) this.out.gain.value = on ? 0 : 0.8;
  }
  /** 止めている間は、続く音も止める */
  hush(on: boolean): void {
    const { ctx } = this;
    if (!ctx) return;
    void (on ? ctx.suspend() : ctx.resume()).catch(() => undefined);
  }
  private get live(): boolean {
    return this.ctx !== null && !this.muted && this.ctx.state === 'running';
  }

  /** 毎コマの、レースの様子から鳴らす。リプレイでも同じように働く */
  follow(field: Field): void {
    const own = field.entries[0].state;
    const { t, run } = own;
    // 時間が戻ったら、別のレースかリプレイの始まり
    if (t < this.last - 0.2) this.heard = [];
    const before = this.last;
    this.last = t;
    if (!this.live) return;
    if (before < 0 && t >= 0 && t < 0.3) this.gun();
    const won = sinceWin(field);
    const wonBefore = won - (t - before);
    if (won >= 0 && wonBefore < 0 && t - before < 0.3) this.roar();
    this.steps(field);
    // 町へ近づくほど、ざわめきが大きくなる。1 着が決まると、いちばん沸く
    const near = smooth(TOWN - 150, TOWN + 60, run.x);
    const home = won < 0 ? 0 : 1 - 0.8 * smooth(2, 11, won);
    const gate = t < 0 || run.x < 30 ? 0.07 : 0;
    const joy = Math.min(1, near * (0.3 + 0.35 * smooth(TOWN, 790, run.x)) + 0.5 * home);
    this.set(this.crowd, 0.62 * joy + gate);
    this.set(this.wind, 0.1 + 0.16 * smooth(4, 18, run.v));
    if (joy > 0.2 && this.ctx && this.ctx.currentTime > this.nextCall) {
      this.nextCall = this.ctx.currentTime + (0.18 + Math.random() * 0.9) / joy;
      this.whoop(0.06 + 0.08 * joy);
    }
  }
  /** 走っていないときは、続く音を消す */
  rest(): void {
    this.set(this.crowd, 0);
    this.set(this.wind, 0);
  }

  /** 新しく着いた蹄の分だけ鳴らす。追う拍に当たる一歩は強く低く響かせる */
  private steps(field: Field): void {
    const own = field.entries[0].state;
    this.fresh(own, 0, (p) => {
      const b = beatAt(own.run);
      const strong = p.leg === 3 && own.run.v > 6.5 && Math.abs(b - Math.round(b)) < 0.2;
      this.thud(strong ? 1 : 0.34, strong ? 78 : 118 + p.leg * 7);
    });
    const others = field.entries.slice(1).map((e, i) => {
      const [dx, dy] = [e.state.run.x - own.run.x, e.state.run.y - own.run.y];
      return { s: e.state, i: i + 1, dy, far: Math.hypot(dx, dy) };
    }).sort((a, b) => a.far - b.far).slice(0, NEAR);
    for (const { s, i, dy, far } of others) {
      if (far > 22) continue;
      this.fresh(s, i, (p) => this.clop(0.13 * smooth(24, 2, far) * smooth(0, 8, p.v), Math.max(-0.8, Math.min(0.8, dy / 5)), 520 + 70 * p.leg + 30 * i));
    }
  }
  private fresh({ run }: RaceState, i: number, play: (p: Print) => void): void {
    for (const p of run.prints) {
      if (p.t <= (this.heard[i] ?? -1)) continue;
      this.heard[i] = p.t;
      if (run.t - p.t < 0.1) play(p);
    }
  }

  /** だんだん小さくなる音の出口 */
  private fade(level: number, long: number, at = 0, attack = 0): { to: GainNode; t: number } | null {
    const { ctx, out } = this;
    if (!ctx || !out) return null;
    const t = ctx.currentTime + at;
    const to = ctx.createGain();
    to.gain.setValueAtTime(attack > 0 ? 0.0001 : level, t);
    if (attack > 0) to.gain.exponentialRampToValueAtTime(level, t + attack);
    to.gain.exponentialRampToValueAtTime(0.001 * Math.min(1, level), t + long);
    to.connect(out);
    return { to, t };
  }
  private hiss(to: AudioNode, t: number, long: number, type: BiquadFilterType, hz: number, q = 0.7): void {
    const { ctx, noise } = this;
    if (!ctx || !noise) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    src.connect(f).connect(to);
    src.start(t, Math.random() * 1.5, long);
  }
  private tone(to: AudioNode, t: number, long: number, type: OscillatorType, from: number, end: number): void {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(end, t + long * 0.8);
    o.connect(to);
    o.start(t);
    o.stop(t + long);
  }
  private thud(level: number, pitch: number): void {
    const v = this.fade(level * 0.75, 0.13);
    if (!v) return;
    this.tone(v.to, v.t, 0.14, 'sine', pitch * 1.7, pitch * 0.6);
    const dust = this.fade(level * 0.42, 0.07);
    if (dust) this.hiss(dust.to, dust.t, 0.08, 'lowpass', 500 + 700 * level);
  }
  private clop(level: number, pan: number, hz: number): void {
    const v = level > 0.008 && this.ctx ? this.fade(level, 0.06) : null;
    if (!v || !this.ctx || !this.out) return;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      v.to.disconnect();
      v.to.connect(p).connect(this.out);
    }
    this.hiss(v.to, v.t, 0.07, 'bandpass', hz, 1.1);
  }

  /** 号砲。乾いた破裂音と、荒野に返るこだま */
  private gun(): void {
    for (const [at, level, hz] of [[0, 0.95, 5200], [0.34, 0.16, 1400], [0.71, 0.07, 900]]) {
      const v = this.fade(level, at === 0 ? 0.32 : 0.5, at);
      if (v) this.hiss(v.to, v.t, 0.5, 'lowpass', hz);
    }
    const body = this.fade(0.6, 0.2);
    if (body) this.tone(body.to, body.t, 0.2, 'triangle', 210, 48);
  }
  /** 1 着が決まったときの、どよめき */
  private roar(): void {
    for (const [hz, level] of [[700, 0.6], [1500, 0.34]]) {
      const v = this.fade(level, 3.2, 0, 0.35);
      if (v) this.hiss(v.to, v.t, 1.9, 'bandpass', hz, 0.9);
    }
    for (let i = 0; i < 7; i++) this.whoop(0.12, Math.random() * 1.6);
  }
  /** 見物人の掛け声。高さの滑る声を、口の形にあたる音域に通す */
  private whoop(level: number, at = 0): void {
    const { ctx } = this;
    const long = 0.28 + Math.random() * 0.4;
    const v = this.fade(level, long, at, 0.05);
    if (!ctx || !v) return;
    const base = 190 + Math.random() * 230;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base, v.t);
    o.frequency.linearRampToValueAtTime(base * (1.35 + Math.random() * 0.5), v.t + long * 0.45);
    o.frequency.linearRampToValueAtTime(base * 0.9, v.t + long);
    for (const [hz, q] of [[650 + Math.random() * 250, 5], [1250 + Math.random() * 500, 7]]) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = hz;
      f.Q.value = q;
      o.connect(f).connect(v.to);
    }
    o.start(v.t);
    o.stop(v.t + long);
  }

  /** 着順を告げるときの、弦をはじく短い曲。勝ったときは長い */
  tune(win: boolean): void {
    if (!this.live) return;
    const notes: [beat: number, note: number, level: number][] = [];
    const roll = (at: number, chord: number[]) => [0, 2, 1, 3, 2, 1, 3, 2].forEach((k, i) => notes.push([at + i * 0.5, chord[k], i % 4 ? 0.13 : 0.2]));
    const [G, C, D] = [[43, 59, 62, 67], [48, 60, 64, 67], [50, 57, 62, 66]];
    (win ? [G, C, G, D, G, C, D, G] : [G, C, D, G]).forEach((c, i) => roll(i * 4, c));
    const lead = win ? [71, 74, 76, 74, 71, 67, 69, 71, 74, 79, 76, 74, 71, 69, 67, 67] : [74, 71, 69, 67, 69, 71, 67, 67];
    lead.forEach((n, i) => notes.push([i * 2, n, 0.2]));
    const end = win ? 32 : 16;
    for (const n of [43, 59, 62, 67, 71]) notes.push([end + (n - 43) * 0.008, n, 0.2]);
    for (const [beat, note, level] of notes) this.pluck(note, 0.35 + beat * 0.155, level);
  }
  /** はじいた弦。短い雑音を、弦の長さの分だけ遅らせて何度も返す */
  private pluck(note: number, at: number, level: number): void {
    const { ctx, out } = this;
    if (!ctx || !out) return;
    let b = this.plucked.get(note);
    if (!b) {
      const rate = ctx.sampleRate;
      const long = Math.round(rate / (440 * 2 ** ((note - 69) / 12)));
      b = ctx.createBuffer(1, Math.floor(rate * 0.9), rate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = i < long ? Math.random() * 2 - 1 : 0.4965 * (d[i - long] + d[i - long + 1]);
      this.plucked.set(note, b);
    }
    const src = ctx.createBufferSource();
    src.buffer = b;
    const v = this.fade(level, 0.85, at);
    if (!v) return;
    src.connect(v.to);
    src.start(v.t);
  }

  dispose(): void {
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}
