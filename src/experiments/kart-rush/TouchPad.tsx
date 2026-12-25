import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { padInput, type PadVector } from "./pad-input";
const directions = [
  { name: "アクセル", arrow: "▲", position: "up", x: 0, y: -1 },
  { name: "左へハンドル", arrow: "←", position: "left", x: -1, y: 0 },
  { name: "右へハンドル", arrow: "→", position: "right", x: 1, y: 0 },
  { name: "ブレーキ", arrow: "▼", position: "down", x: 0, y: 1 },
];
export function TouchPad({ onInput, auto }: { onInput: (value: PadVector | null) => void; auto: boolean }) {
  const pointer = useRef<number | null>(null);
  const driftRef = useRef(false);
  const [drift, setDrift] = useState(false);
  const [vector, setVector] = useState<PadVector | null>(null);
  const apply = useCallback((x: number, y: number) => {
    const radius = Math.max(1, Math.hypot(x, y));
    const value = { x: x / radius, y: y / radius, drift: driftRef.current };
    setVector(value); onInput(value);
  }, [onInput]);
  const release = useCallback(() => { pointer.current = null; setVector(null); onInput(null); }, [onInput]);
  useEffect(() => {
    const clear = () => { if (document.hidden) release(); };
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", clear);
      onInput(null);
    };
  }, [onInput, release]);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    apply((event.clientX - rect.left) / rect.width * 2 - 1,
      (event.clientY - rect.top) / rect.height * 2 - 1);
  };
  const values = vector ? padInput(vector) : null;
  return <div className="abyss-pad-group">
    <p>上：加速 · 下：ブレーキ · 左右：ハンドル<br />360°ドラッグ · 中心から遠いほど強く操作{auto && " · 離すと自動加速"}</p>
    <button type="button" className="abyss-pad-drift" aria-label="ドリフト" aria-pressed={drift}
      onClick={() => {
        driftRef.current = !driftRef.current; setDrift(driftRef.current);
        if (vector) apply(vector.x, vector.y);
      }}>ドリフト {drift ? "ON" : "OFF"}</button>
    <div className="abyss-dpad" role="group" aria-label="片手用十字パッド"
      data-steer={values?.steer ?? 0} data-throttle={values?.throttle ?? 0} data-brake={values?.brake ?? 0}
      onPointerDown={e => {
        if (pointer.current !== null || e.button !== 0) return;
        e.preventDefault(); pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId); move(e);
      }}
      onPointerMove={e => { if (pointer.current === e.pointerId) move(e); }}
      onPointerUp={e => { if (pointer.current === e.pointerId) release(); }}
      onPointerCancel={e => { if (pointer.current === e.pointerId) release(); }}
      onLostPointerCapture={e => { if (pointer.current === e.pointerId) release(); }}
      onContextMenu={e => e.preventDefault()}>
      {directions.map(({name, arrow, position, x, y}) => <button key={position} type="button"
        className={`abyss-pad-${position}`} aria-label={name}
        aria-pressed={!!vector && (x ? vector.x * x > 0.08 : vector.y * y > 0.08)}
        onKeyDown={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); apply(x, y); } }}
        onKeyUp={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); release(); } }}
        onBlur={() => { if (pointer.current === null) release(); }}>{arrow}</button>)}
      <span className="abyss-pad-center" aria-hidden="true">＋</span>
      {vector && <span className="abyss-pad-thumb" aria-hidden="true" style={{left: `${50 + vector.x * 40}%`, top: `${50 + vector.y * 40}%`}} />}
    </div>
  </div>;
}
