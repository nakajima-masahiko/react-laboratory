import { keys, labels, presets } from './audio/settings';
import type { useSound } from './audio/useSound';
type Sound = ReturnType<typeof useSound>;
export function Speaker({ on }: { on: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 9h4l6-5v16l-6-5H3z" />
      <path d={on ? 'M16 8q4 4 0 8M19 5q6 7 0 14' : 'M16 10l5 5m0-5-5 5'} />
    </svg>
  );
}
export function SoundPanel({ sound, close }: { sound: Sound; close: () => void }) {
  const { levels, enabled, toggle, change } = sound;
  const selected = Object.keys(presets).find((k) => keys.every((bus) => levels[bus] === presets[k][bus]));
  return (
    <section aria-label="音風景" className="rw-sound">
      <div>
        <button aria-pressed={enabled} onClick={toggle}>
          {enabled ? '音響 ON' : '音響 OFF'}
        </button>
        <select
          aria-label="音響プリセット"
          value={selected ?? ''}
          onChange={(e) => change(presets[e.target.value])}
        >
          <option disabled value="">
            手動調整
          </option>
          {Object.keys(presets).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button onClick={close}>閉じる</button>
      </div>
      {sound.error && <p role="alert">音声を開始できませんでした。</p>}
      {keys.map((bus) => (
        <label key={bus}>
          {labels[bus]}
          <input
            type="range"
            aria-label={labels[bus]}
            value={levels[bus]}
            min="0"
            max="100"
            onChange={(e) => change({ ...levels, [bus]: +e.target.value })}
          />
          <span>{levels[bus]}</span>
        </label>
      ))}
      <div>
        <button
          aria-pressed={!!levels.announcement}
          onClick={() => change({ ...levels, announcement: levels.announcement ? 0 : 70 })}
        >
          放送字幕・合図 {levels.announcement ? 'ON' : 'OFF'}
        </button>
        <button onClick={() => change(presets.標準)}>初期設定に戻す</button>
      </div>
    </section>
  );
}
