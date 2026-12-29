import { BUILD_IDS, FACE_IDS } from '../players';
import type { Look } from '../players';
import licenseUrl from '../render/faces/LICENSE.txt?url';
import { BUILD_NAMES, faceName } from './looks';

/** 自分の選手の顔と体格を選ぶ。選ぶとすぐ、後ろの選手に反映される */
export function PlayerPicker({ look, faces, onChange, onClose }: {
  look: Look; faces: 'loading' | 'ready' | 'failed'; onChange: (look: Look) => void; onClose: () => void;
}) {
  return (
    <section className="rt-title rt-picker" aria-label="選手を選ぶ">
      <h2>選手を選ぶ</h2>
      <div className="rt-choice" role="group" aria-label="顔">
        <span>顔</span>
        <div className="rt-faces">
          {FACE_IDS.map((id) => (
            <button key={id} type="button" aria-label={faceName(id)} aria-pressed={look.face === id} disabled={id !== 'origin' && faces !== 'ready'} onClick={() => onChange({ ...look, face: id })}>
              {id === 'origin' ? 'はじめ' : id.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="rt-choice" role="group" aria-label="体格">
        <span>体格</span>
        <div>
          {BUILD_IDS.map((id) => (
            <button key={id} type="button" aria-pressed={look.build === id} onClick={() => onChange({ ...look, build: id })}>{BUILD_NAMES[id]}</button>
          ))}
        </div>
      </div>
      {faces === 'failed' && <p role="status">顔のデータを読み込めませんでした。通信を確かめて、ページを開き直してください。</p>}
      <p>見た目だけが変わります。強さや足の速さは同じです。</p>
      <button type="button" className="is-primary" onClick={onClose}>決定</button>
      <small className="rt-credit">
        顔の形: <a href="https://github.com/google/GNM" target="_blank" rel="noreferrer">GNM Head</a>（Google）を加工・<a href={licenseUrl} target="_blank" rel="noreferrer">Apache License 2.0</a>
      </small>
    </section>
  );
}
