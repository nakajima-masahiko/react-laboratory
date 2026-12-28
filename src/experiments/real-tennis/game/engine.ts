/** 試合の進行。描画にも DOM にも依存せず、1/120 秒の固定刻みで進む */
import type { Vec3 } from '../motion/types';
import { timeAtIndex } from '../motion/skeleton';
import { STEP, predictPath, solveShot, spinVector, stepBall } from './ball';
import type { BallState, PathPoint } from './ball';
import type { MotionSet } from './contact';
import { COURT, inServiceBox, inSingles } from './court';
import { REACH, createFighter, moveFighter, runTo, rushed } from './fighter';
import type { Fighter, HitPlan, ShotType, Swing } from './fighter';
import { Habits, STYLES, chooseShot } from './rival';
import type { RivalStyle } from './rival';
import { groundSide, groundStrokes, offsetFor, planHit } from './plan';
import { Score, other } from './score';
import type { Side } from './score';
import { tossStart } from './toss';

export type Difficulty = 'easy' | 'normal' | 'hard';
export type Phase = 'title' | 'serve' | 'toss' | 'rally' | 'between' | 'over' | 'paused';
export type Mode = 'match' | 'practice';

export interface TennisInput {
  /** -1..1。右が +x、奥（ネット方向）が +y */
  x: number;
  y: number;
}

export type GameEvent =
  | { type: 'hit'; side: Side; speed: number; shot: ShotType | 'serve'; quality: number; timing: number; auto?: boolean; power?: number;
      /** 打点。描画と音で、当たった場所と手応えを見せる */
      at: Vec3;
      /** ぴったりの時機だった */
      just?: boolean;
      /** 何本目の打球か */
      rally: number }
  | { type: 'bounce'; x: number; z: number; speed: number }
  /** かんたん操作の合図の拍。left = 0 が打つ瞬間 */
  | { type: 'beat'; left: number }
  | { type: 'net' }
  | { type: 'miss'; side: Side }
  | { type: 'call'; text: string; tone: 'good' | 'bad' | 'plain' }
  | { type: 'point'; side: Side; /** 会場が沸く度合い 0..1 */ excite: number }
  | { type: 'over'; winner: Side };

interface Level {
  speed: number; react: number; quality: number; spread: number; power: number; aim: number; serve: number;
  /** かんたん操作の打球の乱れやすさ。[押したとき, 押さずに自動で返したとき] */
  simple: [number, number];
  /** かんたん操作で、押す瞬間を過ぎてから当たるまでの試合時計の速さ。小さいほど待ってくれる */
  hold: number;
  /** 選手が自動で走る速さ */
  legs: number;
  /** 選手が自動で動き出すまでの秒 */
  reflex: number;
  /** 相手の判断のぶれ。大きいほど、よくない打ち方も選ぶ */
  doubt: number;
  /** 配球の癖を読む力 0..1 */
  read: number;
}
const LEVELS: Record<Difficulty, Level> = {
  easy: { speed: 4.1, react: 0.4, quality: 0.5, spread: 0.24, power: 0.76, aim: 0.25, serve: 0.72, simple: [0.55, 1.15], hold: 0.25, legs: 6.4, reflex: 0.12, doubt: 1.6, read: 0.2 },
  normal: { speed: 4.6, react: 0.3, quality: 0.78, spread: 0.17, power: 0.9, aim: 0.55, serve: 0.86, simple: [0.85, 1.9], hold: 0.3, legs: 6, reflex: 0.16, doubt: 0.7, read: 0.6 },
  hard: { speed: 5.3, react: 0.2, quality: 0.92, spread: 0.1, power: 1.04, aim: 0.8, serve: 0.98, simple: [1, 2.4], hold: 0.36, legs: 5.5, reflex: 0.2, doubt: 0.4, read: 1 },
};

/** インパクトのこの秒数前に押すとちょうどよい */
export const IDEAL_LEAD = 0.38;
/** かんたん操作で、インパクトのこの秒数前に押すとちょうどよい。球が体に届く直前 */
export const SIMPLE_LEAD = 0.14;
/** 合図が始まってから、ちょうどよい瞬間までの試合時計の秒。この間は速さを変えず、次を予測できるようにする */
export const CUE_SPAN = 0.72;
/** 合図の間の、実時間に対する試合時計の速さ */
const CUE_PACE = 0.6;
/** 等間隔の拍。ちょうどよい瞬間までの試合時計の秒で、最後の 0 が打つ瞬間 */
const BEATS = [0.48, 0.24, 0];
/** PERFECT になる範囲（実時間の秒、早い側と遅い側）。合図を見てから押す人のために遅い側を広くする */
export const PERFECT_RANGE = [-0.13, 0.36] as const;
/** PERFECT の中でも、輪が重なる瞬間にどれだけ近かったか 0..1。うまい人への上乗せで、外しても損はしない */
export const sharpness = (timing: number): number => Math.max(0, 1 - Math.abs(timing - 0.06) / 0.16);
/** これより遅いと振り遅れ */
export const LAST_LEAD = 0.12;
/** これより前は受け付けない */
export const FIRST_LEAD = 1.15;

export interface Stats {
  longestRally: number;
  topServe: number;
  topShot: number;
  perfect: number;
  winners: [number, number];
  errors: [number, number];
  aces: [number, number];
  /** あなたの得点の決め手と、その回数 */
  wonBy: Partial<Record<Finish, number>>;
}
/** 得点の決め手。どんな組み立てが効いたかを伝える */
export type Finish = '逆を突いた' | 'ドロップが決まった' | 'ロブで抜いた' | 'パッシング' | 'コースを突いた' | '走らせて崩した';

