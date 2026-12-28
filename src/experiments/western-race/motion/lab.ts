/** 走りの観察。時間を進め、コマを取っておき、つなぎ目のずれを測る。描画には依存しない */
import type { Rider } from '../riders';
import { advance, settled } from './gait';
import type { RunState } from './gait';
import { jointGap, poseHorse, toeOnGround } from './horse';
import type { HorsePose } from './horse';
import { measure, poseRider, reinLength } from './rider';
import type { RiderPose } from './rider';
import type { Vec3 } from './vec';

/** 1 コマの長さ */
export const FRAME = 1 / 60;
const KEEP = 900;
/** ずれの、直近の最大を見る長さ（秒） */
const WINDOW = 2;

export interface Drift {
  /** 着いてから離れるまでに蹄が地面を動いた長さ（m） */
  hoof: number;
  seat: number; foot: number; hand: number;
  /** 馬の脚の関節の外れ */
  joint: number;
}
const NONE: Drift = { hoof: 0, seat: 0, foot: 0, hand: 0, joint: 0 };
const worse = (a: Drift, b: Drift): Drift => ({
  hoof: Math.max(a.hoof, b.hoof), seat: Math.max(a.seat, b.seat), foot: Math.max(a.foot, b.foot),
  hand: Math.max(a.hand, b.hand), joint: Math.max(a.joint, b.joint),
});

export interface Snapshot { state: RunState; horse: HorsePose; rider: RiderPose }

export class Lab {
  state: RunState;
  target: number;
  rider: Rider;
  private past: RunState[] = [];
  private seen: { t: number; drift: Drift }[] = [];
  /** 着いた瞬間の蹄先の位置 */
  private landed: (Vec3 | null)[] = [null, null, null, null];

  constructor(rider: Rider, speed: number) {
    this.rider = rider;
    this.target = speed;
    this.state = settled(speed);
  }

  ride(rider: Rider): void {
    this.rider = rider;
  }
  aim(speed: number): void {
    this.target = speed;
  }

  advance(dt: number): void {
    if (dt <= 0) return;
    this.past.push(this.state);
    if (this.past.length > KEEP) this.past.splice(0, this.past.length - KEEP);
    this.state = advance(this.state, dt, this.target);
  }
  next(): void {
    this.advance(FRAME);
  }
  /** 1 コマ戻す。取っておいたコマが尽きたら止まる */
  back(): boolean {
    const until = this.state.t - FRAME + 1e-6;
    let found = false;
    while (this.past.length > 0 && this.state.t > until) {
      this.state = this.past.pop() ?? this.state;
      found = true;
    }
    if (found) this.landed = [null, null, null, null];
    return found;
  }

  snapshot(): Snapshot {
    const { state, rider } = this;
    const horse = poseHorse(state);
    return { state, horse, rider: poseRider(rider.build, state, horse, poseHorse(state, true)) };
  }

  /** 描いた姿勢から逆にずれを測り、直近の最大を返す */
  drift({ state, horse, rider }: Snapshot): Drift {
    let hoof = 0;
    let joint = 0;
    horse.legs.forEach((leg, i) => {
      joint = Math.max(joint, jointGap(leg, i));
      if (!leg.planted) { this.landed[i] = null; return; }
      const toe = toeOnGround(state, leg);
      const first = this.landed[i];
      // 蹄先は地面から離れてもいけないので、高さも含めて比べる
      if (first) hoof = Math.max(hoof, Math.hypot(toe[0] - first[0], toe[1] - first[1], toe[2] - first[2]));
      else this.landed[i] = toe;
    });
    const calm = poseHorse(state, true);
    const { build } = this.rider;
    const now = { hoof, joint, ...measure(build, horse, rider, reinLength(build, state, calm)) };
    this.seen = [...this.seen.filter((s) => s.t <= state.t && s.t > state.t - WINDOW), { t: state.t, drift: now }];
    return this.seen.reduce((a, s) => worse(a, s.drift), NONE);
  }
}
