import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { Tennis } from '../game/engine';
import type { ShotType } from '../game/fighter';
import { SHOTS } from './shots';

const ORDER: ShotType[] = ['lob', 'drop', 'slice', 'drive'];
/** この幅だけ横へずらすと、コートの端を狙う */
const REACH = 64;

/** 打ち方のボタン。押し続けて力をため、そのまま横へずらして狙い、離して打つ */
export function SkillPad({ game, touch }: { game: Tennis; touch: boolean }) {
  const press = useRef<{ id: number; x: number } | null>(null);
  const [held, setHeld] = useState<ShotType | null>(null);
  const mine = (e: PointerEvent) => press.current?.id === e.pointerId;
  const end = (e: PointerEvent, fly: boolean) => {
    if (!mine(e)) return;
    press.current = null;
    setHeld(null);
    if (fly) game.letFly();
    else game.cancelCharge();
  };
  const want = game.lessonStep?.shot;
  return (
    <div className="rt-skill" role="group" aria-label="打ち方" onContextMenu={(e) => e.preventDefault()}>
      {ORDER.map((id) => (
        <button
          key={id}
          type="button"
          className={`rt-kind is-${id}${held === id ? ' is-held' : ''}${want === id && !held ? ' is-want' : ''}`}
          onPointerDown={(e) => {
            if (e.button !== 0 || press.current) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            press.current = { id: e.pointerId, x: e.clientX };
            setHeld(id);
            game.hold(id, { x: 0, y: 0 });
          }}
          onPointerMove={(e) => {
            if (!press.current || !mine(e)) return;
            const x = (e.clientX - press.current.x) / REACH;
            game.aimTo({ x: Math.abs(x) < 0.12 ? 0 : Math.max(-1, Math.min(1, x)), y: 0 });
          }}
          onPointerUp={(e) => end(e, true)}
          onPointerCancel={(e) => end(e, false)}
        >
          {SHOTS[id].name}
          {!touch && <small>{SHOTS[id].key}</small>}
        </button>
      ))}
    </div>
  );
}
