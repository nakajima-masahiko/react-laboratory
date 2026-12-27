import type { Tennis } from '../game/engine';
import type { Feedback } from '../use-tennis';

interface Props { game: Tennis; feedback: Feedback | null; touch: boolean }

function hint(game: Tennis, touch: boolean): string {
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
          練習 <b>PERFECT {game.stats.perfect}</b>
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
      {text && <div className="rt-hint">{text}</div>}
    </div>
  );
}
