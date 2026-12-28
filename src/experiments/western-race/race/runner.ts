/** 画面の時間とレースの刻みをつなぐ。操作を受け取り、レースを進めて、姿勢を返す */
import { advance } from '../motion/gait';
import { poseHorse } from '../motion/horse';
import type { Snapshot } from '../motion/lab';
import { poseRider } from '../motion/rider';
import type { Rider } from '../riders';
import { actField, lineUp, stepField } from './field';
import type { Field, FieldPlan } from './field';
import { RED_MESA } from './horses';
import { STEP } from './race';
import type { Act, Hold, RaceState } from './race';

/** 操作の記録。tick 刻み目の直前に受け取ったもの。種と合わせると、同じレースを再現できる */
export type Input = { tick: number } & ({ act: Act } | { hold: Hold });
export interface Tape { plan: FieldPlan; inputs: Input[] }

export class Runner {
  field: Field;
  rider: Rider;
  tape: Tape;
  private hold: Hold = { steer: 0, rein: false };
  private rest = 0;
  private tick = 0;

  constructor(rider: Rider, seed: number) {
    this.rider = rider;
    this.tape = { plan: { seed, player: RED_MESA }, inputs: [] };
    this.field = lineUp(this.tape.plan);
  }
  /** 人が乗る馬の状態 */
  get state(): RaceState {
    return this.field.entries[0].state;
  }
  /** 新しいレースを用意する。solo なら 1 頭だけで走る */
  restart(seed: number, solo = false): void {
    this.tape = { plan: { seed, player: RED_MESA, solo }, inputs: [] };
    this.field = lineUp(this.tape.plan);
    this.rest = 0;
    this.tick = 0;
    this.hold = { steer: 0, rein: false };
  }
  release(): void {
    this.grip({ steer: 0, rein: false });
  }
  ride(rider: Rider): void {
    this.rider = rider;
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
    this.hold = hold;
    this.tape.inputs.push({ tick: this.tick, hold });
  }
  act(a: Act): void {
    this.tape.inputs.push({ tick: this.tick, act: a });
    this.field = actField(this.field, a);
  }
  /** 号砲の前に、その場で待つ */
  wait(dt: number): void {
    const entries = this.field.entries.map((e) => ({ ...e, state: { ...e.state, run: advance(e.state.run, dt, 0) } }));
    this.field = { ...this.field, entries };
  }
  advance(dt: number): void {
    this.rest += dt;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.field = stepField(this.field, this.hold);
      this.tick++;
    }
  }
  snapshot(): Snapshot {
    const state = this.state.run;
    const horse = poseHorse(state);
    return { state, horse, rider: poseRider(this.rider.build, state, horse, poseHorse(state, true)) };
  }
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
