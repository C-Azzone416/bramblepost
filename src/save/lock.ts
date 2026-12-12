import { getAdapter, type StorageAdapter } from "./adapter";
import { STARS_KEY } from "./keys";

// Only the browser adapter shares a store between tabs. Both reset and a finish
// must acquire the same origin-wide lock, including the initial read. Keep
// isolated adapter operations synchronous for native hosts and in-memory stores.
export function progressTransaction<T>(operation: (adapter: StorageAdapter) => T, unavailable: T): T | Promise<T> {
  const adapter = getAdapter();
  const run = () => {
    if (getAdapter() !== adapter) return unavailable;
    try {
      const store = adapter.openStore?.() ?? adapter;
      // Inside the lock migrations must see ordinary storage, even when the
      // shared adapter does not supply a dedicated underlying store.
      return operation(store.shared ? {
        getItem: (key) => store.getItem(key),
        setItem: (key, value) => store.setItem(key, value),
        removeItem: (key) => store.removeItem(key),
      } : store);
    } catch {
      return unavailable;
    }
  };
  if (!adapter.shared) return run();
  try {
    if (window.navigator.locks) return window.navigator.locks.request(STARS_KEY, run).catch(() => unavailable);
    if (window.indexedDB) return withDatabaseLock(run).catch(() => unavailable);
  } catch {
    // A sandbox may expose the API but deny access. Never guess that we're the only writer.
  }
  return unavailable;
}

// Browsers without Web Locks can serialize synchronous localStorage operations
// inside an exclusive IndexedDB transaction. The database stores no player data.
function withDatabaseLock<T>(run: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = window.indexedDB.open("bramblepost-save-lock", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("mutex");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("mutex", "readwrite");
        tx.onabort = () => reject(tx.error);
        const ready = tx.objectStore("mutex").get(STARS_KEY);
        ready.onsuccess = () => {
          try {
            resolve(run());
          } catch (error) {
            reject(error);
          }
        };
      } catch (error) {
        reject(error);
      } finally {
        db.close(); // active transactions finish before the connection closes
      }
    };
  });
}
