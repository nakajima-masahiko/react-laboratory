import { useMemo, useState } from 'react';
import { buildSet, expertForms, loadCustomForms, saveCustomForms } from './forms';
import type { FormEntry } from './forms';
import type { StrokeId, StrokeMotion } from './motion/types';
import { timeAtIndex } from './motion/skeleton';
import { FormLab } from './ui/FormLab';
import { Hud } from './ui/Hud';
import { PauseMenu, ResultScreen, TitleScreen } from './ui/Menus';
import type { MatchSettings } from './ui/Menus';
import { TouchPad } from './ui/TouchPad';
import { VideoImport } from './ui/VideoImport';
import { useTennis } from './use-tennis';
import './styles.css';

export default function RealTennis() {
  const [custom, setCustom] = useState<FormEntry[]>(loadCustomForms);
  const [chosen, setChosen] = useState<Partial<Record<StrokeId, string>>>({});
  const forms = useMemo(() => [...expertForms(), ...custom], [custom]);
  const playerSet = useMemo(() => buildSet(chosen, forms), [chosen, forms]);
  const { game, lab, host, fps, feedback, error, audio, light, setLight, refresh, editLab, setInput, toggleAudio, retry } = useTennis(playerSet);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState('');
  const [settings, setSettings] = useState<MatchSettings | null>(null);
  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches);

  const start = (s: MatchSettings) => {
    setSettings(s);
    setNotice('');
    game.start(s);
    refresh();
  };
  const quit = () => {
    game.toTitle();
    refresh();
  };
  const openLab = (active: boolean, motion: StrokeMotion = lab.motion) =>
    editLab({ active, motion, compare: null, time: timeAtIndex(motion, 0) });
  const changeCustom = (list: FormEntry[]) => {
    setCustom(list);
    if (!saveCustomForms(list)) setNotice('この端末に保存できなかったため、ページを閉じると取り込んだフォームは消えます。');
  };
  const imported = (motion: StrokeMotion, name: string) => {
    changeCustom([...custom, { motion, name, source: 'custom' }]);
    setImporting(false);
    openLab(true, motion);
  };
  const playing = !lab.active && !['title', 'over'].includes(game.phase);

  return (
    <main className="real-tennis" data-testid="real-tennis" data-phase={lab.active ? 'lab' : game.phase}>
      <div className="rt-canvas" ref={host} />
      <nav className="rt-bar" aria-label="ゲームの操作">
        <a href="#/" aria-label="実験一覧へ戻る">← 一覧</a>
        <span>
          <button type="button" aria-pressed={audio} onClick={toggleAudio}>音 {audio ? 'ON' : 'OFF'}</button>
          <button type="button" aria-pressed={light} onClick={() => setLight(!light)}>軽量</button>
          {playing && <button type="button" onClick={() => { game.pause(); refresh(); }}>一時停止</button>}
        </span>
      </nav>
      {playing && <Hud game={game} feedback={feedback} touch={touch} />}
      {playing && touch && game.phase !== 'paused' && (
        <TouchPad onMove={setInput} onShot={(s) => game.press(s)} />
      )}
      {!lab.active && game.phase === 'title' && (
        <TitleScreen onStart={start} onLab={() => openLab(true)} onVideo={() => setImporting(true)} />
      )}
      {!lab.active && game.phase === 'paused' && <PauseMenu onResume={() => { game.resume(); refresh(); }} onQuit={quit} />}
      {!lab.active && game.phase === 'over' && settings && <ResultScreen game={game} onAgain={() => start(settings)} onQuit={quit} />}
      {lab.active && (
        <FormLab
          lab={lab} forms={forms} chosen={chosen} edit={editLab}
          onChoose={(s, id) => setChosen({ ...chosen, [s]: id })}
          onDelete={(id) => {
            const next = custom.filter((f) => f.motion.id !== id);
            changeCustom(next);
            openLab(true, forms.find((f) => f.motion.id === `expert-${lab.motion.stroke}`)?.motion);
          }}
          onVideo={() => setImporting(true)}
          onClose={() => openLab(false)}
        />
      )}
      {importing && <VideoImport onDone={imported} onClose={() => setImporting(false)} />}
      {notice && <p className="rt-notice" role="status">{notice}</p>}
      {error && (
        <div className="rt-modal" role="alertdialog" aria-label="描画エラー">
          <p>{error}</p>
          <div className="rt-actions"><button type="button" className="is-primary" onClick={retry}>もう一度表示する</button></div>
        </div>
      )}
      <output className="rt-fps" data-testid="fps">{Math.round(fps)}</output>
    </main>
  );
}
