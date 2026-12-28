import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { ShotType } from '../game/fighter';
import type { TennisInput } from '../game/engine';

interface Props { onMove: (v: TennisInput) => void; onShot: (s: ShotType) => void }

const RADIUS = 46;
const SHOTS: { id: ShotType; name: string }[] = [
  { id: 'lob', name: 'ロブ' },
  { id: 'slice', name: 'スライス' },
  { id: 'drive', name: 'ドライブ' },
];

export function TouchPad({ onMove, onShot }: Props) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);
  // 倒したまま一時停止などで消えると、指を離した知らせが届かない
  useEffect(() => () => onMove({ x: 0, y: 0 }), [onMove]);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (active.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = e.clientX - r.left - r.width / 2;
    let y = e.clientY - r.top - r.height / 2;
    const l = Math.hypot(x, y);
    if (l > RADIUS) { x *= RADIUS / l; y *= RADIUS / l; }
    setKnob({ x, y });
    onMove(l < 9 ? { x: 0, y: 0 } : { x: x / RADIUS, y: -y / RADIUS });
  };
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (active.current !== e.pointerId) return;
    active.current = null;
    setKnob({ x: 0, y: 0 });
    onMove({ x: 0, y: 0 });
  };
  return (
    <div className="rt-touch">
      <div
        className="rt-stick"
        role="application"
        aria-label="移動と狙いのスティック"
        onPointerDown={(e) => {
          if (active.current !== null) return;
          active.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <div className="rt-shots">
        {SHOTS.map((s) => (
          <button key={s.id} type="button" className={`rt-shot is-${s.id}`} onPointerDown={(e) => { e.preventDefault(); onShot(s.id); }}>
            {s.name}
          </button>
        ))}
      </div>
    </div>
  );
}
