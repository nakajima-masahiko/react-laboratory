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
        // 両手の親指で遊べるよう、2 本目の指も受け付ける
        if (e.button !== 0) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
        // 端まで指を伸ばさなくても、コートの端を狙える
        onTap({ x: Math.max(-1, Math.min(1, x * 1.5)), y: 0 });
        setSpot({ id: spot.id + 1, x: e.clientX - r.left, y: e.clientY - r.top });
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span aria-hidden="true">◀ 左へ</span>
      <span aria-hidden="true">右へ ▶</span>
      {spot.id > 0 && <i key={spot.id} style={{ left: spot.x, top: spot.y }} />}
    </div>
  );
}
