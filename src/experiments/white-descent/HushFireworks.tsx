import { useEffect, useState } from "react";
import { SHOW } from "./party-scene";

/** While the fireworks of the festival last: a button that ends them. */
export function HushFireworks({ onHush }: { onHush: () => void }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const start = setTimeout(() => setOn(true), SHOW.from * 1000),
      end = setTimeout(() => setOn(false), (SHOW.from + SHOW.long) * 1000);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, []);
  if (!on) return null;
  return (
    <button
      className="wd-hush"
      onClick={() => {
        setOn(false);
        onHush();
      }}
    >
      花火をとばす
    </button>
  );
}
