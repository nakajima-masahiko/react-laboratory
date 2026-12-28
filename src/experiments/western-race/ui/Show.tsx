/** ゴールの後の場面: 判定人が着順を告げる札と、リプレイの帯 */
import { useEffect, useState } from 'react';
import { standings } from '../race/field';
import type { Field } from '../race/field';
import { SHOTS } from '../race/rerun';
import { clock } from './hints';
import type { RaceControls } from './use-race';

/** 1 行ごとの間と、最後に残す間（ミリ秒） */
const EACH = 1300;
const LAST = 2600;

/** 告げる着順。3 着までと、自分がそれより後なら自分も */
function called(field: Field): number[] {
  const all = standings(field);
  const own = all.indexOf(0);
  return own < 3 ? all.slice(0, 3) : [...all.slice(0, 3), 0];
}

export function JudgeCall({ ui, field }: { ui: RaceControls; field: Field }) {
  const [said, setSaid] = useState(0);
  const { toResult } = ui;
  const [order] = useState(() => called(field));
  const places = standings(field);
  const first = field.entries[places[0]].state.finish ?? 0;
  useEffect(() => {
    const timer = setTimeout(() => { if (said < order.length) setSaid(said + 1); else toResult(); }, said < order.length ? EACH : LAST);
    return () => clearTimeout(timer);
  }, [said, order.length, toResult]);
  return (
    <section className="wr-call" data-testid="judge" aria-label="判定人の発表">
      <p>着順を申し上げます！</p>
      <ol aria-live="polite">
        {order.slice(0, said).map((i) => {
          const { horse, jockey, state } = field.entries[i];
          return (
            <li key={horse.id} data-own={i === 0}>
              <b>{places.indexOf(i) + 1}着</b>
              <span><i style={{ background: horse.silk }} />{horse.name}<small>騎手 {jockey.name}</small></span>
              {state.finish !== null && <em>{i === places[0] ? clock(first) : `+${clock(state.finish - first)}`}</em>}
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={toResult}>結果へ進む</button>
    </section>
  );
}

export function ReplayBar({ ui }: { ui: RaceControls }) {
  const at = SHOTS.findIndex((s) => s.id === ui.shot);
  return (
    <section className="wr-replay" data-testid="replay" aria-label="リプレイ">
      <p><b>リプレイ</b>{at >= 0 && <span role="status">{SHOTS[at].title}</span>}</p>
      <div>
        <button type="button" onClick={ui.nextShot}>{at === SHOTS.length - 1 ? '結果へ戻る' : '次の場面'}</button>
        {at < SHOTS.length - 1 && <button type="button" onClick={ui.toResult}>終わる</button>}
      </div>
    </section>
  );
}
