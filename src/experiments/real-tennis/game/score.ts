/** テニスの得点。0 = 選手, 1 = 相手 */
export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

const NAMES = ['0', '15', '30', '40'];

export interface ScoreEvent { game?: Side; match?: Side; tiebreakStarted?: boolean }

export class Score {
  points: [number, number] = [0, 0];
  games: [number, number] = [0, 0];
  winner: Side | null = null;
  tiebreak = false;
  /** このゲームの最初のサーバー */
  gameServer: Side;
  readonly target: number;

  constructor(target: number, firstServer: Side = 0) {
    this.target = target;
    this.gameServer = firstServer;
  }

  /** いまのポイントのサーバー。タイブレークは最初 1 本、その後 2 本ずつ交代 */
  get server(): Side {
    if (!this.tiebreak) return this.gameServer;
    const played = this.points[0] + this.points[1];
    return Math.floor((played + 1) / 2) % 2 === 0 ? this.gameServer : other(this.gameServer);
  }

  /** デュースサイド（右側）から打つか */
  get deuceSide(): boolean {
    return (this.points[0] + this.points[1]) % 2 === 0;
  }

  win(side: Side): ScoreEvent {
    if (this.winner !== null) return {};
    this.points[side]++;
    const [a, b] = [this.points[side], this.points[other(side)]];
    if (a < (this.tiebreak ? 7 : 4) || a - b < 2) return {};
    this.games[side]++;
    this.points = [0, 0];
    const [g, h] = [this.games[side], this.games[other(side)]];
    if (this.tiebreak || (g >= this.target && g - h >= 2)) {
      this.winner = side;
      return { game: side, match: side };
    }
    this.gameServer = other(this.gameServer);
    if (g === this.target && h === this.target) {
      this.tiebreak = true;
      return { game: side, tiebreakStarted: true };
    }
    return { game: side };
  }

  label(side: Side): string {
    const [a, b] = [this.points[side], this.points[other(side)]];
    if (this.tiebreak) return String(a);
    if (a >= 3 && b >= 3) return a > b ? 'Ad' : '40';
    return NAMES[Math.min(3, a)];
  }

  /** 次の 1 点で side がゲーム（試合）を取れるか */
  pointFor(side: Side): 'match' | 'game' | null {
    const copy = new Score(this.target, this.gameServer);
    copy.points = [...this.points];
    copy.games = [...this.games];
    copy.tiebreak = this.tiebreak;
    const e = copy.win(side);
    return e.match !== undefined ? 'match' : e.game !== undefined ? 'game' : null;
  }
}
