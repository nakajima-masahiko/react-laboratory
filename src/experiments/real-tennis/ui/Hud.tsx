import { CHARGE_ENOUGH, PERFECT_RANGE } from '../game/engine';
import type { Tennis } from '../game/engine';
import type { Feedback } from '../use-tennis';
import { SHOTS } from './shots';

interface Props { game: Tennis; feedback: Feedback | null; touch: boolean }

function skillHint(game: Tennis, touch: boolean): string {
  const { charge } = game;
  if (game.mode === 'match' && game.phase === 'serve' && game.server === 0) return charge ? '離すとサーブ' : 'ボタンを押し続けて、離すとサーブ';
  if (game.phase === 'rally' && game.letGo) return '外れる球！ 見送り';
  if (game.phase !== 'rally' || !game.playerPlan || game.tapped) return '';
  const step = game.lessonStep;
  if (step?.shot) {
    const { name, note } = SHOTS[step.shot];
    if (!charge) return `「${name}」を押し続ける（${note}）`;
    if (charge.shot !== step.shot) return `いまは「${name}」を試す`;
    if (step.charge && charge.power < CHARGE_ENOUGH) return 'そのまま、力をためる…';
    if (step.side && charge.aim.x * step.side < 0.1) return touch ? '押したまま、指を右へずらす' : '押したまま、右へずらす（→ キー）';
    return game.frozen ? '' : '輪が重なるまで押し続ける…';
  }
  if (step) return '好きな打ち方で。止まりません';
  if (game.stats.perfect >= 3) return '';
  return charge ? '輪が重なる瞬間に離す' : '打ち方を選んで押し続ける';
}

function hint(game: Tennis, touch: boolean): string {
  const push = touch ? 'タップ' : 'クリック';
  if (game.skill) return skillHint(game, touch);
  if (game.simple) {
    if (game.mode === 'match' && game.phase === 'serve' && game.server === 0) return `画面を${push}してサーブ`;
    if (game.phase === 'rally' && game.letGo) return '外れる球！ 見送り';
    if (game.phase !== 'rally' || !game.playerPlan) return '';
    const step = game.lessonStep;
    if (step?.side) return `${game.frozen ? '' : '重なったら '}画面の${step.side > 0 ? '右' : '左'}側を${push}`;
    if (step?.freeze) return game.frozen ? `画面を${push}！` : '外の輪が内側に重なるまで待つ…';
    if (step) return `止まりません。重なる瞬間に${push}`;
    return game.stats.perfect < 3 ? `重なる瞬間に、打ちたい側を${push}` : '';
  }
  if (game.mode === 'practice' && game.rally <= 1) return touch ? '輪が縮んだらボタン。スティックで狙う' : '輪が縮んだら SPACE。矢印キーで狙う';
  if (game.server !== 0) return '';
  if (game.phase === 'serve') return touch ? 'ボタンでトス' : 'SPACE でトス';
  if (game.phase === 'toss' && !game.serveSwing) return '輪が重なったらもう一度';
  return '';
}

/** 押した瞬間が、ちょうどよい範囲からどれだけずれたか */
function Meter({ offset }: { offset: number }) {
  const at = (v: number) => `${((Math.max(-0.6, Math.min(0.6, v)) + 0.6) / 1.2) * 100}%`;
  const [from, to] = PERFECT_RANGE;
  return (
    <div className="rt-meter" aria-hidden="true">
      <em>早い</em>
      <div>
        <u style={{ left: at(from), width: `${((to - from) / 1.2) * 100}%` }} />
        <i style={{ left: at(offset) }} />
      </div>
      <em>遅い</em>
    </div>
  );
}

export function Hud({ game, feedback, touch }: Props) {
  const { score } = game;
  const point = game.mode === 'match' && game.phase !== 'over' ? ([0, 1] as const).map((s) => ({ s, k: score.pointFor(s) })).find((v) => v.k) : undefined;
  const label = point && `${point.k === 'match' ? 'マッチ' : point.s === game.server ? 'ゲーム' : 'ブレーク'}ポイント`;
  const text = hint(game, touch);
  // 打ち分けの体験では、案内どおりの準備ができてから「離す！」と出す
  const now = game.tapNow && !(game.skill && game.lessonStep?.shot && (!game.charge || text));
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
          {game.lesson < 0 ? <>練習 <b>PERFECT {game.stats.perfect}</b></> : <>遊び方 <b>{Math.min(game.lesson + 1, game.lessons.length)} / {game.lessons.length}</b></>}
        </div>
      )}
      <div className="rt-notes">
        {label && game.phase !== 'between' && <div className={`rt-chance${point.k === 'match' ? ' is-match' : ''}`}>{label}</div>}
        {game.mode === 'match' && game.rally >= 6 && <div className="rt-rally">ラリー <b>{game.rally}</b></div>}
      </div>
      {game.phase === 'between' && game.call && (
        <div className={`rt-call is-${game.callTone}`} role="status">{game.call}</div>
      )}
      {game.secondServe && game.phase !== 'between' && game.server === 0 && <div className="rt-call is-small">セカンドサーブ</div>}
      {feedback && game.phase !== 'serve' && (
        <div key={feedback.id} className={`rt-feedback is-${feedback.tone}`}>
          <b>{feedback.text}</b>
          {feedback.offset !== undefined && <Meter offset={feedback.offset} />}
          <span>{feedback.shot ? `${SHOTS[feedback.shot].name} ` : ''}{Math.round(feedback.speed)} km/h</span>
        </div>
      )}
      {game.charge && (
        <div className="rt-power">
          <b>{SHOTS[game.charge.shot].name}</b>
          <div><i /></div>
        </div>
      )}
      {!game.skill && game.playerPlan && step?.side ? <div className={step.side > 0 ? 'rt-side is-right' : 'rt-side'} /> : null}
      {now && <div className={game.skill ? 'rt-now is-under' : 'rt-now'}>{game.charge ? '離す！' : 'いま！'}</div>}
      {text && <div className={`rt-hint${game.skill ? ' is-skill' : game.simple ? ' is-low' : ''}${game.frozen ? ' is-now' : ''}`}>{text}</div>}
    </div>
  );
}
