import { Link } from 'react-router-dom';
import { gaitName } from './motion/gait';
import { Panel } from './ui/Panel';
import { useLab } from './use-lab';
import './styles.css';

export default function WesternRace() {
  const { host, panel, ui: lab } = useLab();
  const { readout, status } = lab;
  return (
    <main className="western-race" data-testid="western-race" data-status={status}>
      <div className="wr-stage" ref={host} />
      <header className="wr-head">
        <Link to="/">← ホーム</Link>
        <h2>西部直線競馬 <small>走りの試作</small></h2>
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
