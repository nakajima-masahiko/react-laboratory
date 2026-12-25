import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { courseById } from "./courses";
import { older } from "./replay";
import { deleteRun, KEEP, listRuns, type Kept } from "./replay-store";
import { paces } from "./pace";
import { weathers } from "./weather";

const day = new Intl.DateTimeFormat("ja-JP", {
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const title = (r: Kept) => `${courseById(r.course).name} ${day.format(r.at)}`;

// The runs kept on this device (#154): pick one to watch it, or delete it.
export function ReplayList({
  onPick,
  onClose,
}: {
  onPick: (run: Kept) => void;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const [runs, setRuns] = useState<Kept[] | null>(null);
  const [problem, setProblem] = useState("");
  // The run whose delete button was pressed once.
  const [doomed, setDoomed] = useState<number | null>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus();
    let here = true;
    listRuns().then(
      (list) => here && setRuns(list),
      () => here && setProblem("この端末では滑走の記録を読み込めません。"),
    );
    return () => {
      here = false;
      before?.focus();
    };
  }, []);
  // The game behind listens on the window: R there would start a run.
  const keys = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") onClose();
  };
  const remove = async (id: number) => {
    if (doomed !== id) return setDoomed(id);
    try {
      await deleteRun(id);
      setRuns((list) => list?.filter((r) => r.id !== id) ?? null);
      close.current?.focus();
    } catch {
      setProblem("削除できませんでした。");
    }
    setDoomed(null);
  };
  return (
    <div
      className="wd-map"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wd-replays-title"
      data-testid="wd-replays"
      onKeyDown={keys}
    >
      <div className="wd-map-card wd-rival-card">
        <header>
          <h2 id="wd-replays-title">リプレイ</h2>
          <button ref={close} className="wd-map-close" onClick={onClose} aria-label="閉じる">
            ×
          </button>
        </header>
        <p>
          レースとフリーライドの滑りを、この端末に新しい順で {KEEP} 本まで残します。
        </p>
        {problem && <p role="alert">{problem}</p>}
        {!problem && !runs && <p role="status">読み込み中…</p>}
        {runs?.length === 0 && (
          <p data-testid="wd-replays-empty">
            まだありません。麓まで滑ると、ここに残ります。
          </p>
        )}
        {!!runs?.length && (
          <ul className="wd-replay-list">
            {runs.map((r) => (
              <li key={r.id} data-testid="wd-replay-item">
                <button
                  className="wd-replay-pick"
                  aria-label={`${title(r)} を再生`}
                  onClick={() => onPick(r)}
                >
                  <b>{courseById(r.course).name}</b>
                  <em>
                    {r.mode === "race"
                      ? `${r.run.score.toFixed(2)} 秒`
                      : `${r.tricks.toLocaleString("en-US")} 点`}
                  </em>
                  <small>
                    {day.format(r.at)} · {weathers[r.weather].label} ·{" "}
                    {r.pace && `${paces[r.pace].label} · `}
                    {r.mode === "race" ? "レース" : "フリーライド"}
                    {older(r) && " · 以前の版"}
                  </small>
                </button>
                <button
                  className="wd-replay-delete"
                  aria-label={`${title(r)} を${doomed === r.id ? "本当に" : ""}削除`}
                  data-sure={doomed === r.id}
                  onClick={() => remove(r.id)}
                >
                  {doomed === r.id ? "本当に？" : "削除"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
