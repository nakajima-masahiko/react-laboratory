import { Suspense, lazy, useState } from 'react';
import { RaceScreen } from './ui/RaceScreen';
import './styles.css';

const LabScreen = lazy(() => import('./lab/LabScreen'));

export default function WesternRace() {
  const [lab, setLab] = useState(false);
  if (!lab) return <RaceScreen onLab={() => setLab(true)} />;
  return (
    <Suspense fallback={<main className="western-race"><p className="wr-wait" role="status">用意しています…</p></main>}>
      <LabScreen onExit={() => setLab(false)} />
    </Suspense>
  );
}
