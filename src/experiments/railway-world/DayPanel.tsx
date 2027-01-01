import { hhmm, presets } from './day';
const views = import.meta.glob('./views/*.webp', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
}) as Record<string, string>;
const paths = [
  'M3 18h18M6 21h12M6 15a6 6 0 0 1 12 0M12 6V2m-3 3 3-3 3 3',
  'M2 18h20M5 15a7 7 0 0 1 14 0M12 2v3M3 6l2 2m16-2-2 2M8 21h8',
  'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  'M21 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0M2 21h20M3 10h3M6 2l1 1m-1 15 1-1',
  'M2 17h20M5 20h14M6 14a6 6 0 0 1 12 0M12 1v5M9 3l3 3 3-3',
  'M14 3a7 7 0 0 0 7 10A8 8 0 0 1 14 3M2 17h20M6 21h12',
  'M10 3a9 9 0 0 0 11 11A10 10 0 1 1 10 3M18 2v6m-3-3h6',
];
function period(minute: number) {
  // The night interval continues past midnight to the first light at 04:15.
  return minute < 255
    ? presets.length - 1
    : presets.findLastIndex(([m], i) => i === 0 || minute >= (m + presets[i - 1][0]) / 2);
}
export function SkyLabel({ minute }: { minute: number }) {
  const i = period(minute);
  return (
    <span id="rw-period" data-period={i}>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d={paths[i]} />
      </svg>
      <span>{presets[i][1]}</span>
      <time>{hhmm(minute)}</time>▾
    </span>
  );
}
type Props = {
  crowd: number;
  setCrowd: (n: number) => void;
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
  crowd,
  setCrowd,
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
  const current = presets[period(minute)][0];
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
      <div className="rw-hours" aria-hidden="true">
        <span>0</span>
        <span>6</span>
        <span>12</span>
        <span>18</span>
        <span>24</span>
      </div>
      <div className="rw-views">
        {presets.map(([m, label]) => (
          <button key={m} aria-label={label} aria-pressed={m === current} onClick={() => setMinute(m)}>
            <img src={views['./views/' + m + '.webp']} alt="" />
            {label} <small>{hhmm(m)}</small>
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
      <div>
        <label htmlFor="rw-crowd">街の人と交通</label>
        <select id="rw-crowd" value={crowd} onChange={(e) => setCrowd(+e.target.value)}>
          {['自動', '非表示', '少ない', '標準', '多い'].map((name, i) => (
            <option key={name} value={i - 1}>
              {name}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
