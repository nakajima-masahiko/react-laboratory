/** ゴールの後に見るリプレイ。控えと操作の記録から、同じレースの見どころだけをもう一度走らせる */
import type { Snapshot } from '../motion/lab';
import { LENGTH } from './course';
import { actField, stepField } from './field';
import type { Field } from './field';
import { STEP, progress } from './race';
import type { Hold } from './race';
import { snapshotOf } from './runner';
import type { Input, Mark } from './runner';

export type ShotId = 'start' | 'side' | 'street' | 'finish';
export interface Shot {
  id: ShotId;
  title: string;
  /** 始まりの控えか、それより後か */
  from: (f: Field) => boolean;
  over: (f: Field) => boolean;
}
const own = (f: Field) => f.entries[0].state;
/** いちばん前の馬の鼻先 */
const front = (f: Field): number => Math.max(...f.entries.map((e) => progress(e.state)));
/** 1 着の馬がゴールしてからの秒。まだなら負 */
export function sinceWin(f: Field): number {
  let first = Infinity;
  for (const { state } of f.entries) if (state.finish !== null) first = Math.min(first, state.finish);
  return first === Infinity ? -1 : own(f).t - first;
}
export const SHOTS: readonly Shot[] = [
  { id: 'start', title: '号砲', from: (f) => own(f).t >= -1.01, over: (f) => own(f).t > 3.6 },
  { id: 'side', title: '牧場・真横から', from: (f) => progress(own(f)) > 330, over: (f) => progress(own(f)) > 415 },
  { id: 'street', title: '大通り・並走', from: (f) => progress(own(f)) > 628, over: (f) => progress(own(f)) > LENGTH - 45 },
  { id: 'finish', title: 'ゴール・正面から', from: (f) => front(f) > LENGTH - 36, over: (f) => { const s = own(f); return s.finish !== null && s.t - s.finish > 1; } },
];
/** 時間の速さ。だれかがゴールする前後だけ、半分の速さにする */
export function rateOf(shot: ShotId, f: Field): number {
  if (shot !== 'finish') return 1;
  const near = (s: number) => s > LENGTH - 14 && s < LENGTH + 5;
  return near(progress(own(f))) || near(front(f)) ? 0.5 : 1;
}

export class Rerun {
  field: Field;
  shot = 0;
  done = false;
  private readonly marks: readonly Mark[];
  private readonly inputs: readonly Input[];
  private hold: Hold;
  private tick = 0;
  private next = 0;
  private rest = 0;

  constructor(marks: readonly Mark[], inputs: readonly Input[]) {
    this.marks = marks;
    this.inputs = inputs;
    this.field = marks[0].field;
    this.hold = marks[0].hold;
    this.enter(0);
  }
  get id(): ShotId {
    return SHOTS[this.shot].id;
  }
  private enter(shot: number): void {
    this.shot = shot;
    const mark = this.marks.find((m) => SHOTS[shot].from(m.field)) ?? this.marks[this.marks.length - 1];
    this.field = mark.field;
    this.hold = mark.hold;
    this.tick = mark.tick;
    this.rest = 0;
    // 控えの姿には、その刻みまでの操作がもう入っている
    const at = this.inputs.findIndex((i) => i.tick > mark.tick);
    this.next = at < 0 ? this.inputs.length : at;
  }
  /** 次の場面へ。最後なら終わる */
  skip(): void {
    if (this.shot + 1 < SHOTS.length) this.enter(this.shot + 1); else this.done = true;
  }
  advance(dt: number): void {
    if (this.done) return;
    this.rest += dt * rateOf(this.id, this.field);
    // 端数で刻みを取りこぼすと、半分の速さのときにカクつく
    while (this.rest >= STEP - 1e-6) {
      this.rest -= STEP;
      this.step();
    }
    if (SHOTS[this.shot].over(this.field)) this.skip();
  }
  private step(): void {
    for (; this.next < this.inputs.length && this.inputs[this.next].tick <= this.tick; this.next++) {
      const input = this.inputs[this.next];
      if ('act' in input) this.field = actField(this.field, input.act); else this.hold = input.hold;
    }
    this.field = stepField(this.field, this.hold);
    this.tick++;
  }
  snapshot(): Snapshot {
    return snapshotOf(this.field);
  }
}
