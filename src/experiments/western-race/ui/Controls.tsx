import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, PointerEvent, RefObject } from 'react';
import { SPURS } from '../race/race';
import type { Act } from '../race/race';
import { HITS } from './hints';
import type { RaceControls } from './use-race';

/** 親指をこれだけずらすと、いっぱいに寄る（px） */
const FULL = 58;

/** 左手: 触れた所を中心に、左右へずらして進路を変える */
function SteerPad({ onSteer }: { onSteer: (v: number) => void }) {
  const finger = useRef<{ id: number; x: number } | null>(null);
  const [value, setValue] = useState<number | null>(null);
  useEffect(() => () => onSteer(0), [onSteer]);
  const set = (v: number | null) => { setValue(v); onSteer(v ?? 0); };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (finger.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = { id: e.pointerId, x: e.clientX };
    set(0);
  };
  const move = (e: PointerEvent) => {
    if (finger.current?.id !== e.pointerId) return;
    const d = (e.clientX - finger.current.x) / FULL;
    // 行きすぎた分は中心ごと動かし、反対へすぐ切り返せるようにする
    if (Math.abs(d) > 1) finger.current.x = e.clientX - Math.sign(d) * FULL;
    const v = Math.min(1, Math.max(-1, d));
    set(Math.abs(v) < 0.1 ? 0 : v);
  };
  const up = (e: PointerEvent) => {
    if (finger.current?.id !== e.pointerId) return;
    finger.current = null;
    set(null);
  };
  return (
    <div className="wr-steer" data-testid="steer" data-active={value !== null} role="group" aria-label="進路。左右にずらす（キーボードは左右の矢印）"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()}>
      <div className="wr-steer__bar">
        <span aria-hidden="true">◀</span>
        <i style={{ transform: `translateX(${(value ?? 0) * 46}px)` }} />
        <span aria-hidden="true">▶</span>
      </div>
      <small>進路</small>
    </div>
  );
}

export function Controls({ race: ui, push }: { race: RaceControls; push: RefObject<HTMLButtonElement | null> }) {
  const { race, press, steer, rein } = ui;
  const [held, setHeld] = useState(false);
  useEffect(() => () => rein(false), [rein]);
  // 指で押した瞬間に効かせる。続けて届くクリックは数えず、キーボードなどからの決定だけを受ける
  const touched = useRef(-1e9);
  const tapped = (e: PointerEvent, a: Act) => { e.preventDefault(); touched.current = e.timeStamp; press(a); };
  const clicked = (e: MouseEvent, a: Act) => { if (e.timeStamp - touched.current > 900) press(a); };
  const hold = (on: boolean) => { setHeld(on); rein(on); };
  const { tap } = race;
  const fresh = tap && race.t - tap.t < 0.75;
  return (
    <div className="wr-controls">
      <SteerPad onSteer={steer} />
      <div className="wr-actions" onContextMenu={(e) => e.preventDefault()}>
        <button type="button" className="wr-rein" aria-pressed={held}
          onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); hold(true); }}
          onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)} onLostPointerCapture={() => hold(false)}>
          抑える
        </button>
        <button type="button" className="wr-spur" disabled={race.spurs === 0} data-on={race.spurLeft > 0} aria-label={`気合い 残り${race.spurs}回`}
          onPointerDown={(e) => tapped(e, 'spur')} onClick={(e) => clicked(e, 'spur')}>
          気合い
          <span aria-hidden="true">{'●'.repeat(race.spurs)}{'○'.repeat(SPURS - race.spurs)}</span>
        </button>
        <button type="button" className="wr-push" ref={push}
          onPointerDown={(e) => tapped(e, 'push')} onClick={(e) => clicked(e, 'push')}>
          追う
          <i className="wr-push__ring" aria-hidden="true" />
        </button>
        {fresh && <span key={tap.t} className="wr-hit" data-hit={tap.hit}>{HITS[tap.hit]}</span>}
      </div>
    </div>
  );
}
