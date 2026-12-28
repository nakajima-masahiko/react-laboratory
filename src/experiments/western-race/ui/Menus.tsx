import { RIDERS } from '../riders';
import type { RaceState } from '../race/race';
import { adviceFor, clock } from './hints';
import type { RaceControls } from './use-race';

export function StartMenu({ ui, onLab }: { ui: RaceControls; onLab: () => void }) {
  return (
    <section className="wr-card wr-card--start" aria-label="レースの準備">
      <p>レッドメサと、直線 800m を駆け抜ける。{ui.best !== null && <> いちばん速い時計は <b>{clock(ui.best)} 秒</b>。</>}</p>
      <div className="wr-choice" role="group" aria-label="騎手">
        <span className="wr-label">騎手</span>
        <div>
          {RIDERS.map((r) => (
            <button key={r.id} type="button" aria-pressed={r === ui.rider} onClick={() => ui.chooseRider(r)}>{r.name}<small>{r.note}</small></button>
          ))}
        </div>
      </div>
      <div className="wr-card__go">
        <button type="button" className="wr-go" onClick={ui.start}>走る</button>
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
        <button type="button" onClick={ui.start}>最初から</button>
        <button type="button" onClick={ui.toMenu}>やめる</button>
      </div>
    </section>
  );
}

const rhythm = ({ taps }: RaceState): string => {
  const all = Object.values(taps).reduce((a, b) => a + b, 0);
  return all === 0 ? '–' : `${Math.round(((taps.just + taps.good) / all) * 100)}%`;
};

export function ResultCard({ ui }: { ui: RaceControls }) {
  const { result } = ui;
  if (!result) return null;
  const { rate, state } = result;
  return (
    <section className="wr-card wr-card--result" role="dialog" aria-label="結果">
      <p className="wr-time" data-testid="time"><b>{clock(result.time)}</b> 秒{result.record && <em>いちばん速い時計！</em>}</p>
      <dl>
        <div><dt>いちばん速い時計</dt><dd>{clock(result.best)} 秒</dd></div>
        <div><dt>拍が合った割合</dt><dd>{rhythm(state)}</dd></div>
        <div><dt>残った体力</dt><dd>{Math.round(state.stamina)}%</dd></div>
        {rate && <div data-testid="rate"><dt>画面の速さ</dt><dd>平均 {Math.round(rate.mean)}・最低 {Math.round(rate.worst)} fps</dd></div>}
      </dl>
      <p>{adviceFor(state)}</p>
      <div className="wr-card__go">
        <button type="button" className="wr-go" onClick={ui.start}>もう一度走る</button>
        <button type="button" onClick={ui.toMenu}>騎手を選ぶ</button>
      </div>
    </section>
  );
}
