import { LEGS, duty, touch } from '../motion/gait';
import { frac } from '../motion/vec';
import type { Readout } from '../render/scene';

const NAMES = { LH: '左後', RH: '右後', LF: '左前', RF: '右前' } as const;

/** 1 完歩の中で、どの蹄がいつ地面に着いているか。縦の線が今 */
export function Footfall({ readout }: { readout: Readout }) {
  const { gait, phase, speed, planted } = readout;
  return (
    <div className="wr-feet" role="img" aria-label="蹄が着いている時機">
      {LEGS.map((leg, i) => {
        const from = frac(touch(i, gait));
        const size = duty(i, speed);
        const bars = from + size > 1 ? [[from, 1 - from], [0, from + size - 1]] : [[from, size]];
        return (
          <div key={leg} className="wr-feet__row" data-planted={planted[i]}>
            <span>{NAMES[leg]}</span>
            <div className="wr-feet__track">
              {speed > 0.05 && bars.map(([a, w]) => <i key={a} style={{ left: `${a * 100}%`, width: `${w * 100}%` }} />)}
              <b style={{ left: `${frac(phase) * 100}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