/** 「遊び方を体験」の段階。freeze は押すまで球を止める。side は押してほしい側 */
export interface LessonStep {
  freeze: boolean; side: -1 | 0 | 1;
  /** ためて打つ操作で、使ってほしい打ち方 */
  shot?: ShotType;
  /** ためが足りないうちは離しても受け付けない */
  charge?: boolean;
  /** バックハンド側へ出す */
  back?: boolean;
}
export const LESSON: LessonStep[] = [
  { freeze: true, side: 0 },
  { freeze: true, side: 1 },
  { freeze: true, side: -1 },
  { freeze: false, side: 0 },
  { freeze: false, side: 0 },
];

/** ためて打つ操作の体験 */
export const SKILL_LESSON: LessonStep[] = [
  { freeze: true, side: 0, shot: 'drive', charge: true },
  { freeze: true, side: 1, shot: 'drive' },
  { freeze: true, side: 0, shot: 'slice', back: true },
  { freeze: true, side: 0, shot: 'drop', back: true },
  { freeze: true, side: 0, shot: 'lob' },
  { freeze: false, side: 0 },
  { freeze: false, side: 0 },
];
/** 力が満タンになるまで押し続ける実時間の秒 */
export const CHARGE_TIME = 0.9;
/** 体験で「ためて」と言うときに求める量 */
export const CHARGE_ENOUGH = 0.6;
/** ためて踏ん張っている間の、走る速さの割合 */
const CHARGE_SPEED = 0.8;

/** 打った後、次へ走り出せるまでの秒 */
export const recovery = (power: number): number => 0.3 + 0.36 * power * power;

/** 打ち方ごとの、ネットから落下点までの距離。ためるほど、ドロップは短く、ロブは深くなる */
export function shotDepth(shot: ShotType, power: number): number {
  return { drive: 9.4, slice: 9.4, drop: 2.7 - 0.7 * power, lob: 10 + 0.6 * power }[shot];
}

