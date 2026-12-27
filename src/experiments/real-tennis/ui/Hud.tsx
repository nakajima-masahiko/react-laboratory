import { LESSON } from '../game/engine';
import type { Tennis } from '../game/engine';
import type { Feedback } from '../use-tennis';

interface Props { game: Tennis; feedback: Feedback | null; touch: boolean }

function hint(game: Tennis, touch: boolean): string {
  const push = touch ? 'タップ' : 'クリック';
  if (game.simple) {
    if (game.mode === 'match' && game.phase === 'serve' && game.server === 0) return `画面を${push}してサーブ`;
    if (game.phase !== 'rally' || !game.playerPlan) return '';
    const step = game.lessonStep;
    if (step?.side) return `${game.frozen ? 'いま！ ' : ''}画面の${step.side > 0 ? '右' : '左'}側を${push}`;
    if (step?.freeze) return game.frozen ? `いま！ 画面を${push}` : '輪が縮むのを待つ…';
    if (step) return `今度は止まりません。輪が重なったら${push}`;
    return game.stats.perfect < 3 ? `輪が重なったら、打ちたい側を${push}` : '';
  }
  if (game.mode === 'practice' && game.rally <= 1) return touch ? '輪が縮んだらボタン。スティックで狙う' : '輪が縮んだら SPACE。矢印キーで狙う';
  if (game.server !== 0) return '';
  if (game.phase === 'serve') return touch ? 'ボタンでトス' : 'SPACE でトス';
  if (game.phase === 'toss' && !game.serveSwing) return '輪が重なったらもう一度';
  return '';
}

export function Hud({ game, feedback, touch }: Props) {
  const { score } = game;
  const point = game.mode === 'match' && game.phase !== 'over' ? ([0, 1] as const).map((s) => ({ s, k: score.pointFor(s) })).find((v) => v.k) : undefined;
  const label = point && `${point.k === 'match' ? 'マッチ' : point.s === game.server ? 'ゲーム' : 'ブレーク'}ポイント`;
  const text = hint(game, touch);
  const step = game.lessonStep;
  return (
    <div className="rt-hud">
      {game.mode === 'match' ? (
        <table className="rt-score" aria-label="スコア">
          <tbody>
            {([0, 1] as const).map((s) => (
              <tr key={s}>
                <th scope="row">
                  <i className={score.server === s ? 'rt-serve is-on' : 'rt-serve'} aria-label={score.server === s ? 'サーブ' : undefined} />
                  {s === 0 ? 'あなた' : '相手'}
                </th>
                <td data-testid={`games-${s}`}>{score.games[s]}</td>
                <td className="rt-point" data-testid={`points-${s}`}>{score.label(s)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="rt-practice">
          {game.lesson < 0 ? <>練習 <b>PERFECT {game.stats.perfect}</b></> : <>遊び方 <b>{Math.min(game.lesson + 1, LESSON.length)} / {LESSON.length}</b></>}
        </div>
      )}
      {label && game.phase !== 'between' && <div className="rt-chance">{label}</div>}
      {game.phase === 'between' && game.call && (
        <div className={`rt-call is-${game.callTone}`} role="status">{game.call}</div>
      )}
      {game.secondServe && game.phase !== 'between' && game.server === 0 && <div className="rt-call is-small">セカンドサーブ</div>}
      {feedback && game.phase !== 'serve' && (
        <div key={feedback.id} className={`rt-feedback is-${feedback.tone}`}>
          <b>{feedback.text}</b>
          <span>{Math.round(feedback.speed)} km/h</span>
        </div>
      )}
      {game.playerPlan && step?.side ? <div className={step.side > 0 ? 'rt-side is-right' : 'rt-side'} /> : null}
      {game.tapNow && !step?.freeze && <div className="rt-now">いま！</div>}
      {text && <div className={`rt-hint${game.simple ? ' is-low' : ''}${game.frozen ? ' is-now' : ''}`}>{text}</div>}
    </div>
  );
}
