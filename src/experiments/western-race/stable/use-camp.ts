/** レースまでの日々を進める。1 日ごとに牧場へ出て、戻ってから体調が変わる */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Horse } from '../race/horses';
import { openCamp, saveCamp } from './camp-store';
import { DAYS, changeOf, spend, walkSpeed } from './condition';
import type { Camp, Feed, Work } from './condition';
import type { StableView } from './scene';

/** 運動の速さ（毎秒 m）。軽い運動は速歩、強い運動は駈歩 */
const SPEED: Record<Work, number> = { rest: 0, light: 3.7, hard: 8 };
const DOING: Record<Work, string> = { rest: '馬房で、ゆっくり休ませています', light: '牧場で、軽く走らせています', hard: '牧場で、思いきり走らせています' };
/** 暗くなるまでと、運動や休みを眺める長さ（ミリ秒） */
const DUSK = 320;
const STAY: Record<Work, number> = { rest: 2600, light: 5200, hard: 5200 };

/** show は、描画側が読む画面の状態を書き換える */
export function useCamp(horse: Horse, show: (change: Partial<StableView>) => void) {
  const [camp, setCamp] = useState<Camp>(() => openCamp(horse.id));
  const [work, setWork] = useState<Work>('light');
  const [feed, setFeed] = useState<Feed>('mixed');
  /** 今している運動か休み */
  const [doing, setDoing] = useState<string | null>(null);
  const [walking, setWalking] = useState(false);
  /** 今日の歩き方を見たか */
  const [walked, setWalked] = useState(false);
  const [news, setNews] = useState('');
  const [veil, setVeil] = useState(false);
  const timer = useRef(0);
  /** 1 日の終わりにすること。途中でとばしても、同じ所へ着く */
  const evening = useRef<(() => void) | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const later = useCallback((f: () => void, wait: number) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(f, wait);
  }, []);
  /** いちど暗くして、場面を替える */
  const through = useCallback((change: () => void) => {
    setVeil(true);
    later(() => { change(); setVeil(false); }, DUSK);
  }, [later]);
  const go = useCallback((speed: number) => show({ outing: speed }), [show]);

  const stay = useCallback(() => {
    clearTimeout(timer.current);
    evening.current = null;
    go(0);
    setWalking(false);
    setDoing(null);
    setVeil(false);
  }, [go]);
  const walk = () => {
    if (walking) { through(() => { go(0); setWalking(false); }); return; }
    through(() => { go(walkSpeed(camp)); setWalking(true); setWalked(true); });
  };
  const pass = () => {
    if (doing || camp.day >= DAYS) return;
    const after: Camp = { ...spend(camp, work, feed, horse), day: camp.day + 1 };
    // 先に残す。途中で画面を離れても、この日は済んでいる
    saveCamp(horse.id, after);
    const finish = () => through(() => {
      evening.current = null;
      go(0);
      show({ shape: after });
      setCamp(after);
      setNews(changeOf(camp, after));
      setWalked(false);
      setDoing(null);
    });
    evening.current = finish;
    setNews('');
    setDoing(DOING[work]);
    through(() => { go(SPEED[work]); setWalking(false); later(finish, STAY[work]); });
  };
  const skip = () => { const end = evening.current; evening.current = null; end?.(); };
  /** 別の馬の馬房へ移る */
  const meet = useCallback((next: Horse) => {
    stay();
    const c = openCamp(next.id);
    show({ shape: c });
    setCamp(c);
    setNews('');
    setWalked(false);
  }, [stay, show]);
  return { camp, work, feed, doing, walking, walked, news, veil, setWork, setFeed, walk, pass, skip, stay, meet };
}
export type CampControls = ReturnType<typeof useCamp>;
