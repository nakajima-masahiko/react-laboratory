import { useRef, useState, type PointerEvent } from "react";
import { neutralPad, resolvePad, type PadState } from "./cross";
export type PadInput = (id: number, state: PadState | null) => void;

export function CrossPad({
  move,
  interrupt,
  zone = 1,
  labels = ["前傾", "制動"],
}: {
  move: PadInput;
  interrupt: () => void;
  // Centre dead-zone scale (#152); 1 keeps the #162 tuning.
  zone?: number;
  // What up and down do here.
  labels?: readonly [string, string];
}) {
  const owner = useRef<number | null>(null);
  const current = useRef(neutralPad());
  const [pad, show] = useState(neutralPad);
  function track(e: PointerEvent<HTMLDivElement>) {
    if (owner.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) / 0.36;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) / 0.36;
    const value = resolvePad(x, y, current.current, zone);
    current.current = value;
    move(e.pointerId, value);
    show(value);
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (owner.current !== e.pointerId) return;
    owner.current = null;
    current.current = neutralPad();
    move(e.pointerId, null);
    show(current.current);
  }
  const active = pad.tuck ? labels[0] : pad.brake ? labels[1] : "";
  return (
    <div className="wd-cross-wrap">
      <div
        className="wd-cross"
        role="group"
        aria-label="十字ハンドル"
        data-testid="cross-pad"
        onPointerDown={(e) => {
          if (owner.current !== null) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          owner.current = e.pointerId;
          track(e);
        }}
        onPointerMove={track}
        onPointerUp={release}
        onLostPointerCapture={release}
        onPointerCancel={(e) => {
          release(e);
          interrupt();
        }}
      >
        <span data-on={pad.tuck}>
          ▲<small>{labels[0]}</small>
        </span>
        <span data-on={pad.steer < 0}>◀</span>
        <span data-on={pad.steer > 0}>▶</span>
        <span data-on={pad.brake}>
          <small>{labels[1]}</small>▼
        </span>
        <i
          style={{
            transform: `translate(${pad.steer * 135}%, ${pad.tuck ? -120 : pad.brake ? 120 : 0}%)`,
          }}
        />
      </div>
      <output aria-live="off">
        {pad.steer
          ? (pad.steer < 0 ? "左 " : "右 ") +
            Math.round(Math.abs(pad.steer) * 100) +
            "% "
          : ""}
        {active || (!pad.steer && "中立")}
      </output>
    </div>
  );
}
