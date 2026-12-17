import { CrossPad, type PadInput } from "./CrossPad";
import { useRef, useState, type PointerEvent } from "react";
type Action = "steer" | "tuck" | "brake" | "edge" | "jump";
type Props = {
  touch: (id: number, action: Action, value: number | null) => void;
  interrupt: () => void;
  expert?: boolean;
  pad?: PadInput;
};
export function Controls({ touch, interrupt, expert, pad }: Props) {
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
    <div className="wd-controls" data-testid="touch-controls">
      {pad ? (
        <CrossPad move={pad} interrupt={interrupt} />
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
