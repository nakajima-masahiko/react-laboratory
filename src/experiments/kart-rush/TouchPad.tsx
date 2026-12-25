import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

type Press = (key: string, down: boolean) => void;
const directions = [
  { key: "Space", name: "ドリフト", arrow: "▲", position: "up" },
  { key: "ArrowLeft", name: "左へハンドル", arrow: "◀︎", position: "left" },
  { key: "ArrowRight", name: "右へハンドル", arrow: "▶︎", position: "right" },
  { key: "ArrowDown", name: "ブレーキ", arrow: "▼", position: "down" },
];

export function TouchPad({ press, auto }: { press: Press; auto: boolean }) {
  const pointer = useRef<number | null>(null);
  const [held, setHeld] = useState<string[]>([]);
  const apply = useCallback((keys: string[]) => {
    for (const { key } of directions) press(key, keys.includes(key));
    press("ArrowUp", !auto && keys.length > 0 && !keys.includes("ArrowDown"));
    setHeld(keys);
  }, [press, auto]);
  const release = useCallback(() => { pointer.current = null; apply([]); }, [apply]);
  useEffect(() => {
    const clear = () => { if (document.hidden) release(); };
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", clear);
      for (const key of ["Space", "ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"]) press(key, false);
    };
  }, [press, release]);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 2 - 1;
    const y = (event.clientY - rect.top) / rect.height * 2 - 1;
    if (Math.abs(x) > 1.35 || Math.abs(y) > 1.35) { apply([]); return; }
    const keys: string[] = [];
    if (x < -0.3) keys.push("ArrowLeft");
    if (x > 0.3) keys.push("ArrowRight");
    if (y < -0.3) keys.push("Space");
    if (y > 0.3) keys.push("ArrowDown");
    apply(keys);
  };
  return <div className="abyss-pad-group">
    <p>上：ドリフト · 下：ブレーキ<br />斜めで同時操作{!auto && " · パッド操作中は加速"}</p>
    <div className="abyss-dpad" role="group" aria-label="片手用十字パッド"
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
      {directions.map(({key, name, arrow, position}) => <button key={key} type="button"
        className={`abyss-pad-${position}`} aria-label={name} aria-pressed={held.includes(key)}
        onKeyDown={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); apply([key]); } }}
        onKeyUp={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); release(); } }}
        onBlur={() => { if (pointer.current === null) release(); }}>
        {arrow}
      </button>)}
      <span className="abyss-pad-center" aria-hidden="true">＋</span>
    </div>
  </div>;
}
