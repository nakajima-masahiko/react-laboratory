import { hhmm, presets } from './day';
type Props = {
  minute: number;
  speed: number;
  running: boolean;
  operation: string;
  setMinute: (value: number) => void;
  setRunning: (value: boolean) => void;
  setSpeed: (value: number) => void;
  close: () => void;
  hide: () => void;
};
export function DayPanel({
  minute,
  speed,
  running,
  operation,
  setMinute,
  setRunning,
  setSpeed,
  close,
  hide,
}: Props) {
  return (
    <section className="rw-day" aria-label="光と時間">
      <div>
        <strong>
          景観 <time>{hhmm(minute)}</time>
        </strong>
        <small>運行 {operation}</small>
        <button onClick={close}>閉じる</button>
      </div>
      <input
        aria-label="景観時刻"
        type="range"
        min="0"
        max="1439"
        value={minute}
        onChange={(e) => setMinute(+e.target.value)}
        aria-valuetext={hhmm(minute)}
      />
      <div>
        {presets.map(([m, label]) => (
          <button key={m} aria-pressed={m === minute} onClick={() => setMinute(m)}>
            {label}
          </button>
        ))}
      </div>
      <div>
        <button onClick={() => setRunning(!running)}>{running ? '景観を停止' : '景観を再生'}</button>
        <select aria-label="景観速度" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
          {[1, 8, 24].map((n) => (
            <option value={n} key={n}>
              一日 {24 / n}分
            </option>
          ))}
        </select>
        <button onClick={hide}>映像のみ</button>
      </div>
    </section>
  );
}
