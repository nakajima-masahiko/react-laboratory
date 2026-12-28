import type { RefObject } from 'react';
import { MAX_SPEED, frequency } from '../motion/gait';
import type { Readout, ViewName } from '../render/scene';
import { HORSES } from '../race/horses';
import { RIDERS } from '../riders';
import type { LabControls } from './use-lab';
import { Footfall } from './Footfall';

const ANGLES: [ViewName, string][] = [['side', '横'], ['front', '正面'], ['rear', '斜め後ろ']];
const PACES: [number, string][] = [[0, '停止'], [1.7, '常歩'], [3.8, '速歩'], [7, '駈歩'], [16, '襲歩']];
const RATES: [number, string][] = [[1, '等速'], [0.25, '1/4'], [0.1, '1/10']];

const mm = (m: number) => `${(m * 1000).toFixed(1)} mm`;

function Choice<T,>({ label, items, value, onChoose }: { label: string; items: [T, string][]; value: T | null; onChoose: (v: T) => void }) {
  return (
    <div className="wr-choice" role="group" aria-label={label}>
      <span className="wr-label">{label}</span>
      <div>
        {items.map(([v, name]) => <button key={name} type="button" aria-pressed={v === value} onClick={() => onChoose(v)}>{name}</button>)}
      </div>
    </div>
  );
}

/** 数の多い一覧は、場所を取らない選択欄にする */
function Pick<T extends { id: string; name: string }>({ label, items, value, onChoose }: { label: string; items: readonly T[]; value: T; onChoose: (v: T) => void }) {
  return (
    <label className="wr-pick">
      <span className="wr-label">{label}</span>
      <select aria-label={label} value={value.id} onChange={(e) => { const hit = items.find((i) => i.id === e.target.value); if (hit) onChoose(hit); }}>
        {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
      </select>
    </label>
  );
}

function Drifts({ readout }: { readout: Readout }) {
  const { drift } = readout;
  const rows: [string, number][] = [['蹄と地面', drift.hoof], ['腰と鞍', drift.seat], ['足とあぶみ', drift.foot], ['手と手綱', drift.hand]];
  return (
    <dl className="wr-drift" aria-label="ずれの測定">
      {rows.map(([name, v]) => <div key={name} data-ok={v < 0.005}><dt>{name}</dt><dd>{mm(v)}</dd></div>)}
    </dl>
  );
}

export function Panel({ lab, box }: { lab: LabControls; box: RefObject<HTMLElement | null> }) {
  const { readout, speed, playing } = lab;
  return (
    <section className="wr-panel" ref={box} aria-label="観察の操作">
      <div className="wr-panel__main">
        <Pick label="騎手" items={RIDERS} value={lab.rider} onChoose={lab.chooseRider} />
        <Pick label="馬" items={HORSES} value={lab.horse} onChoose={lab.chooseHorse} />
        <Choice label="視点" items={ANGLES} value={lab.angle} onChoose={lab.look} />
        <Choice label="時間" items={RATES} value={lab.rate} onChoose={lab.changeRate} />
        <div className="wr-choice" role="group" aria-label="コマ送り">
          <span className="wr-label">コマ</span>
          <div>
            <button type="button" aria-label="1コマ戻す" onClick={() => lab.step(false)}>◀ 1</button>
            <button type="button" className="wr-play" onClick={lab.togglePlay}>{playing ? '止める' : '動かす'}</button>
            <button type="button" aria-label="1コマ進める" onClick={() => lab.step(true)}>1 ▶</button>
            <button type="button" aria-pressed={lab.skeleton} onClick={lab.toggleSkeleton}>骨格</button>
          </div>
        </div>
        <div className="wr-speed">
          <Choice label="速さ" items={PACES} value={speed} onChoose={lab.changeSpeed} />
          <label>
            <input type="range" min={0} max={MAX_SPEED} step={0.1} value={speed} aria-label="速さ（毎秒メートル）" onChange={(e) => lab.changeSpeed(Number(e.target.value))} />
            <output>{speed.toFixed(1)} m/s</output>
          </label>
        </div>
      </div>
      {readout && (
        <div className="wr-panel__read">
          <Footfall readout={readout} />
          <p className="wr-stride">歩幅 {readout.speed < 0.05 ? '–' : `${readout.stride.toFixed(1)} m`}・毎秒 {readout.speed < 0.05 ? '–' : frequency(readout.speed).toFixed(1)} 完歩</p>
          <Drifts readout={readout} />
        </div>
      )}
    </section>
  );
}