export interface StartOptions {
  mode: Mode; difficulty: Difficulty; games: number; assist: boolean;
  /** かんたん操作。走る・構える・振るは自動で、押すと強く狙って打つ */
  simple?: boolean;
  /** かんたん操作の合図のまま、押し続けて力をため、離して打つ。打ち方も選べる */
  skill?: boolean;
  /** 遊び方の体験。練習でだけ使う */
  lesson?: boolean;
  /** 相手のタイプ。強さとは別に選べる */
  style?: RivalStyle;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Tennis {
  phase: Phase = 'title';
  mode: Mode = 'match';
  time = 0;
  ball: BallState = { p: [0, 1, 11], v: [0, 0, 0], w: [0, 0, 0] };
  /** 手に持っている・ボールが見えない間は false */
  ballLive = false;
  fighters: [Fighter, Fighter];
  score = new Score(4);
  difficulty: Difficulty = 'normal';
  style: RivalStyle = 'counter';
  private habits = new Habits();
  assist = true;
  simple = false;
  skill = false;
  /** 体験の何段目か。体験でなければ -1 */
  lesson = -1;
  /** 体験で、押されるのを待って球を止めている */
  frozen = false;
  /** かんたん操作で、次の打球のために押された内容 */
  tap: { aim: TennisInput; quality: number; timing: number; early: boolean; shot: ShotType; power: number } | null = null;
  /** 押し続けて力をためている間の内容。power は 0..1 */
  charge: { shot: ShotType; aim: TennisInput; power: number } | null = null;
  input: TennisInput = { x: 0, y: 0 };
  events: GameEvent[] = [];
  call = '';
  callTone: 'good' | 'bad' | 'plain' = 'plain';
  secondServe = false;
  rally = 0;
  stats: Stats = Tennis.emptyStats();
  /** サーブのインパクト時刻 */
  serveAt = 0;
  tossAt = 0;
  serveSwing: { shot: ShotType; quality: number; timing: number; aim?: TennisInput; power?: number } | null = null;
  private tossed = false;
  private path: PathPoint[] = [];
  private pathStart = 0;
  /** 相手の球がこのまま外れる。押す合図を出さずに見送る */
  letGo = false;
  private lastHitter: Side = 0;
  private bounces = 0;
  private serving = false;
  private wait = 0;
  private aiAim: [number, number] = [0, 0];
  private aiPower = 0;
  /** 選手が最後に打った打ち方 */
  private lastShot: ShotType | 'serve' = 'serve';
  /** 選手が打った瞬間の相手の位置と動き、相手が最後に打った時の苦しさ。決め手の判定に使う */
  private foeAtHit = { x: 0, vx: 0, depth: 12 };
  private foeStrain = 0;
  private aiPress = 0;
  private replan = 0;
  private aimHeld = false;
  private resumeTo: Phase = 'title';
  private seed: number;
  private acc = 0;

  constructor(player: MotionSet, opponent: MotionSet, seed = 7) {
    this.fighters = [createFighter(0, player), createFighter(1, opponent)];
    this.seed = seed;
  }

  static emptyStats(): Stats {
    return { longestRally: 0, topServe: 0, topShot: 0, perfect: 0, winners: [0, 0], errors: [0, 0], aces: [0, 0], wonBy: {} };
  }

  private random(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  private gauss(): number {
    return Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random());
  }

  get server(): Side {
    return this.mode === 'practice' ? 1 : this.score.server;
  }

  /** 選手が次に打つ球の予定（タイミング表示用） */
  get playerPlan() {
    return this.phase === 'rally' && this.lastHitter === 1 ? this.fighters[0].swing ?? this.fighters[0].plan : null;
  }

  start(options: StartOptions): void {
    this.mode = options.mode;
    this.difficulty = options.difficulty;
    this.skill = options.skill ?? false;
    this.simple = this.skill || (options.simple ?? false);
    this.charge = null;
    this.assist = options.assist || this.simple;
    this.lesson = options.lesson && options.mode === 'practice' ? 0 : -1;
    this.frozen = false;
    this.tap = null;
    this.input = { x: 0, y: 0 };
    this.score = new Score(options.games, 0);
    this.stats = Tennis.emptyStats();
    this.style = options.style ?? 'counter';
    this.habits = new Habits();
    this.fighters[0].maxSpeed = this.simple ? LEVELS[options.difficulty].legs : 5.6;
    this.fighters[1].maxSpeed = LEVELS[options.difficulty].speed * STYLES[this.style].legs;
    this.fighters[1].agility = STYLES[this.style].agility;
    this.secondServe = false;
    this.events = [];
    this.setCall('');
    this.setupPoint();
  }

  toTitle(): void {
    this.phase = 'title';
    this.ballLive = false;
    this.fighters.forEach((f) => { f.plan = null; f.swing = null; f.x = 0; f.z = f.sign * 12.4; });
  }

  pause(): void {
    if (this.phase === 'paused' || this.phase === 'title' || this.phase === 'over') return;
    this.resumeTo = this.phase;
    this.charge = null;
    // 倒したままのスティックやキーを、再開の後まで残さない
    this.input = { x: 0, y: 0 };
    this.phase = 'paused';
  }
  resume(): void {
    if (this.phase === 'paused') this.phase = this.resumeTo;
  }

  private setCall(text: string, tone: 'good' | 'bad' | 'plain' = 'plain'): void {
    this.call = text;
    this.callTone = tone;
    if (text) this.events.push({ type: 'call', text, tone });
  }

  private setupPoint(): void {
    this.phase = 'serve';
    this.ballLive = false;
    this.rally = 0;
    this.bounces = 0;
    this.serveSwing = null;
    this.tap = null;
    this.tossed = false;
    const server = this.fighters[this.server];
    const receiver = this.fighters[other(this.server)];
    const right = this.score.deuceSide ? 1 : -1;
    for (const f of this.fighters) { f.plan = null; f.swing = null; f.vx = 0; f.vz = 0; }
    if (this.mode === 'practice') {
      server.x = 0; server.z = server.sign * 11.4;
      receiver.x = 0; receiver.z = receiver.sign * 12.3;
      this.wait = 1.1;
      return;
    }
    server.x = right * 0.75 * server.sign;
    // 打点でラインを踏み越えない位置
    server.z = server.sign * (COURT.halfLength + 0.42);
    receiver.x = right * 3.35 * receiver.sign;
    receiver.z = receiver.sign * 12.9;
    this.wait = this.server === 1 ? 1.5 : 0.25;
  }

  get lessons(): LessonStep[] {
    return this.skill ? SKILL_LESSON : LESSON;
  }
  get lessonStep(): LessonStep | null {
    return this.lesson < 0 ? null : this.lessons[this.lesson] ?? null;
  }
  get lessonDone(): boolean {
    return this.lesson >= this.lessons.length;
  }

  /** ちょうどよい瞬間までの試合時計の秒。過ぎると負。かんたん操作で球を待っている間だけ */
  get cueLeft(): number | null {
    const plan = this.simple && !this.letGo && !this.fighters[0].swing?.done ? this.playerPlan : null;
    return plan && plan.at - SIMPLE_LEAD - this.time - this.lag;
  }
  /** もう打つと決まったか */
  get tapped(): boolean {
    return this.tap !== null && !this.tap.early;
  }
  /** かんたん操作で、いま押すとちょうどよいか */
  get tapNow(): boolean {
    const left = this.cueLeft;
    return left !== null && !this.tapped && left <= 0.03;
  }
  /** 描画用。まだ刻みに満たず、試合時計に入っていない秒 */
  get lag(): number {
    return this.phase === 'paused' || this.frozen ? 0 : this.acc * this.pace;
  }

  /** 実時間に対する試合時計の速さ */
  private get pace(): number {
    if (!this.simple) return 1;
    const plan = this.letGo || this.fighters[0].swing?.done ? null : this.playerPlan;
    const left = plan ? plan.at - SIMPLE_LEAD - this.time : Infinity;
    if (left > CUE_SPAN) return 0.9;
    // 押したらすぐ当てて、押した手応えにする
    if (this.tapped) return 1.5;
    return left > 0 ? CUE_PACE : LEVELS[this.difficulty].hold;
  }

  /** いまから打点までの球の通り道 */
  incoming(count: number): Vec3[] {
    const plan = this.playerPlan;
    if (!plan) return [];
    const path = this.path.filter((p) => this.pathStart + p.t > this.time && this.pathStart + p.t < plan.at);
    return Array.from({ length: Math.min(count, path.length) }, (_, i) => path[Math.floor((i * path.length) / Math.min(count, path.length))].p);
  }

  /** かんたん操作。1 回押すだけでサーブも返球もできる */
  tapAt(aim: TennisInput, shot: ShotType = 'drive', power = 0): void {
    if (this.phase === 'serve' && this.server === 0 && this.wait <= 0) {
      this.toss();
      this.serveSwing = { shot, quality: 0.95, timing: 0, aim, power };
      return;
    }
    const plan = this.playerPlan;
    const left = this.cueLeft;
    if (!plan || left === null || this.tapped) return;
    const step = this.lessonStep;
    if (step?.freeze && (!this.frozen || aim.x * step.side < 0 || (step.side !== 0 && Math.abs(aim.x) < 0.1))) return;
    if (step?.freeze && ((step.shot && step.shot !== shot && this.skill) || (step.charge && power < CHARGE_ENOUGH))) return;
    // 実時間でのずれ。早い = 負
    const timing = -left / (left > 0 ? CUE_PACE : LEVELS[this.difficulty].hold);
    // 早すぎるときは狙いだけ受け取り、もう一度押せるようにする
    const early = timing < -0.7;
    const quality = clamp(1 - Math.max(0, PERFECT_RANGE[0] - timing, timing - PERFECT_RANGE[1]) / 0.9, 0.55, 1);
    // ためて打つときは、離すのが早すぎたらやり直せる
    if (early && this.skill) return;
    this.tap = { aim, shot, power, early, timing, quality: early ? 0.55 : quality };
    this.frozen = false;
  }

  /** 力をため始める */
  hold(shot: ShotType, aim: TennisInput): void {
    // 打ち終わった後は、次の球に向けてため始めてよい
    const waiting = this.phase === 'rally' && this.lastHitter === 1;
    if (!this.skill || (waiting && this.tapped) || this.phase === 'paused') return;
    this.charge = { shot, aim, power: 0 };
    const f = this.fighters[0];
    const side = f.plan && !f.swing ? groundSide(f.plan.stroke) : null;
    if (!f.plan || !side) return;
    // まだ振り始めていなければ、選んだ打ち方の構えに替える。打点と時刻は変えないので、合図は動かない
    const stroke = groundStrokes(f, shot)[side === 'fore' ? 0 : 1];
    const o = offsetFor(f, stroke);
    f.plan = { ...f.plan, stroke, x: f.plan.point[0] - o.x, z: f.plan.point[2] - o.z };
  }
  aimTo(aim: TennisInput): void {
    if (this.charge) this.charge.aim = aim;
  }
  /** 離して打つ */
  letFly(): void {
    const c = this.charge;
    this.charge = null;
    if (c && this.phase !== 'paused') this.tapAt(c.aim, c.shot, c.power);
  }
  cancelCharge(): void {
    this.charge = null;
  }

  /** 決定ボタン。サーブではトス → インパクト、ラリーではスイング */
  press(shot: ShotType): void {
    if (this.simple) {
      this.tapAt({ ...this.input });
      return;
    }
    if (this.phase === 'serve' && this.server === 0 && this.wait <= 0) {
      this.toss();
      return;
    }
    if (this.phase === 'toss' && this.server === 0 && !this.serveSwing) {
      const timing = this.time - (this.serveAt - 0.1);
      if (timing < -0.55) return;
      this.serveSwing = { shot, timing, quality: clamp(1 - Math.max(0, Math.abs(timing) - 0.045) / 0.3, 0, 1) };
      return;
    }
    if (this.phase !== 'rally' || this.lastHitter !== 1) return;
    const f = this.fighters[0];
    if (f.swing) return;
    const plan = this.makePlan(f, shot) ?? f.plan;
    if (!plan) return;
    const lead = plan.at - this.time;
    if (lead > FIRST_LEAD || lead < LAST_LEAD) return;
    const timing = IDEAL_LEAD - lead;
    const quality = clamp(1 - Math.max(0, Math.abs(timing) - 0.05) / (timing < 0 ? 0.75 : 0.3), 0, 1);
    f.swing = { ...plan, shot, quality, timing, done: false, hit: false };
  }

  private makePlan(f: Fighter, shot: ShotType) {
    const mustBounce = this.serving && this.bounces === 0;
    return planHit(f, this.path, this.pathStart, this.time, shot, mustBounce, f.side === 1 ? STYLES[this.style].hurry : undefined);
  }

  private toss(): void {
    const f = this.fighters[this.server];
    this.phase = 'toss';
    this.tossAt = this.time;
    const m = f.motions.serve;
    this.serveAt = this.time - timeAtIndex(m, 0);
    this.tossed = false;
    this.ballLive = true;
    if (this.server === 1) {
      const lv = LEVELS[this.difficulty];
      const quality = clamp(lv.quality + this.gauss() * lv.spread, 0.1, 1);
      this.serveSwing = { shot: this.secondServe ? 'lob' : this.random() < 0.3 ? 'slice' : 'drive', quality, timing: 0 };
    }
  }

  private updateToss(): void {
    const f = this.fighters[this.server];
    const { release, hold } = tossStart(f, this.time - this.serveAt);
    const o = offsetFor(f, 'serve');
    if (!this.tossed) {
      this.ball = { p: hold, v: [0, 0, 0], w: [0, 0, 0] };
      if (this.time - this.serveAt < release) return;
      this.tossed = true;
      const T = -release;
      const target: Vec3 = [f.x + o.x, o.y, f.z + o.z];
      this.ball.v = [
        (target[0] - hold[0]) / T,
        (target[1] - hold[1]) / T + 0.5 * 9.81 * T,
        (target[2] - hold[2]) / T,
      ];
      return;
    }
    const b = this.ball;
    b.p = b.p.map((v, k) => v + b.v[k] * STEP - (k === 1 ? 0.5 * 9.81 * STEP * STEP : 0)) as Vec3;
    b.v[1] -= 9.81 * STEP;
    if (this.serveSwing && this.time >= this.serveAt) this.hitServe();
    else if (this.time > this.serveAt + 0.28) {
      // 打たなければトスのやり直し
      this.setCall('トスをやり直し');
      this.phase = 'serve';
      this.ballLive = false;
      this.wait = 0.5;
    }
  }

  private hitServe(): void {
    const s = this.serveSwing;
    if (!s) return;
    const side = this.server;
    const f = this.fighters[side];
    const right = this.score.deuceSide ? 1 : -1;
    const lv = LEVELS[this.difficulty];
    // aim = -1 で相手コートの左端、+1 で右端（サーバーから見て）
    const aim = s.aim ?? this.input;
    const aimX = side === 0 ? aim.x : (this.random() * 2 - 1) * lv.aim;
    const at: Vec3 = [...this.ball.p];
    const kind = { drive: { v: 54, spin: 90, side: 0, risk: 1 }, slice: { v: 46, spin: 90, side: 190, risk: 0.72 }, drop: { v: 40, spin: 90, side: 240, risk: 0.6 }, lob: { v: 41, spin: 330, side: 0, risk: 0.45 } }[s.shot];
    const centre = -right * 2.05;
    const noise = (0.16 + 0.95 * (1 - s.quality)) * kind.risk * (this.simple && side === 0 ? 0.6 + 0.7 * (s.power ?? 0) : 1);
    const localX = clamp(centre + aimX * 1.6, -3.75, 3.75) + this.gauss() * noise;
    const depth = 5.55 + (side === 0 ? aim.y * 0.3 : 0) + this.gauss() * noise * 1.15;
    const power = (0.8 + 0.2 * s.quality) * (side === 1 ? lv.serve * STYLES[this.style].pace : this.skill ? 0.84 + 0.24 * (s.power ?? 0) : 1);
    this.launch(side, solveShot({
      from: [...this.ball.p],
      target: { x: localX * f.sign, z: -depth * f.sign },
      speed: kind.v * power,
      topspin: kind.spin,
      side: kind.side,
      clearance: 0.06 + 0.1 * s.quality,
    }));
    if (side === 0) {
      this.aimHeld = true;
      this.lastShot = 'serve';
    }
    this.serving = true;
    this.phase = 'rally';
    this.rally = 1;
    const kmh = Math.hypot(...this.ball.v) * 3.6;
    if (side === 0) {
      this.stats.topServe = Math.max(this.stats.topServe, kmh);
      if (s.quality > 0.92) this.stats.perfect++;
    }
    this.events.push({ type: 'hit', side, speed: kmh, shot: 'serve', quality: s.quality, timing: s.timing, at, rally: 1 });
  }

  /** 相手の打球の最初のバウンドが、コート（サーブならサービスボックス）に入るか */
  private landsIn(): boolean {
    const land = this.path.find((p) => p.bounces === 1);
    if (!land) return false;
    const [x, , z] = land.p;
    if (this.phase !== 'toss') return z > 0 && inSingles(x, z);
    const right = this.score.deuceSide ? 1 : -1;
    return inServiceBox(x, z, 1, right);
  }

  private launch(side: Side, ball: BallState): void {
    this.ball = ball;
    this.lastHitter = side;
    this.bounces = 0;
    this.path = predictPath(ball);
    this.pathStart = this.time;
    this.letGo = this.simple && side === 1 && !this.landsIn();
    const receiver = this.fighters[other(side)];
    const lv = LEVELS[this.difficulty];
    if (side === 1) this.tap = null;
    receiver.plan = null;
    receiver.swing = null;
    receiver.from = { x: receiver.x, z: receiver.z };
    this.fighters[side].plan = null;
    receiver.reactAt = this.time + (receiver.side === 1 ? this.rivalReaction() : lv.reflex);
    this.replan = 0;
    if (receiver.side === 1) this.prepareAi();
  }

  /** 読みが当たれば早く、逆を突かれれば遅く動き出す。ドロップは同じ構えから来るので、読んでいなければ気づくのが遅れる */
  private rivalReaction(): number {
    const lv = LEVELS[this.difficulty];
    const land = this.path.find((p) => p.bounces === 1);
    const { lean, shot } = this.habits.read();
    let k = 1;
    if (land && Math.abs(lean) > 0) k += (Math.sign(land.p[0]) === Math.sign(lean) ? -0.35 : 0.3) * Math.abs(lean) * lv.read;
    const expected = shot !== null && shot === this.lastShot;
    if (expected && shot !== 'drive') k -= 0.3 * lv.read;
    return lv.react * Math.max(0.3, k) + (this.lastShot === 'drop' && !expected ? 0.22 : 0);
  }

  /** 相手がこの球をどのくらい正確に返すかを先に決める */
  private prepareAi(): void {
    const lv = LEVELS[this.difficulty];
    this.aiPress = clamp(lv.quality + this.gauss() * lv.spread, 0.12, 1);
  }

  /** 振り始める時に、見えている位置だけから打ち方と狙いを決める */
  private decideAi(f: Fighter, plan: HitPlan): ShotType {
    const lv = LEVELS[this.difficulty];
    const foe = this.fighters[0];
    // 相手の位置は、少しずれて見えている
    const blur = () => this.gauss() * (1 - lv.aim) * 0.9;
    const choice = chooseShot({
      foe: { x: foe.x * f.sign + blur(), depth: Math.abs(foe.z) + blur(), vx: foe.vx * f.sign },
      me: { x: f.x * f.sign, depth: Math.abs(f.z) },
      strain: rushed(f, plan.x, plan.z, plan.at) * 1.5 + Math.abs(plan.point[1] - offsetFor(f, plan.stroke).y) * 0.5,
    }, this.style, lv.doubt, () => this.random());
    this.aiAim = [clamp(choice.x + this.gauss() * 0.08, -0.95, 0.95), choice.angle ? -0.7 : this.random() * 0.6 - 0.2];
    this.aiPower = choice.power;
    return choice.shot;
  }

  private strike(f: Fighter, s: Swing): void {
    s.done = true;
    const easy = this.simple && f.side === 0;
    if (easy) {
      // 押したまま球が来てしまったら、遅れて打ったことにする
      if (!this.tap && this.charge && !this.lessonStep?.freeze) {
        this.tap = { ...this.charge, quality: 0.6, timing: 0.6, early: false };
        this.charge = null;
      }
      s.shot = this.tap?.shot ?? 'drive';
      s.power = this.tap?.power ?? 0;
      s.quality = this.tap?.quality ?? 0.5;
      s.timing = this.tap?.timing ?? 0;
      s.auto = !this.tap;
      if (this.lesson >= 0 && this.tap && !this.tap.early) this.lesson++;
    }
    const miss = Math.hypot(f.x - s.x, f.z - s.z);
    if (miss > REACH) {
      this.events.push({ type: 'miss', side: f.side });
      return;
    }
    s.hit = true;
    const ai = f.side === 1;
    if (ai) s.power = this.aiPower;
    else this.aimHeld = true;
    const lv = LEVELS[this.difficulty];
    // 受ける球の重さ。速いほど、よく回っているほど、面が押される
    const heavy = Math.max(0, Math.hypot(...this.ball.v) - 13) * 0.03 + Math.max(0, Math.hypot(...this.ball.w) - 380) * 0.0012;
    const [ax, ay] = ai ? this.aiAim : easy ? [clamp(this.tap?.aim.x ?? 0, -0.85, 0.85), this.tap?.aim.y ?? 0] : [this.input.x, this.input.y];
    const just = easy && !s.auto && s.quality > 0.92 ? sharpness(s.timing) : 0;
    const power = ai ? this.aiPower : s.power ?? 0;
    const stretch = Math.max(0, miss - 0.15);
    // 体勢の苦しさ。走りながら、伸びきって、高すぎる・低すぎる所で打つほど大きい。2 人に同じ式を使う
    const strain = stretch * 1.5 + rushed(f, s.x, s.z, s.at) * 1.5 + Math.abs(s.point[1] - offsetFor(f, s.stroke).y) * 0.55 + heavy;
    // 振りの小さいスライスとロブは、苦しい体勢でも崩れにくい
    const compact = s.shot === 'slice' || s.shot === 'lob' ? 0.6 : 1;
    // 強く振るほど、同じ狙いでもばらつく。ぴったりの時機でも 0 にはならない
    const effort = (s.shot === 'drive' ? 0.1 : 0.2) + 0.36 * power * power;
    const error = (easy ? lv.simple[s.auto ? 1 : 0] * (1 + 1.2 * power * (1 - s.quality)) * (s.shot === 'drop' ? 0.7 : 1) : ai ? 1 : 0.8) * (1 - 0.1 * just) * ((1 - s.quality) * 1.15 + strain * compact + effort +
      // ラリーが長引くほど疲れて乱れる
      Math.min(0.6, this.rally * 0.02)) * (ai ? STYLES[this.style].wild : 1);
    // 強くためた球に上乗せすると速くなりすぎるので、ためた分だけ小さくする
    const pop = 1 + 0.07 * just * (1 - 0.6 * power);
    const back = s.stroke.startsWith('backhand') || s.stroke === 'slice' || s.stroke === 'volleyB';
    // 早く振ると引っ張り、遅れると流れる
    const pull = easy ? 0 : clamp(-s.timing * 3.2, -1.6, 1.6) * (back ? 1 : -1);
    const volley = s.stroke === 'volleyF' || s.stroke === 'volleyB';
    const smash = s.stroke === 'smash';
    let speed: number;
    let topspin: number;
    let depth: number;
    let clearance: number;
    let high = false;
    const drop = s.shot === 'drop' || (s.shot === 'slice' && ay < -0.5);
    if (smash) {
      speed = 40; topspin = 60; depth = 8.2 + ay * 1.5; clearance = 0.2;
    } else if (s.shot === 'lob') {
      speed = 18 + power; topspin = 120; depth = (easy ? shotDepth('lob', power) : 10.2) + ay * 0.8; clearance = 2.6 + 1.6 * power; high = true;
    } else if (drop) {
      speed = 13; topspin = -170 - 80 * power; depth = easy ? shotDepth('drop', power) : 2.6; clearance = 0.25;
    } else if (volley) {
      speed = 21; topspin = -60; depth = 8.6 + ay * 2; clearance = 0.2;
    } else if (s.shot === 'slice') {
      speed = 22.5; topspin = -190 - 90 * power; depth = 9.4 + ay * 1.2; clearance = 0.18;
    } else {
      speed = 33; topspin = 280 * (ai ? STYLES[this.style].spin : 1) + 50 * power; depth = ay < 0 ? 9.4 + ay * 3.2 : 9.4 + ay * 1.25; clearance = 0.38;
    }
    // ためは、ドロップとロブでは速さではなく落ちる場所に効く
    if (this.skill && !ai && !drop && !high) speed *= 0.86 + (s.shot === 'slice' ? 0.24 : 0.36) * power;
    if (!drop && !high) speed *= pop;
    speed *= (0.76 + 0.24 * s.quality) * (ai ? lv.power * STYLES[this.style].pace * (drop || high ? 1 : 0.94 + 0.16 * power) : 1) * (1 - Math.min(0.32, strain * compact * 0.3));
    if (!ai) {
      this.lastShot = drop ? 'drop' : s.shot;
      this.habits.add(ax * 3.45, this.lastShot);
    }
    if (ai) this.foeStrain = strain;
    else {
      const foe = this.fighters[1];
      this.foeAtHit = { x: foe.x, vx: foe.vx, depth: -foe.z };
    }
    const targetX = clamp(ax * 3.45, -3.7, 3.7) + pull + this.gauss() * 0.7 * error;
    const targetZ = depth + this.gauss() * 1.75 * error;
    const shot = solveShot({
      from: [...this.ball.p],
      target: { x: targetX * f.sign, z: -Math.max(1.6, targetZ) * f.sign },
      speed, topspin, clearance: Math.max(0.05, clearance), high,
    });
    // 面のぶれ。これが大きいとネットやアウトになる
    const tilt = this.gauss() * 0.024 * error;
    const h = Math.hypot(shot.v[0], shot.v[2]);
    const v = Math.hypot(...shot.v);
    const e = Math.atan2(shot.v[1], h) + tilt;
    shot.v = [(shot.v[0] / h) * Math.cos(e) * v, Math.sin(e) * v, (shot.v[2] / h) * Math.cos(e) * v];
    shot.w = spinVector(shot.v, topspin);
    const at: Vec3 = [...this.ball.p];
    this.launch(f.side, shot);
    this.serving = false;
    this.rally++;
    const kmh = v * 3.6;
    if (!ai) {
      this.stats.topShot = Math.max(this.stats.topShot, kmh);
      if (s.quality > 0.92) this.stats.perfect++;
    }
    this.stats.longestRally = Math.max(this.stats.longestRally, this.rally);
    this.events.push({ type: 'hit', side: f.side, speed: kmh, shot: s.shot, quality: s.quality, timing: s.timing, auto: s.auto, power: this.skill ? s.power : undefined, at, just: just > 0.6, rally: this.rally });
  }

  /** この得点が、どんな組み立てで取れたか。相手がただ外しただけなら null */
  private finish(kind: 'winner' | 'error' | 'ace'): Finish | null {
    if (kind === 'error') return this.lastHitter === 1 && this.foeStrain > 0.45 ? '走らせて崩した' : null;
    if (kind !== 'winner') return null;
    const { x, vx, depth } = this.foeAtHit;
    const land = this.path.find((p) => p.bounces === 1)?.p[0] ?? 0;
    if (this.lastShot === 'drop') return 'ドロップが決まった';
    if (depth < 7) return this.lastShot === 'lob' ? 'ロブで抜いた' : 'パッシング';
    return Math.abs(vx) > 1.2 && Math.sign(vx) !== Math.sign(land - x) ? '逆を突いた' : 'コースを突いた';
  }

  private endPoint(winner: Side, text: string, kind: 'winner' | 'error' | 'ace'): void {
    if (this.phase !== 'rally') return;
    if (kind === 'winner') this.stats.winners[winner]++;
    else if (kind === 'ace') this.stats.aces[winner]++;
    else this.stats.errors[other(winner)]++;
    this.phase = 'between';
    this.wait = this.lesson >= 0 ? 1.1 : 2.1;
    this.secondServe = false;
    const finish = winner === 0 && this.rally > 1 ? this.finish(kind) : null;
    if (finish) {
      this.stats.wonBy[finish] = (this.stats.wonBy[finish] ?? 0) + 1;
      text = kind === 'winner' ? `${finish}！` : `${finish}！ 相手のミス`;
    }
    this.setCall(text, winner === 0 ? 'good' : 'bad');
    if (this.mode === 'practice') return;
    this.events.push({ type: 'point', side: winner, excite: Math.min(1, 0.3 + this.rally * 0.04 + (kind === 'error' && !finish ? 0 : 0.3)) });
    const e = this.score.win(winner);
    if (e.match !== undefined) {
      this.wait = 2.8;
      return;
    }
    if (e.game !== undefined) {
      this.wait = 3;
      this.setCall(`${text} — ゲーム ${e.game === 0 ? 'あなた' : '相手'}${e.tiebreakStarted ? '・タイブレーク' : ''}`, winner === 0 ? 'good' : 'bad');
    }
  }

  private fault(text: string): void {
    if (this.secondServe) {
      this.endPoint(other(this.server), 'ダブルフォルト', 'error');
      return;
    }
    this.secondServe = true;
    this.setCall(text);
    this.phase = 'between';
    this.wait = 1.5;
  }

  private onBounce(): void {
    const [x, , z] = this.ball.p;
    const hitter = this.fighters[this.lastHitter];
    this.bounces++;
    this.events.push({ type: 'bounce', x, z, speed: Math.hypot(...this.ball.v) });
    if (this.phase !== 'rally') return;
    if (this.bounces === 1) {
      if (this.serving) {
        const right = this.score.deuceSide ? 1 : -1;
        if (!inServiceBox(x, z, -hitter.sign, -right * hitter.sign)) this.fault('フォルト');
        return;
      }
      if (z * hitter.sign > 0 || !inSingles(x, z)) {
        this.endPoint(other(this.lastHitter), z * hitter.sign > 0 ? 'ネット' : 'アウト', 'error');
      }
      return;
    }
    const ace = this.serving;
    const who = this.lastHitter;
    this.endPoint(who, ace ? 'エース！' : who === 0 ? 'ウィナー！' : '相手のウィナー', ace ? 'ace' : 'winner');
  }

  private feedPractice(): void {
    const f = this.fighters[1];
    const x = this.lesson >= 0 ? (this.lessonStep?.back ? -1.6 : 0.8) + this.random() * 0.6 : (this.random() * 2 - 1) * 2.6;
    const from: Vec3 = [f.x + 0.5, 1.1, f.z + 0.5];
    this.ballLive = true;
    this.phase = 'rally';
    this.serving = false;
    this.rally = 1;
    this.launch(1, solveShot({
      from, target: { x, z: 8.3 + this.random() * 1.6 },
      speed: { easy: 19, normal: 23, hard: 28 }[this.difficulty], topspin: 170, clearance: 0.6,
    }));
    this.events.push({ type: 'hit', side: 1, speed: 70, shot: 'drive', quality: 0.8, timing: 0, at: from, rally: 1 });
  }

  private home(f: Fighter): [number, number] {
    // 相手の打球位置と反対側へ少し寄って待つ
    const foe = this.fighters[other(f.side)];
    const net = f.z * f.sign < 5.5;
    // ドロップを打ったら、返される短い球に備えて前へ詰める
    if (f.side === 0) return [clamp(-foe.x * 0.12, -0.8, 0.8), f.sign * (net ? 3.2 : this.lastShot === 'drop' ? 9 : 12.3)];
    // 相手は、同じ所へ続けて打たれると、そちらへ寄って待つ
    const { lean, front } = this.habits.read();
    const read = LEVELS[this.difficulty].read;
    return [clamp(-foe.x * 0.12 + lean * read * 1.3, -1.9, 1.9), f.sign * (net ? 3.2 : STYLES[this.style].stand - front * read * 1.6)];
  }

  private updateFighter(f: Fighter): void {
    const receiving = this.phase === 'rally' && this.lastHitter !== f.side && this.ballLive;
    const human = f.side === 0;
    const left = f.swing ? f.swing.at - this.time : 0;
    if (f.swing && !f.swing.done) {
      runTo(f, f.swing.x, f.swing.z, STEP, left);
      if (left <= 0) this.strike(f, f.swing);
      return;
    }
    if (f.swing && this.time < f.swing.at + recovery(f.swing.power ?? 0)) {
      // 振り終わるまでは足を止める。強く振るほど、体勢を戻すのに時間がかかる
      moveFighter(f, 0, 0, STEP);
      return;
    }
    // 狙いのために倒したままのスティックで、打った後に走り出さないようにする
    const tilted = Math.hypot(this.input.x, this.input.y) > 0.2;
    if (human && !tilted) this.aimHeld = false;
    const stick = human && tilted && !(this.assist && this.aimHeld);
    if (receiving) {
      // 空振りした球は、もう過ぎている。古い予定のまま振り直さない
      if (f.swing?.done || this.time < f.reactAt) {
        moveFighter(f, 0, 0, STEP);
        return;
      }
      // 合図が始まったら打点を動かさない
      const cued = human && this.simple && f.plan !== null && f.plan.at - SIMPLE_LEAD - this.time <= CUE_SPAN;
      if (this.replan <= 0 && !cued) f.plan = this.makePlan(f, human ? this.charge?.shot ?? 'drive' : 'drive');
      if (human && !this.assist) {
        moveFighter(f, this.input.x * f.maxSpeed, -this.input.y * f.maxSpeed, STEP);
        return;
      }
      if (!f.plan) {
        moveFighter(f, 0, 0, STEP);
        return;
      }
      // 体験では打ち返さず、押した球が決まるところを見せる
      if (!human && this.lesson >= 0) {
        moveFighter(f, 0, 0, STEP);
        return;
      }
      const top = f.maxSpeed;
      if (human && this.charge) f.maxSpeed = top * CHARGE_SPEED;
      runTo(f, f.plan.x, f.plan.z, STEP, f.plan.at - this.time);
      f.maxSpeed = top;
      if (human && this.simple && !this.letGo && f.plan.at - this.time < IDEAL_LEAD) {
        f.swing = { ...f.plan, shot: 'drive', quality: 0.5, timing: 0, done: false, hit: false };
      }
      if (!human && f.plan.at - this.time < IDEAL_LEAD) {
        const shot = this.decideAi(f, f.plan);
        const plan = this.makePlan(f, shot) ?? f.plan;
        f.swing = { ...plan, shot, quality: this.aiPress, timing: 0, done: false, hit: false };
      }
      return;
    }
    f.plan = null;
    if (this.phase === 'rally' || this.phase === 'between') {
      if (stick) {
        moveFighter(f, this.input.x * f.maxSpeed, -this.input.y * f.maxSpeed, STEP);
      } else {
        const [hx, hz] = this.home(f);
        const saved = f.maxSpeed;
        f.maxSpeed = saved * (this.phase === 'between' ? 0.4 : 0.8);
        runTo(f, hx, hz, STEP);
        f.maxSpeed = saved;
      }
    } else moveFighter(f, 0, 0, STEP);
  }

  /** 実時間 dt 秒ぶん進める */
  update(dt: number): void {
    if (this.charge && this.phase !== 'paused') this.charge.power = Math.min(1, this.charge.power + dt / CHARGE_TIME);
    this.acc = Math.min(this.acc + dt, 0.1);
    for (let need = STEP / this.pace; this.acc >= need; need = STEP / this.pace) {
      this.acc -= need;
      this.tick();
    }
  }

  tick(): void {
    if (this.phase === 'title' || this.phase === 'paused' || this.phase === 'over') return;
    if (this.lessonStep?.freeze && !this.tap) {
      const plan = this.playerPlan;
      this.frozen = plan !== null && plan.at - this.time <= SIMPLE_LEAD;
      if (this.frozen) return;
    }
    this.time += STEP;
    const cue = this.simple && !this.letGo && !this.tapped && !this.fighters[0].swing?.done ? this.playerPlan : null;
    if (cue) {
      const left = cue.at - SIMPLE_LEAD - this.time;
      for (const b of BEATS) if (left <= b && left + STEP > b) this.events.push({ type: 'beat', left: b });
    }
    this.replan = this.replan <= 0 ? 0.05 : this.replan - STEP;
    if (this.phase === 'serve') {
      this.wait -= STEP;
      if (this.wait <= 0) {
        if (this.mode === 'practice') this.feedPractice();
        else if (this.server === 1) this.toss();
      }
      this.fighters.forEach((f) => moveFighter(f, 0, 0, STEP));
      return;
    }
    if (this.phase === 'toss') {
      this.updateToss();
      this.fighters.forEach((f) => moveFighter(f, 0, 0, STEP));
      return;
    }
    if (this.ballLive) {
      const e = stepBall(this.ball);
      if (e === 'bounce') this.onBounce();
      if (e === 'net') {
        this.events.push({ type: 'net' });
        if (this.phase === 'rally') {
          if (this.serving) this.fault('フォルト（ネット）');
          else this.endPoint(other(this.lastHitter), 'ネット', 'error');
        }
      }
      if (this.phase === 'rally' && Math.abs(this.ball.p[2]) > 24) {
        const hit = this.bounces > 0;
        this.endPoint(hit ? this.lastHitter : other(this.lastHitter), hit ? 'ウィナー' : 'アウト', hit ? 'winner' : 'error');
      }
    }
    this.updateFighter(this.fighters[0]);
    this.updateFighter(this.fighters[1]);
    if (this.phase === 'between') {
      this.wait -= STEP;
      if (this.wait <= 0) {
        if (this.score.winner !== null) {
          this.phase = 'over';
          this.ballLive = false;
          this.events.push({ type: 'over', winner: this.score.winner });
        } else if (this.lessonDone) {
          this.phase = 'over';
          this.ballLive = false;
        } else this.setupPoint();
      }
    }
  }
}
