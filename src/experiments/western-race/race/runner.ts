/** 画面の時間とレースの刻みをつなぐ。操作を受け取り、レースを進めて、姿勢を返す */
import { advance } from '../motion/gait';
import { poseHorse } from '../motion/horse';
import type { Snapshot } from '../motion/lab';
import { poseRider } from '../motion/rider';
import { riderOf } from '../riders';
import { actField, lineUp, stepField } from './field';
import type { Field, FieldPlan } from './field';
import { moodOf } from './pair';
import type { Pair } from './pair';
import { STEP, beatAt, progress } from './race';
import type { Act, Hit, Hold, RaceState } from './race';

/** 操作の記録。tick 刻み目の直前に受け取ったもの。種と合わせると、同じレースを再現できる */
export type Input = { tick: number } & ({ act: Act } | { hold: Hold });
export interface Tape { plan: FieldPlan; inputs: Input[] }
/** 途中の控え。field は tick 刻み目を進める直前の姿で、hold はそのとき押していた操作 */
export interface Mark { tick: number; field: Field; hold: Hold }
/** 効いた操作の覚え書き。ゴールの後のふり返り（review.ts）で使う。at は鼻先の位置 */
export type Press = { at: number } & (
  | { kind: 'push'; hit: Hit; error: number; /** 押したときの拍。整数ならぴったり */ beat: number }
  | { kind: 'spur' }
  | { kind: 'rein'; on: boolean }
);
/** 控えをとる間隔（刻み）。0.5 秒ごと */
export const EVERY = 60;

export class Runner {
  /** 人が乗る組 */
  pair: Pair;
  /** 人が乗る馬の、調整の仕上がり 0..1。8 頭のレースだけに効く */
  form: number;
  field: Field;
  tape: Tape;
  /** 控え。状態は書き換えないので、そのまま持っておける */
  marks: Mark[] = [];
  presses: Press[] = [];
  private hold: Hold = { steer: 0, rein: false };
  private rest = 0;
  private tick = 0;

  constructor(pair: Pair, seed: number, form = 0) {
    this.pair = pair;
    this.form = form;
    this.tape = { plan: { seed, player: pair, form }, inputs: [] };
    this.field = lineUp(this.tape.plan);
  }
  /** 人が乗る馬の状態 */
  get state(): RaceState {
    return this.field.entries[0].state;
  }
  /** 新しいレースを用意する。solo なら 1 頭だけで走る */
  restart(seed: number, solo = false): void {
    this.tape = { plan: { seed, player: this.pair, solo, form: this.form }, inputs: [] };
    this.field = lineUp(this.tape.plan);
    this.marks = [];
    this.presses = [];
    this.rest = 0;
    this.tick = 0;
    this.hold = { steer: 0, rein: false };
  }
  release(): void {
    this.grip({ steer: 0, rein: false });
  }
  /** 組を変えて、同じ種で並び直す。路面も自分の位置も変わらない */
  choose(pair: Pair, form = 0): void {
    this.pair = pair;
    this.form = form;
    this.restart(this.tape.plan.seed);
  }
  /** 進路。-1 が左いっぱい、1 が右いっぱい */
  steer(v: number): void {
    this.grip({ ...this.hold, steer: v });
  }
  /** 手綱を引いて抑える */
  rein(on: boolean): void {
    this.grip({ ...this.hold, rein: on });
  }
  private grip(hold: Hold): void {
    if (hold.steer === this.hold.steer && hold.rein === this.hold.rein) return;
    if (hold.rein !== this.hold.rein && this.state.finish === null) this.presses.push({ kind: 'rein', at: progress(this.state), on: hold.rein });
    this.hold = hold;
    this.tape.inputs.push({ tick: this.tick, hold });
  }
  act(a: Act): void {
    this.tape.inputs.push({ tick: this.tick, act: a });
    const before = this.state;
    this.field = actField(this.field, a);
    const after = this.state;
    if (after === before) return;
    const at = progress(before);
    if (a === 'spur') this.presses.push({ kind: 'spur', at });
    else if (after.tap) this.presses.push({ kind: 'push', at, hit: after.tap.hit, error: after.tap.error, beat: beatAt(before.run) });
  }
  /** 号砲の前に、その場で待つ。かかり気味の馬は首を上げ下げする */
  wait(dt: number): void {
    const entries = this.field.entries.map((e) => {
      const { run } = e.state;
      const mood = Math.max(0, moodOf(e) - 1) * 0.5 * Math.sin(run.t * 3.1 + 1.7 * Math.sin(run.t * 0.9));
      return { ...e, state: { ...e.state, run: advance(run, dt, 0, { turn: 0, mood }) } };
    });
    this.field = { ...this.field, entries };
  }
  advance(dt: number): void {
    this.rest += dt;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      if (this.tick % EVERY === 0) this.marks.push({ tick: this.tick, field: this.field, hold: this.hold });
      this.field = stepField(this.field, this.hold);
      this.tick++;
    }
  }
  snapshot(): Snapshot {
    return snapshotOf(this.field);
  }
}
/** 先頭の馬と騎手の姿勢 */
export function snapshotOf({ entries: [{ jockey, state: { run } }] }: Field): Snapshot {
  const horse = poseHorse(run);
  return { state: run, horse, rider: poseRider(riderOf(jockey.id).build, run, horse, poseHorse(run, true)) };
}

/** 記録から、同じレースをもう一度走らせる。each は 1 刻みごとの途中経過 */
export function replay({ plan, inputs }: Tape, ticks: number, each: (f: Field) => void = () => {}): Field {
  let field = lineUp(plan);
  let hold: Hold = { steer: 0, rein: false };
  let next = 0;
  for (let tick = 0; tick < ticks; tick++) {
    for (; next < inputs.length && inputs[next].tick <= tick; next++) {
      const input = inputs[next];
      if ('act' in input) field = actField(field, input.act); else hold = input.hold;
    }
    field = stepField(field, hold);
    each(field);
  }
  return field;
}
