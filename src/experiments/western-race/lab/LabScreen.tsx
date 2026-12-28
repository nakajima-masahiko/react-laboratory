import { gaitName } from '../motion/gait';
import type { Pair } from '../race/pair';
import { Panel } from './Panel';
import { useLab } from './use-lab';

/** 走りの観察。段階1で作った、横・正面・スロー・コマ送りで見る画面 */
export default function LabScreen({ pair, onExit }: { pair: Pair; onExit: () => void }) {
  const { host, panel, ui: lab } = useLab(pair);
  const { readout, status } = lab;
  return (
    <main className="western-race" data-testid="western-race-lab" data-status={status}>
      <div className="wr-stage wr-stage--turn" ref={host} />
      <header className="wr-head">
        <button type="button" className="wr-link" onClick={onExit}>← レースへ戻る</button>
        <h2>Sunset Derby <small>走りの観察</small></h2>
        {readout && (
          <p data-testid="gait"><b>{gaitName(readout.speed, readout.gait)}</b> {readout.speed.toFixed(1)} m/s</p>
        )}
      </header>
      <Panel lab={lab} box={panel} />
      {status === 'loading' && <p className="wr-wait" role="status">馬と騎手を用意しています…</p>}
      {status === 'error' && (
        <div className="wr-wait" role="alert">
          <p>{lab.error}</p>
          <button type="button" onClick={lab.retry}>もう一度表示する</button>
        </div>
      )}
      {readout && <output className="wr-fps" aria-label="毎秒のコマ数">{Math.round(readout.fps)} fps</output>}
    </main>
  );
}
