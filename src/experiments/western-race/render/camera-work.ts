/** レースのカメラ。走っている間の 2 つの視点、リプレイの 4 つの場面、判定人を映す場面 */
import * as THREE from 'three';
import type { Snapshot } from '../motion/lab';
import { at, mix, place, smooth } from '../motion/vec';
import { LENGTH, halfWidth } from '../race/course';
import type { RaceState } from '../race/race';
import type { ShotId } from '../race/rerun';
import { STARTER_AT } from './officials';
import type { RaceView } from './race-scene';
import { STAND } from './town';

/** コースの上の場所: 道の中央から右、高さ、スタートからの距離 */
type Spot = readonly [x: number, y: number, s: number];

export class CameraWork {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly view: RaceView;
  private readonly cam = { yaw: 0.62, far: 5.4, up: 1.7, look: 0, fov: 34, bob: 1.9, side: 0, low: 0 };
  private readonly P = new THREE.Vector3();
  private readonly T = new THREE.Vector3();
  /** 固定した場面での、カメラの場所（コースの上） */
  private at: Spot = [0, 0, 0];
  private aim: Spot = [0, 0, 0];
  /** 並走する場面で、馬のどちら側を走るか。場面の途中では変えない */
  private shot: ShotId | null = null;
  private flank = 1;

  constructor(camera: THREE.PerspectiveCamera, view: RaceView) {
    this.camera = camera;
    this.view = view;
  }

  /** 馬の後ろから追う視点。走る前と後は、同じ輪の上を斜め前へ回る */
  chase(s: RaceState, dt: number): void {
    const { cam, camera, view, P, T } = this;
    const { run } = s;
    const after = s.finish === null ? 0 : s.t - s.finish;
    const menu = view.mode === 'menu';
    // 札に隠れない広さに合わせて引く
    const free = (camera.aspect * (1 - cam.side)) / (1 - cam.low);
    const tall = Math.max(1, 1.15 / (menu ? free : camera.aspect)) / (menu ? 1 - cam.low : 1);
    const fast = smooth(9, 18, run.v);
    // yaw 0 が真正面、π が真後ろ
    const yaw = menu ? 0.72 : after > 0.7 ? Math.PI - 0.24 - 1.75 * smooth(0.7, 6, after) : Math.PI - 0.24;
    const far = (menu ? 6.6 : after > 0.7 ? mix(7.4, 6.4, smooth(0.7, 5, after)) : 7.1 + 0.7 * fast) * tall;
    const up = menu ? 1.65 : after > 0.7 ? mix(3, 2.2, smooth(0.7, 5, after)) : 3;
    const k = 1 - Math.exp(-dt * (menu || s.t < 0.4 ? 2.2 : 3.5));
    cam.yaw += (yaw - cam.yaw) * k;
    cam.far += (far - cam.far) * k;
    cam.up += (up - cam.up) * k;
    cam.fov += ((menu ? 36 : 44 + 8 * fast) - cam.fov) * k;
    cam.side += ((menu ? view.coverSide : 0) - cam.side) * k;
    cam.low += ((menu ? view.coverBottom : 0) - cam.low) * k;
    cam.look += (run.heading * 0.55 - cam.look) * k;
    const a = cam.yaw - cam.look;
    P.set(Math.sin(a) * cam.far, cam.up * mix(1, tall, 0.5), -Math.cos(a) * cam.far);
    // 町では、店の柱の内側に収める
    const wall = halfWidth(run.x) + 0.1;
    P.x = Math.min(wall - run.y, Math.max(-wall - run.y, P.x));
    // 後ろから見るときは、行く手が見えるように馬を画面の下寄りに置く
    const ahead = smooth(1.6, 2.7, cam.yaw);
    T.set(Math.sin(cam.look) * 3.4 * ahead, mix(menu ? 0.8 : 1.2, 1.55, ahead), -3.4 * ahead * Math.cos(cam.look));
    camera.position.copy(P);
    camera.fov = cam.fov;
    camera.near = 0.25;
    camera.lookAt(T);
  }

