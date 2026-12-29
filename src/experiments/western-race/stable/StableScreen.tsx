import type { Pair } from '../race/pair';
import { shineWord } from './mind';
import type { Tool } from './mind';
import { natureOf } from './nature';
import { useStable } from './use-stable';
import { ZONE_NAMES } from './zones';
import './stable.css';

const TOOLS: [Tool, string][] = [['brush', 'ブラシ'], ['hand', '手でなでる']];

/** 片側だけ整ったら、反対側へさそう */
const otherSide = ([left, right]: [number, number]) => Math.max(left, right) > 0.8 && Math.min(left, right) < 0.6;

/** 厩舎。走る前や後に、馬と過ごす画面 */
export default function StableScreen({ pair, onExit }: { pair: Pair; onExit: () => void }) {
  const { host, top, bottom, ui } = useStable(pair.horse);
  const { horse, report, status } = ui;
  const nature = natureOf(horse.id);
  return (
    <main className="western-race" data-testid="western-race-stable" data-status={status} onPointerDown={ui.wake}>
      <div className="wr-stage" ref={host} />
      <header className="wr-head" ref={top}>
        <button type="button" className="wr-link" onClick={onExit}>← レースへ戻る</button>
        <h2>{horse.name} <small>{horse.breed}</small></h2>
        <p>{nature.note}。{report?.found && <b data-testid="favorite">お気に入り: {ZONE_NAMES[nature.likes]}</b>}</p>
      </header>
      <div className="wr-tools">
        <button type="button" onClick={ui.toggleSound} aria-pressed={!ui.muted} aria-label="音">{ui.muted ? '音なし' : '音あり'}</button>
        <button type="button" onClick={() => ui.visit(1)} aria-label="次の馬">›</button>
        <button type="button" onClick={() => ui.visit(-1)} aria-label="前の馬">‹</button>
        {status === 'ready' && report && <output className="wr-rate" aria-label="毎秒のコマ数">{Math.round(report.fps)} fps</output>}
      </div>
      <section className="wr-tend" ref={bottom} aria-label="馬と触れ合う">
        <p className="wr-sign" role="status" data-testid="sign" data-sign={report?.sign.id}>
          {report && <><span>{report.sign.seen}</span><b>{report.sign.means}</b></>}
        </p>
        <div className="wr-tend__row">
          <div role="group" aria-label="さわり方">
            {TOOLS.map(([id, name]) => <button key={id} type="button" aria-pressed={ui.tool === id} onClick={() => ui.hold(id)}>{name}</button>)}
          </div>
          <button type="button" onClick={ui.call}>呼ぶ</button>
          <button type="button" onClick={() => ui.stand(ui.spot === 'body' ? 'face' : 'body')}>{ui.spot === 'body' ? '顔のそばへ' : '全身を見る'}</button>
          {report && (
            <p className="wr-shine" data-testid="shine">
              <span>毛づや</span><b>{shineWord(report.shine)}</b>
              {otherSide(report.sides) && <em>反対側もまわってみよう</em>}
            </p>
          )}
        </div>
        <p className="wr-tend__how">馬の上で指を動かすとさわれます。馬のいない所を動かすと、まわりを歩けます。</p>
      </section>
      {status === 'loading' && <p className="wr-wait" role="status">馬のところへ向かっています…</p>}
      {status === 'error' && (
        <div className="wr-wait" role="alert">
          <p>{ui.error}</p>
          <button type="button" onClick={ui.retry}>もう一度表示する</button>
        </div>
      )}
    </main>
  );
}
