import { useEffect, useRef, useState } from 'react';
import { mountPark } from './scene';
import type { GaitMode, HudData, ModelStatus, ParkCommands } from './scene';
import './styles.css';

const MODEL_URL = `${import.meta.env.BASE_URL}models/shiro-yado/hotel-concierge.glb`;

const NOTES: { title: string; body: string }[] = [
  { title: '追いかけっこ', body: 'イヌが離れすぎると女性は小走りに、追いつくと歩きに戻る。イヌは少し先で振り返って待ち、近づかれるとまた駆け出す。' },
  { title: '骨盤と脚', body: '骨盤の左右移動・傾き・上下動・回旋を別々の曲線で動かし、靴底の最低点を床に合わせてから2本の骨のIKで膝を解く。接地中の足は床に固定。' },
  { title: 'モデルと表情', body: '白の宿のコンシェルジュ（hotel-concierge.glb）の18本の骨を歩行計算に合わせて動かし、口元・頬・目元を変形させて笑顔にする。' },
  { title: 'イヌ', body: '前足は肩・肘・手首、後ろ足は股関節・膝・飛節の3関節。速さに応じて歩き→速歩→駆け足に切り替え、駆け足では背骨が縮んで伸びる。' },
  { title: 'スズメ・ベンチ・柵', body: '3羽が群れで飛び、女性とイヌから遠い柵・ベンチ・地面に並んで降りる。跳ねたり、首をかしげたり、ついばんだりし、近づかれると飛び立つ。' },
];

function modelLabel(status: ModelStatus) {
  if (status.state === 'loading') return `モデル読み込み中 ${Math.round(status.progress * 100)}%`;
  if (status.state === 'failed') return 'モデルを使えず簡易モデルで表示中';
  return '';
}

export default function DogChasePark() {
  const host = useRef<HTMLDivElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const commands = useRef<ParkCommands>({ mode: 'auto', skeleton: false, slow: false, follow: true, useModel: true });
  const [mode, setMode] = useState<GaitMode>('auto');
  const [skeleton, setSkeleton] = useState(false);
  const [slow, setSlow] = useState(false);
  const [follow, setFollow] = useState(true);
  const [useModel, setUseModel] = useState(true);
  const [model, setModel] = useState<ModelStatus>({ state: 'loading', progress: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const writeHud = (data: HudData) => {
      // 1秒に何度も更新されるので、再レンダリングせず直接書き換える
      const box = hud.current;
      if (!box) return;
      const set = (key: string, text: string) => { const el = box.querySelector(`[data-hud="${key}"]`); if (el) el.textContent = text; };
      set('gait', data.gait); set('phase', data.phase); set('knee', data.knee.toFixed(0));
      set('hip', `${data.hip >= 0 ? '屈曲' : '伸展'} ${Math.abs(data.hip).toFixed(0)}`); set('pelvis', data.pelvis.toFixed(0));
    };
    let cleanup: (() => void) | undefined;
    try {
      cleanup = mountPark(element, commands.current, { hud: writeHud, model: setModel }, MODEL_URL);
    } catch (e) {
      console.error(e);
      queueMicrotask(() => setError('3D表示を開始できませんでした。WebGL対応ブラウザでお試しください。'));
    }
    return () => cleanup?.();
  }, []);

  const update = <K extends keyof ParkCommands>(key: K, value: ParkCommands[K]) => { commands.current[key] = value; };
  const chooseMode = (value: GaitMode) => { update('mode', value); setMode(value); };

  return (
    <main className="dog-chase-park">
      <header className="dog-chase-park__header">
        <h2>イヌを追いかける公園</h2>
        <p>走り回るイヌを、白の宿のコンシェルジュが笑顔で追いかけます。歩き方は理学療法の歩行分析の考え方で計算しています。ドラッグで視点を回し、ピンチ・ホイールで拡大できます。</p>
      </header>

      <div className="dog-chase-park__stage">
        <div className="dog-chase-park__canvas-host" ref={host} />
        <div className="dog-chase-park__hud" ref={hud} aria-live="off">
          <span data-hud="gait">歩き</span>・左脚
          <b data-hud="phase">初期接地</b>
          膝 <span data-hud="knee">–</span>° ／ 股関節 <span data-hud="hip">–</span>°<br />
          骨盤の高さ <span data-hud="pelvis">–</span> mm
          {modelLabel(model) && <><br /><span>{modelLabel(model)}</span></>}
        </div>
        {error && <div className="dog-chase-park__error" role="alert">{error}</div>}
      </div>

      <nav className="dog-chase-park__controls" aria-label="表示の切り替え">
        {([['auto', '追いかける'], ['walk', '歩く'], ['jog', '小走り']] as const).map(([value, label]) => (
          <button key={value} aria-pressed={mode === value} onClick={() => chooseMode(value)}>{label}</button>
        ))}
        <span className="dog-chase-park__break" />
        <button aria-pressed={skeleton} onClick={() => { update('skeleton', !skeleton); setSkeleton(!skeleton); }}>骨格を表示</button>
        <button aria-pressed={slow} onClick={() => { update('slow', !slow); setSlow(!slow); }}>スロー 1/4</button>
        <button aria-pressed={follow} onClick={() => { update('follow', !follow); setFollow(!follow); }}>カメラ追従</button>
        <button aria-pressed={useModel} disabled={model.state !== 'ready'} onClick={() => { update('useModel', !useModel); setUseModel(!useModel); }}>
          {useModel ? 'リポジトリのモデル' : '簡易モデル'}
        </button>
      </nav>

      <section className="dog-chase-park__notes">
        {NOTES.map(note => <div key={note.title}><h3>{note.title}</h3><p>{note.body}</p></div>)}
      </section>
      <p className="dog-chase-park__fine">角度や高さはこのキャラクターの設定値で、人体の正常値ではありません。</p>
    </main>
  );
}