  /** 騎手の目。頭の細かい揺れは半分ほどに抑える */
  eyes(snap: Snapshot, dt: number): void {
    const { cam, camera, P, T } = this;
    const { heading, v } = snap.state;
    const eye = place(snap.rider.head, at(0.1, 0.1));
    cam.bob += (eye[1] - cam.bob) * (1 - Math.exp(-dt * 9));
    camera.position.set(eye[0], cam.bob, eye[2]).applyAxisAngle(camera.up.set(0, 1, 0), -heading);
    T.set(Math.sin(heading * 0.8) * 10, cam.bob - 2.2, -10 * Math.cos(heading * 0.8)).add(P.set(camera.position.x, 0, camera.position.z));
    camera.fov = mix(60, 68, smooth(9, 18, v)) * Math.min(1.25, Math.max(1, 1.1 / camera.aspect));
    camera.near = 0.06;
    camera.lookAt(T);
  }

  /** リプレイの場面。side は、合図の人が立つ側 */
  replay(shot: ShotId, { run }: RaceState, side: number): void {
    const { aspect } = this.camera;
    if (shot !== this.shot) {
      this.shot = shot;
      // 夕日の当たる右から見る。馬が右の端にいるときは、柵や店の柱が近すぎるので左から見る
      this.flank = run.y > (shot === 'street' ? 0.4 : 2.5) ? -1 : 1;
    }
    // half は、far 先で見せたい横の広さの半分。縦長の画面では画角を広げ、横は少し切って馬を大きく見せる
    const tight = aspect < 1 ? 0.78 : 1;
    const wide = (half: number, far: number) => Math.min(70, (Math.atan((half * tight) / far / Math.min(1.5, aspect)) * 360) / Math.PI);
    if (shot === 'start') {
      this.fix(run, [side * (STARTER_AT.x + 1.7), 2.3, STARTER_AT.s + 5.2], [side * 5.2, 1.5, 2], wide(5.4, 9));
    } else if (shot === 'side') {
      // 柵の外を並走する
      const x = this.flank * (halfWidth(run.x) + 2.1);
      this.fix(run, [x, 1.75, run.x + 0.4], [run.y, 1.25, run.x + 0.4], wide(4.6, Math.abs(x - run.y)));
    } else if (shot === 'street') {
      const x = 5.5 * this.flank;
      this.fix(run, [x, 2.75, run.x + 6.8], [run.y * 0.8, 1.35, run.x + 0.6], wide(4.6, 8));
    } else this.fix(run, [0.6, 3.3, LENGTH + 15.5], [0, 1.9, LENGTH - 6], wide(5.4, 15.5));
  }
  /** 判定台の前から、判定人を見上げる。since は映し始めてからの秒 */
  judge({ run }: RaceState, since: number): void {
    const near = mix(1, 0.86, smooth(0, 7, since));
    const tall = Math.max(1, 0.9 / this.camera.aspect);
    this.fix(run, [STAND.x + 5.3 * near * tall, STAND.y + 1.0, STAND.s - 1.5 * near * tall], [STAND.x, STAND.y + 0.72, STAND.s], 38);
  }
  private fix(run: RaceState['run'], from: Spot, to: Spot, fov: number): void {
    const { camera, T } = this;
    this.at = from;
    this.aim = to;
    camera.position.set(from[0] - run.y, from[1], run.x - from[2]);
    camera.fov = fov;
    camera.near = 0.2;
    camera.lookAt(T.set(to[0] - run.y, to[1], run.x - to[2]));
  }
  /** 固定した場面で、描く範囲と、影の真ん中 */
  get range(): readonly [number, number] {
    const back = this.aim[2] < this.at[2];
    return back ? [this.at[2] - 330, this.at[2] + 30] : [this.at[2] - 60, this.at[2] + 330];
  }
  get focus(): Spot {
    return this.aim;
  }
  /** 選ぶ画面では、札に隠れない所の真ん中に馬を置く */
  frame(w: number, h: number, own: boolean): void {
    const { cam, camera } = this;
    const free = this.view.mode !== 'replay' && this.view.mode !== 'judge';
    if (free && !own && cam.side + cam.low > 0.002) camera.setViewOffset(w, h, (w * cam.side) / 2, (h * cam.low) / 2, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
}
