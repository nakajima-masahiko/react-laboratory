import { LENGTH } from '../race/course';
import { standings } from '../race/field';
import type { Field } from '../race/field';
import { STYLES } from '../race/horses';
import { progress } from '../race/race';
import { ReviewPanel } from './ReviewPanel';
import { clock } from './hints';
import type { RaceControls } from './use-race';

export function PauseMenu({ ui }: { ui: RaceControls }) {
  return (
    <section className="wr-card" role="dialog" aria-label="一時停止">
      <h3>一時停止</h3>
      <div className="wr-card__go">
        <button type="button" className="wr-go" onClick={ui.resume}>続ける</button>
        <button type="button" onClick={ui.again}>最初から</button>
        <button type="button" onClick={ui.toMenu}>やめる</button>
      </div>
    </section>
  );
}

/** 着順。まだ走っている馬は、残りの距離を出す */
function Order({ field }: { field: Field }) {
  const first = field.entries[standings(field)[0]].state.finish ?? 0;
  return (
    <ol className="wr-order" data-testid="order">
      {standings(field).map((i) => {
        const { horse, jockey, state } = field.entries[i];
        return (
          <li key={horse.id} data-own={i === 0}>
            <i style={{ background: horse.silk }} />
            <span>{horse.name}<small>{jockey.name}・{STYLES[horse.style]}</small></span>
            <b>{state.finish === null ? `あと${Math.ceil(LENGTH - progress(state))}m` : state.finish === first ? clock(first) : `+${clock(state.finish - first)}`}</b>
          </li>
        );
      })}
    </ol>
  );
}

export function ResultCard({ ui }: { ui: RaceControls }) {
  const { result } = ui;
  if (!result) return null;
  const { rate, mode, place, review, before, camp } = result;
  return (
    <section className="wr-card wr-card--result" role="dialog" aria-label="結果">
      <div className="wr-goal">
        {mode === 'field' && <p className="wr-rank" data-testid="rank"><b>{place}</b> 着{place === 1 && <em>優勝！</em>}</p>}
        <p className="wr-time" data-testid="time"><b>{clock(result.time)}</b> 秒{result.record && <em>いちばん速い時計！</em>}</p>
      </div>
      {review === undefined ? <p className="wr-review" role="status">走りをふり返っています…</p> : review && <ReviewPanel review={review} place={place} before={before} />}
      <div className="wr-score">
        {mode === 'field' && <Order field={ui.field} />}
        <dl>
          <div><dt>いちばん速い時計</dt><dd>{clock(result.best)} 秒</dd></div>
          {camp && <div data-testid="camp-result"><dt>調整</dt><dd>{camp}{review && review.tuned >= 0.05 && `・約 ${review.tuned.toFixed(1)} 秒速く`}</dd></div>}
          {review && <div><dt>この組の手本の時計</dt><dd>約 {review.ideal.toFixed(1)} 秒</dd></div>}
          {rate && <div data-testid="rate"><dt>画面の速さ</dt><dd>平均 {Math.round(rate.mean)}・最低 {Math.round(rate.worst)} fps</dd></div>}
        </dl>
      </div>
      <div className="wr-card__go">
        <button type="button" className="wr-go" onClick={ui.again}>もう一度走る</button>
        <button type="button" onClick={ui.replay}>リプレイ</button>
        <button type="button" onClick={ui.toMenu}>組を選び直す</button>
      </div>
    </section>
  );
}
