import { Link } from 'react-router-dom';
import type { Aim } from './advice';
import { Controls } from './Controls';
import { PauseMenu, ResultCard } from './Menus';
import { RaceHud } from './RaceHud';
import { JudgeCall, ReplayBar } from './Show';
import { StartMenu } from './StartMenu';
import { useRace } from './use-race';

/** 800m のレースの画面 */
export function RaceScreen({ aim, onAim, onLab, onStable }: { aim: Aim | null; onAim: (aim: Aim | null) => void; onLab: () => void; onStable: () => void }) {
  const { host, button, card, ui } = useRace(aim, onAim);
  const { status, phase } = ui;
  const riding = phase === 'race' || phase === 'pause';
  return (
    <main className="western-race" data-testid="western-race" data-status={status} data-phase={phase}>
      <div className="wr-stage" ref={host} />
      {phase === 'menu' && (
        <header className="wr-head">
          <Link to="/">← ホーム</Link>
          <h2>Sunset Derby <small>サンセットダービー・8頭で競う800m</small></h2>
        </header>
      )}
      {riding && <RaceHud field={ui.field} goal={ui.aim?.goal ?? null} />}
      {phase === 'race' && ui.race.finish === null && <Controls race={ui} push={button} />}
      <div className="wr-tools">
        {phase === 'race' && <button type="button" onClick={ui.pause} aria-label="一時停止">Ⅱ</button>}
        {riding && <button type="button" onClick={ui.look}>{ui.eye === 'chase' ? '騎手の目' : '後ろから'}</button>}
        <button type="button" onClick={ui.toggleSound} aria-pressed={!ui.muted} aria-label="音">{ui.muted ? '音なし' : '音あり'}</button>
        {status === 'ready' && <output className="wr-rate" aria-label="毎秒のコマ数">{Math.round(ui.fps)} fps</output>}
      </div>
      {status === 'ready' && phase === 'menu' && <StartMenu ui={ui} card={card} onLab={onLab} onStable={onStable} />}
      {phase === 'pause' && <PauseMenu ui={ui} />}
      {phase === 'judge' && <JudgeCall ui={ui} field={ui.field} />}
      {phase === 'replay' && <ReplayBar ui={ui} />}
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
