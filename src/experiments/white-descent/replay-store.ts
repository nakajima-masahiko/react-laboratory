import { readSaved, type SavedRun } from "./replay";

// The history of runs (#154), in IndexedDB on this device only. Best times,
// their ghosts and the settings stay in localStorage (records.ts), so
// nothing that happens here can lose them. Storage can be missing, blocked
// or full: every call then rejects and the game goes on without it.
const NAME = "white-descent";
const RUNS = "runs";
/** Beyond this many the oldest go. */
export const KEEP = 50;
export type Kept = SavedRun & { id: number };

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    // A later schema adds its step here and leaves the runs in place.
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(RUNS))
        request.result.createObjectStore(RUNS, { autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("blocked"));
  });

// One transaction; settled only once it is on disk, or has failed whole.
async function within<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore, done: (value: T) => void) => void,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(RUNS, mode);
      let value: T;
      t.oncomplete = () => resolve(value);
      t.onabort = () => reject(t.error ?? new Error("aborted"));
      work(t.objectStore(RUNS), (v) => (value = v));
    });
  } finally {
    db.close();
  }
}

// The save still under way, so a list opened right after the finish has it.
let saving: Promise<unknown> = Promise.resolve();
export function saveRun(run: SavedRun): Promise<void> {
  const saved = within<void>("readwrite", (store) => {
    store.add(run);
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      for (const key of keys.result.slice(0, -KEEP)) store.delete(key);
    };
  });
  saving = saved.catch(() => {});
  return saved;
}

/** Every run that can be played, the latest first. Others are left alone. */
export async function listRuns(): Promise<Kept[]> {
  await saving;
  return within<Kept[]>("readonly", (store, done) => {
    const list: Kept[] = [];
    const cursor = store.openCursor(null, "prev");
    cursor.onsuccess = () => {
      const at = cursor.result;
      if (!at) return done(list);
      const run = readSaved(at.value);
      if (run) list.push({ ...run, id: Number(at.key) });
      at.continue();
    };
  });
}

export const deleteRun = (id: number) =>
  within<void>("readwrite", (store) => {
    store.delete(id);
  });
