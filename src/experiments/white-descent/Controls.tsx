import { CrossPad, type PadInput } from "./CrossPad";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { PadSide } from "./cross";
type Action = "steer" | "tuck" | "brake" | "edge" | "jump";
type Props = {
  touch: (id: number, action: Action, value: number | null) => void;
  interrupt: () => void;
  expert?: boolean;
  pad?: PadInput;
  preventTapThrough?: boolean;
  // Full-course touch layout (#152): which side steers, the pad's scale and
  // its centre dead zone. Left, 1 and 1 are the layout before.
  side?: PadSide;
  scale?: number;
  zone?: number;
  labels?: readonly [string, string];
};
// The finish sheet may replace the pressed control before touchend. Without
// cancelling the compatibility click, lifting can activate a new button at
// that position. React's delegated touchstart listener is passive.
function captureRideTouch(node: HTMLDivElement | null) {
  if (!node) return;
  const preventClick = (event: TouchEvent) => {
    if (event.cancelable) event.preventDefault();
  };
  node.addEventListener("touchstart", preventClick, { passive: false });
  return () => node.removeEventListener("touchstart", preventClick);
}
export function Controls({
  touch,
  interrupt,
  expert,
  pad,
  preventTapThrough,
  side = "left",
  scale = 1,
  zone = 1,
  labels,
}: Props) {
  const owner = useRef<number | null>(null);
  const [stick, setStick] = useState(0);
  const steer = (e: PointerEvent<HTMLDivElement>) => {
    if (owner.current !== e.pointerId) return;
    const b = e.currentTarget.getBoundingClientRect();
    const value = Math.max(
      -1,
      Math.min(1, (e.clientX - b.x - b.width / 2) / (b.width * 0.32)),
    );
    setStick(value);
    touch(e.pointerId, "steer", value);
  };
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (owner.current !== e.pointerId) return;
    owner.current = null;
    setStick(0);
    touch(e.pointerId, "steer", null);
  };
  const button = (
    action: "tuck" | "brake" | "edge" | "jump",
    title: string,
    symbol: string,
  ) => (
    <button
      className={`wd-pedal wd-${action}`}
      aria-label={title}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        touch(e.pointerId, action, 1);
      }}
      onPointerUp={(e) => touch(e.pointerId, action, null)}
      onLostPointerCapture={(e) => touch(e.pointerId, action, null)}
      onPointerCancel={(e) => {
        touch(e.pointerId, action, null);
        interrupt();
      }}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") touch(-2, action, 1);
      }}
      onKeyUp={() => touch(-2, action, null)}
      onBlur={() => touch(-2, action, null)}
    >
      <b aria-hidden="true">{symbol}</b>
      <span>{title}</span>
    </button>
  );
  return (
    <div
      ref={preventTapThrough ? captureRideTouch : undefined}
      className="wd-controls"
      data-testid="touch-controls"
      data-side={side}
      style={{ "--wd-pad-scale": scale } as CSSProperties}
    >
      {pad ? (
        <CrossPad move={pad} interrupt={interrupt} zone={zone} labels={labels} />
      ) : (
        <div className="wd-stick-wrap">
          <div
            className="wd-stick"
            role="group"
            aria-label="左右旋回スティック"
            data-testid="steering-stick"
            onPointerDown={(e) => {
              if (owner.current !== null) return;
              e.preventDefault();
              owner.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              steer(e);
            }}
            onPointerMove={steer}
            onPointerUp={end}
            onLostPointerCapture={end}
            onPointerCancel={(e) => {
              end(e);
              interrupt();
            }}
          >
            <span className="wd-stick-axis">
              ‹<i />›
            </span>
            <span
              className="wd-stick-knob"
              style={{ transform: `translateX(${stick * 32}px)` }}
            />
          </div>
          <span className="wd-control-caption">TURN / 左右にドラッグ</span>
        </div>
      )}
      <div className="wd-pedals">
        {button("jump", "ジャンプ", "↟")}
        {expert && button("edge", "エッジ", "∠")}
        {!pad && button("brake", "ブレーキ", "Ⅱ")}
        {!pad && button("tuck", "前傾", "⌄")}
      </div>
    </div>
  );
}
