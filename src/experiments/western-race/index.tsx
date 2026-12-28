import { Suspense, lazy, useState } from 'react';
import { readChoice } from './race/choice';
import type { Aim } from './ui/advice';
import { RaceScreen } from './ui/RaceScreen';
import './styles.css';

const LabScreen = lazy(() => import('./lab/LabScreen'));
const StableScreen = lazy(() => import('./stable/StableScreen'));

type Place = 'race' | 'lab' | 'stable';

export default function WesternRace() {
  const [place, setPlace] = useState<Place>('race');
  // 次のレースの目標は、厩舎へ寄っても忘れない
  const [aim, setAim] = useState<Aim | null>(null);
  const back = () => setPlace('race');
  if (place === 'race') return <RaceScreen aim={aim} onAim={setAim} onLab={() => setPlace('lab')} onStable={() => setPlace('stable')} />;
  return (
    <Suspense fallback={<main className="western-race"><p className="wr-wait" role="status">用意しています…</p></main>}>
      {place === 'lab' ? <LabScreen pair={readChoice()} onExit={back} /> : <StableScreen pair={readChoice()} onExit={back} />}
    </Suspense>
  );
}
