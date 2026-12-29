import { useMemo, useState } from 'react';
import { STANDARD, buildSet, standardForms, loadCustomForms, loadChosen, loadLearned, saveChosen, saveCustomForms, saveLearned } from './forms';
import type { FormEntry } from './forms';
import type { StrokeMotion } from './motion/types';
import { timeAtIndex } from './motion/skeleton';
import { FormLab } from './ui/FormLab';
import { Hud } from './ui/Hud';
import { LessonDone, PauseMenu, ResultScreen, TitleScreen } from './ui/Menus';
import type { MatchSettings } from './ui/Menus';
import { PlayerPicker } from './ui/PlayerPicker';
import { SkillPad } from './ui/SkillPad';
import { TapZone } from './ui/TapZone';
import { TouchPad } from './ui/TouchPad';
import { VideoImport } from './ui/VideoImport';
import { useBackGuard } from '../../components/use-back-guard';
import { useTennis } from './use-tennis';
import './styles.css';

export default function RealTennis() {
  const [custom, setCustom] = useState<FormEntry[]>(loadCustomForms);
  const [chosen, setChosen] = useState(loadChosen);
  const forms = useMemo(() => [...standardForms(), ...custom], [custom]);
  const playerSet = useMemo(() => buildSet(chosen, forms), [chosen, forms]);
  const { game, lab, host, fps, feedback, error, audio, light, setLight, showPath, togglePath, refresh, editLab, setInput, tapAt, toggleAudio, startAudio, retry, look, faces, picking, changeLook, setPicking } = useTennis(playerSet);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState('');
  const [settings, setSettings] = useState<MatchSettings | null>(null);
  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches);

  const [learned, setLearned] = useState({ simple: loadLearned(false), skill: loadLearned(true) });

  const start = (s: MatchSettings) => {
    if (s.simple || s.skill) {
      setLearned({ ...learned, [s.skill ? 'skill' : 'simple']: true });
      saveLearned(s.skill ?? false);
    }
    setSettings(s);
    setNotice('');
    game.start(s);
    startAudio();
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
  // 「戻る」は、試合中なら一時停止、一時停止中と結果の画面、選手を選ぶ画面ならタイトルへ
  useBackGuard((playing && game.phase !== 'paused') || picking, game.phase === 'title' && !picking, () => {
    if (picking) setPicking(false);
    else if (game.phase === 'paused' || game.phase === 'over') game.toTitle();
    else game.pause();
    refresh();
  });

  return (
    <main className="real-tennis" data-testid="real-tennis" data-phase={lab.active ? 'lab' : game.phase}>
      <div className="rt-canvas" ref={host} />
      <nav className="rt-bar" aria-label="ゲームの操作">
        <button type="button" aria-pressed={audio} onClick={toggleAudio}>音 {audio ? 'ON' : 'OFF'}</button>
        <button type="button" aria-pressed={light} onClick={() => setLight(!light)}>軽量</button>
        <button type="button" aria-pressed={showPath} onClick={togglePath}>軌道 {showPath ? 'ON' : 'OFF'}</button>
        {playing && <button type="button" onClick={() => { game.pause(); refresh(); }}>一時停止</button>}
      </nav>
      {playing && <Hud game={game} feedback={feedback} touch={touch} />}
      {playing && game.simple && !game.skill && game.phase !== 'paused' && <TapZone onTap={tapAt} />}
      {playing && game.skill && game.phase !== 'paused' && <SkillPad game={game} touch={touch} />}
      {playing && touch && !game.simple && game.phase !== 'paused' && (
        <TouchPad onMove={setInput} onShot={(s) => game.press(s)} />
      )}
      {!lab.active && game.phase === 'title' && (
        <TitleScreen hidden={picking} look={look} onPick={() => setPicking(true)} learned={learned} onStart={start} onLab={() => openLab(true)} onVideo={() => setImporting(true)} />
      )}
      {!lab.active && game.phase === 'title' && picking && <PlayerPicker look={look} faces={faces} onChange={changeLook} onClose={() => setPicking(false)} />}
      {!lab.active && game.phase === 'paused' && <PauseMenu simple={game.simple} skill={game.skill} touch={touch} onResume={() => { game.resume(); refresh(); }} onQuit={quit} />}
      {!lab.active && game.phase === 'over' && settings?.lesson && (
        <LessonDone skill={game.skill} onMatch={() => start({ ...settings, mode: 'match', lesson: false })} onAgain={() => start(settings)} onQuit={quit} />
      )}
      {!lab.active && game.phase === 'over' && settings && !settings.lesson && <ResultScreen game={game} full={!settings.simple && !settings.skill} onAgain={() => start(settings)} onQuit={quit} />}
      {lab.active && (
        <FormLab
          lab={lab} forms={forms} chosen={chosen} edit={editLab}
          onChoose={(s, id) => {
            const next = { ...chosen, [s]: id };
            setChosen(next);
            saveChosen(next);
          }}
          onDelete={(id) => {
            const next = custom.filter((f) => f.motion.id !== id);
            changeCustom(next);
            openLab(true, STANDARD[lab.motion.stroke]);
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
