import { Link } from 'react-router-dom';
import { Controls } from './Controls';
import { PauseMenu, ResultCard, StartMenu } from './Menus';
import { RaceHud } from './RaceHud';
import { useRace } from './use-race';

/** 1 頭で 800m を走る画面 */
export function RaceScreen({ onLab }: { onLab: () => void }) {
  const { host, button, ui } = useRace();
  const { status, phase } = ui;
  const riding = phase === 'race' || phase === 'pause';
  return (
    <main className="western-race" data-testid="western-race" data-status={status} data-phase={phase}>
      <div className="wr-stage" ref={host} />
      {phase === 'menu' && (
        <header className="wr-head">
          <Link to="/">← ホーム</Link>
          <h2>西部直線競馬 <small>1頭で走る試作</small></h2>
        </header>
      )}
      {riding && <RaceHud race={ui.race} />}
      {phase === 'race' && ui.race.finish === null && <Controls race={ui} push={button} />}
      <div className="wr-tools">
        {phase === 'race' && <button type="button" onClick={ui.pause} aria-label="一時停止">Ⅱ</button>}
        {riding && <button type="button" onClick={ui.look}>{ui.eye === 'chase' ? '騎手の目' : '後ろから'}</button>}
        <button type="button" onClick={ui.toggleSound} aria-pressed={!ui.muted} aria-label="蹄の音">{ui.muted ? '音なし' : '音あり'}</button>
        {status === 'ready' && <output className="wr-rate" aria-label="毎秒のコマ数">{Math.round(ui.fps)} fps</output>}
      </div>
      {status === 'ready' && phase === 'menu' && <StartMenu ui={ui} onLab={onLab} />}
      {phase === 'pause' && <PauseMenu ui={ui} />}
      {phase === 'result' && <ResultCard ui={ui} />}
      {status === 'loading' && <p className="wr-wait" role="status">馬とコースを用意しています…</p>}
      {status === 'error' && (
        <div className="wr-wait" role="alert">
          <p>{ui.error}</p>
          <button type="button" onClick={ui.retry}>もう一度表示する</button>
        </div>
      )}
    </main>
  );
}
