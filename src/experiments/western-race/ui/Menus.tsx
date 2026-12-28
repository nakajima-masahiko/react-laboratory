import { RIDERS } from '../riders';
import { LENGTH } from '../race/course';
import { EXTRAS, OWN_SILK } from '../cast';
import { standings } from '../race/field';
import type { Field } from '../race/field';
import { STYLES } from '../race/horses';
import { progress } from '../race/race';
import type { RaceState } from '../race/race';
import { GroundMap } from './GroundMap';
import { adviceFor, clock } from './hints';
import type { RaceControls } from './use-race';

export function StartMenu({ ui, onLab }: { ui: RaceControls; onLab: () => void }) {
  return (
    <section className="wr-card wr-card--start" aria-label="レースの準備">
      <p>レッドメサに乗り、8 頭で直線 800m を競う。{ui.best !== null && <> いちばん速い時計は <b>{clock(ui.best)} 秒</b>。</>}</p>
      <div className="wr-choice" role="group" aria-label="騎手">
        <span className="wr-label">騎手</span>
        <div>
          {RIDERS.map((r) => (
            <button key={r.id} type="button" aria-pressed={r === ui.rider} onClick={() => ui.chooseRider(r)}>{r.name}<small>{r.note}</small></button>
          ))}
        </div>
      </div>
      <GroundMap ground={ui.field.ground} start={ui.race.run.y} />
      <div className="wr-card__go">
        <button type="button" className="wr-go" onClick={ui.start}>走る</button>
        <button type="button" onClick={ui.practice}>1頭で練習</button>
        <button type="button" onClick={onLab}>走りを観察</button>
      </div>
      <p className="wr-keys">キーボード: ← → 進路、スペース 追う、↓ 抑える、Shift 気合い、C 視点</p>
    </section>
  );
}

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

const rhythm = ({ taps }: RaceState): string => {
  const all = Object.values(taps).reduce((a, b) => a + b, 0);
  return all === 0 ? '–' : `${Math.round(((taps.just + taps.good) / all) * 100)}%`;
};

/** 着順。まだ走っている馬は、残りの距離を出す */
function Order({ field }: { field: Field }) {
  const first = field.entries[standings(field)[0]].state.finish ?? 0;
  return (
    <ol className="wr-order" data-testid="order">
      {standings(field).map((i) => {
        const { horse, state } = field.entries[i];
        return (
          <li key={horse.id} data-own={i === 0}>
            <i style={{ background: i === 0 ? OWN_SILK : EXTRAS[horse.id].silk }} />
            <span>{horse.name}<small>{STYLES[horse.style]}</small></span>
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
  const { rate, state, mode, place } = result;
  return (
    <section className="wr-card wr-card--result" role="dialog" aria-label="結果">
      <div className="wr-goal">
        {mode === 'field' && <p className="wr-rank" data-testid="rank"><b>{place}</b> 着{place === 1 && <em>優勝！</em>}</p>}
        <p className="wr-time" data-testid="time"><b>{clock(result.time)}</b> 秒{result.record && <em>いちばん速い時計！</em>}</p>
      </div>
      {mode === 'field' && <Order field={ui.field} />}
      <dl>
        <div><dt>いちばん速い時計</dt><dd>{clock(result.best)} 秒</dd></div>
        <div><dt>拍が合った割合</dt><dd>{rhythm(state)}</dd></div>
        <div><dt>残った体力</dt><dd>{Math.round(state.stamina)}%</dd></div>
        {rate && <div data-testid="rate"><dt>画面の速さ</dt><dd>平均 {Math.round(rate.mean)}・最低 {Math.round(rate.worst)} fps</dd></div>}
      </dl>
      <p>{adviceFor(state, mode === 'field' ? place : null)}</p>
      <div className="wr-card__go">
        <button type="button" className="wr-go" onClick={ui.again}>もう一度走る</button>
        <button type="button" onClick={ui.toMenu}>騎手を選ぶ</button>
      </div>
    </section>
  );
}
