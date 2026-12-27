import { useState } from 'react';
import type { TennisInput } from '../game/engine';

/** 画面全体を押せるようにする。押した横の位置がそのまま狙いになる */
export function TapZone({ onTap }: { onTap: (aim: TennisInput) => void }) {
  const [spot, setSpot] = useState({ id: 0, x: 0, y: 0 });
  return (
    <div
      className="rt-tap"
      data-testid="tap-zone"
      role="application"
      aria-label="打ちたい側を押す。キーボードでは矢印キーで狙い、スペースキーで打つ"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
        // 端まで指を伸ばさなくても、コートの端を狙える
        onTap({ x: Math.max(-1, Math.min(1, x * 1.5)), y: 0 });
        setSpot({ id: spot.id + 1, x: e.clientX - r.left, y: e.clientY - r.top });
      }}
    >
      {spot.id > 0 && <i key={spot.id} style={{ left: spot.x, top: spot.y }} />}
    </div>
  );
}
