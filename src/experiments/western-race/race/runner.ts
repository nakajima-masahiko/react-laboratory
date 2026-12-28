/** 画面の時間とレースの刻みをつなぐ。操作を受け取り、レースを進めて、姿勢を返す */
import { advance } from '../motion/gait';
import { poseHorse } from '../motion/horse';
import type { Snapshot } from '../motion/lab';
import { poseRider } from '../motion/rider';
import type { Rider } from '../riders';
import { STEP, act, gateIn, step } from './race';
import type { Act, Hold, RaceState } from './race';

export class Runner {
  state: RaceState = gateIn();
  rider: Rider;
  private readonly hold: Hold = { steer: 0, rein: false };
  private rest = 0;

  constructor(rider: Rider) {
    this.rider = rider;
  }
  restart(): void {
    this.state = gateIn();
    this.rest = 0;
    this.release();
  }
  release(): void {
    this.hold.steer = 0;
    this.hold.rein = false;
  }
  ride(rider: Rider): void {
    this.rider = rider;
  }
  /** 進路。-1 が左いっぱい、1 が右いっぱい */
  steer(v: number): void {
    this.hold.steer = v;
  }
  /** 手綱を引いて抑える */
  rein(on: boolean): void {
    this.hold.rein = on;
  }
  act(a: Act): void {
    this.state = act(this.state, a);
  }
  /** 号砲の前に、その場で待つ */
  wait(dt: number): void {
    this.state = { ...this.state, run: advance(this.state.run, dt, 0) };
  }
  advance(dt: number): void {
    this.rest += dt;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.state = step(this.state, this.hold);
    }
  }
  snapshot(): Snapshot {
    const state = this.state.run;
    const horse = poseHorse(state);
    return { state, horse, rider: poseRider(this.rider.build, state, horse, poseHorse(state, true)) };
  }
}
