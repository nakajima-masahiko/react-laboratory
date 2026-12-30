import { memo, useLayoutEffect, useRef, useState } from 'react';
import { frame, position, stations, type Train } from './engine';
import { serviceState, clock, label, late } from './presentation';

const symbols = {
  走行中: ['go', 'M6 4v16l13-8z'],
  乗降中: ['doors', 'M4 20V4h16v16M12 4v16M8 10v3m8-3v3'],
  停車中: ['stop', 'M8 5v14m8-14v14'],
  発車準備: ['ready', 'M4 12h16m-6-6 6 6-6 6M4 5v14'],
  快速通過待ち: ['wait', 'M5 3h14M5 21h14M7 3v5l10 8v5M17 3v5L7 16v5'],
  信号待ち: ['signal', 'M7 13V7a5 5 0 0 1 10 0v6a5 5 0 0 1-10 0M12 18v4M11 7h2m-2 6h2'],
  始発抑止: ['wait', 'M12 3 2 20h20zM12 10v3m0 3v.1'],
  入線前: ['idle', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2'],
  運行終了: ['idle', 'M4 12l5 5L20 6'],
};
function State({ state, compact = false }: { state: keyof typeof symbols; compact?: boolean }) {
  const [tone, path] = symbols[state];
  return (
    <span className="rw-state" data-tone={tone}>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d={path} />
      </svg>
      {!compact && state}
    </span>
  );
}
function Service({ train }: { train: Train }) {
  return (
    <span className="rw-service" data-fast={train.s.fast}>
      {label(train)}
    </span>
  );
}
type Props = {
  trains: Train[];
  plan: Train[];
  selected: number;
  time: number;
  pick: (index: number) => void;
  onOpen: () => void;
};
function detail(t: Train, plan: Train, time: number) {
  const f = frame(t, time);
  if (!f) return time < t.begin ? clock(t.s.start).slice(0, 5) + ' 発' : '';
  const delay = late(t, plan, time);
  const place =
    f.next < 0 ? '留置線へ' : stations[f.next] + (f.x === position(t.s, f.next * 2000) ? '駅' : 'へ');
  return place + (delay ? ' +' + delay + '秒' : '');
}
function Board({ trains, plan, selected, time, pick, close }: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  const [groups] = useState(() => {
    const rows: number[][] = [[], [], []];
    trains.forEach((t, i) => rows[frame(t, time) ? 0 : time < t.begin ? 1 : 2].push(i));
    rows[1].sort((a, b) => trains[a].s.start - trains[b].s.start);
    return rows;
  });
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    active.current?.focus();
    active.current?.scrollIntoView({ block: 'center' });
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label="列車を選択"
      className="rw-board"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.rw-option'));
        const i = buttons.indexOf(e.target as HTMLButtonElement);
        const next = (
          { Home: 0, End: buttons.length - 1, ArrowDown: i + 1, ArrowUp: i - 1 } as Record<string, number>
        )[e.key];
        if (next !== undefined) {
          e.preventDefault();
          buttons[next]?.focus();
        }
      }}
    >
      <div>
        <div className="rw-board-title">
          <strong>列車を選択</strong>
          <small>運行 {clock(time)}</small>
          <button onClick={close}>閉じる</button>
        </div>
        <div className="rw-list">
          {groups.map(
            (group, g) =>
              group.length > 0 && (
                <section key={g}>
                  <h3>
                    {['運行中', 'これから発車', '運行終了'][g]} · {group.length}
                  </h3>
                  {group.map((i) => {
                    const t = trains[i];
                    return (
                      <button
                        key={i}
                        className="rw-option"
                        ref={i === selected ? active : null}
                        aria-current={i === selected}
                        onClick={() => {
                          pick(i);
                          close();
                        }}
                      >
                        <State state={serviceState(t, time)} />
                        <Service train={t} />
                        <small>{detail(t, plan[i], time)}</small>
                      </button>
                    );
                  })}
                </section>
              ),
          )}
        </div>
        <small>開いた時点のグループ順で運行状態を更新</small>
      </div>
    </dialog>
  );
}
export const TrainPicker = memo(function TrainPicker(props: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const t = props.trains[props.selected];
  const state = serviceState(t, props.time);
  return (
    <>
      <button
        ref={trigger}
        aria-label={'列車を選択 ' + label(t) + ' ' + state}
        title={state}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="rw-train"
        onClick={() => {
          props.onOpen();
          setOpen(true);
        }}
      >
        <State state={state} compact />
        <Service train={t} />
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <Board
          {...props}
          close={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
        />
      )}
    </>
  );
});
