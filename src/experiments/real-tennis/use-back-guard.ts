import { useEffect, useRef } from 'react';

const marked = () => Boolean((history.state as { rtGuard?: boolean } | null)?.rtGuard);

/**
 * 試合中に端末の「戻る」が働いても、ページを離れないようにする。
 * 同じ URL の履歴を 1 つ積んでおき、「戻る」ではそれだけが消えるようにして onBack を呼ぶ。
 *
 * 履歴を積むのは play が true になった時だけ(開始や再開のボタンを押した直後)。
 * Chrome は、利用者の操作なしに積まれた履歴を「戻る」で飛ばすため、onBack の中では積み直さない。
 */
export function useBackGuard(play: boolean, title: boolean, onBack: () => void): void {
  const back = useRef(onBack);
  useEffect(() => { back.current = onBack; });

  useEffect(() => {
    // HashRouter が使う state は残したまま、目印だけを足す
    if (play && !marked()) history.pushState({ ...history.state, rtGuard: true }, '');
  }, [play]);

  useEffect(() => {
    if (title) {
      // 画面のボタンでタイトルへ戻った時は、積んだ履歴を片づける
      if (marked()) history.back();
      return;
    }
    const pop = () => { if (!marked()) back.current(); };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, [title]);
}
