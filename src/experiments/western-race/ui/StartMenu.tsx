/** 走る前の画面。騎手と馬の組を選び、路面を下見する */
import type { RefObject } from 'react';
import { HORSES, STYLES } from '../race/horses';
import type { Horse } from '../race/horses';
import { JOCKEYS } from '../race/jockeys';
import { describe, moodOf } from '../race/pair';
import type { Pair } from '../race/pair';
import { readCamp } from '../stable/camp-store';
import { DAYS, verdictOf } from '../stable/condition';
import { GroundMap } from './GroundMap';
import { clock } from './hints';
import type { RaceControls } from './use-race';

const TRAITS = ['最高速', '瞬発力', '持久力', '気の荒さ'];

function Traits({ horse }: { horse: Horse }) {
  return (
    <dl className="wr-traits">
      {TRAITS.map((name, i) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd role="img" aria-label={`5 のうち ${horse.marks[i]}`}>{'●'.repeat(horse.marks[i])}<span>{'●'.repeat(5 - horse.marks[i])}</span></dd>
        </div>
      ))}
    </dl>
  );
}

function PairNote({ pair }: { pair: Pair }) {
  const { jockey, horse } = pair;
  const { mood, note } = describe(pair);
  return (
    <section className="wr-pair" data-testid="pair" aria-label="選んだ組">
      <div>
        <h3>{jockey.name}<small>{jockey.past}</small></h3>
        <p><b>得意</b>{jockey.strong}</p>
        <p><b>苦手</b>{jockey.weak}</p>
      </div>
      <div>
        <h3>{horse.name}<small>{horse.breed}</small></h3>
        <Traits horse={horse} />
      </div>
      <p className="wr-mood" data-mood={moodOf(pair)} role="status"><b>{horse.name}は{mood}。</b>{note}</p>
    </section>
  );
}

/** 厩舎での調整の進み具合。始めていなければ何も出さない */
function CampNote({ horse }: { horse: Horse }) {
  const camp = readCamp(horse.id);
  if (!camp || camp.day === 0) return null;
  return (
    <p className="wr-ready" data-testid="camp-note">
      {camp.day < DAYS ? `${horse.name}は調整の途中（あと${DAYS - camp.day}日）。いま走ると、いつもどおりの走り。` : <><b>{verdictOf(camp).title}</b>調整を終えて、レースを待っている。</>}
    </p>
  );
}

export function StartMenu({ ui, card, onLab, onStable }: { ui: RaceControls; card: RefObject<HTMLElement | null>; onLab: () => void; onStable: () => void }) {
  const { pair } = ui;
  return (
    <section className="wr-card wr-card--start" ref={card} aria-label="レースの準備">
      <div className="wr-choice" role="group" aria-label="騎手">
        <span className="wr-label">騎手</span>
        <div className="wr-tiles">
          {JOCKEYS.map((j) => (
            <button key={j.id} type="button" aria-pressed={j === pair.jockey} onClick={() => ui.choose({ ...pair, jockey: j })}>{j.name}<small>{j.past}</small></button>
          ))}
        </div>
      </div>
      <div className="wr-choice" role="group" aria-label="馬">
        <span className="wr-label">馬</span>
        <div className="wr-tiles wr-tiles--horses">
          {HORSES.map((h) => (
            <button key={h.id} type="button" aria-pressed={h === pair.horse} onClick={() => ui.choose({ ...pair, horse: h })}>
              {h.name}<small><i style={{ background: h.silk }} />{STYLES[h.style]}</small>
            </button>
          ))}
        </div>
      </div>
      <PairNote pair={pair} />
      <CampNote horse={pair.horse} />
      <span className="wr-label">今回の路面</span>
      <GroundMap ground={ui.field.ground} start={ui.race.run.y} />
      {ui.best !== null && <p className="wr-best">いちばん速い時計 <b>{clock(ui.best)} 秒</b></p>}
      <p className="wr-keys">キーボード: ← → 進路、スペース 追う、↓ 抑える、Shift 気合い、C 視点</p>
      <div className="wr-card__go">
        <button type="button" className="wr-go" onClick={ui.start}>走る</button>
        <button type="button" onClick={ui.practice}>1頭で練習</button>
        <button type="button" onClick={onStable}>厩舎へ</button>
        <button type="button" onClick={onLab}>走りを観察</button>
      </div>
    </section>
  );
}
