/**
 * Versioned reads and writes shared by every feature save.
 *
 * The version number lives in its own key. Saves from before versions existed have no such key and
 * count as version 0; since their shape is already what version 1 expects, migrating them only
 * stamps the version. To change a shape later: bump CURRENT_VERSION and add a step to MIGRATIONS
 * that rewrites the raw keys it affects.
 */
import { getAdapter, type StorageAdapter } from "./adapter";
import { progressTransaction } from "./lock";
import { dropUnsaved } from "./session";
import { ACTIVE_KEYS, type KeySet } from "./keys";
import { RETIRED_SPRING_ROUTES, trimSpringBests } from "../village/progress";
import { NEIGHBOURHOODS } from "../village/data";

export const CURRENT_VERSION = 2;

/**
 * MIGRATIONS[n] upgrades a save from version n to n + 1. Each step must be idempotent: if storage
 * fails before the version is stamped, the step runs again next time.
 */
export const MIGRATIONS: Array<(a: StorageAdapter) => void | "defer"> = [
  () => {
    /* 0 -> 1: unversioned saves are already in the version 1 shape */
  },
  (a) => {
    // 1 -> 2: spring keeps its route ids, so completed lanes retain their exact scores.
    // Removing the retired ids leaves a formerly complete spring complete in villageProgress.
    // The ending key is deliberately untouched, including its seen state.
    const raw = (a.openStore?.() ?? a).getItem(ACTIVE_KEYS.STARS_KEY);
    if (raw === null) return;
    // A synchronous browser read must never write back its snapshot. Under
    // the lock this same migration rereads the current store from scratch.
    if (a.shared) return "defer";
    let save;
    try {
      save = JSON.parse(raw);
    } catch {
      return;
    }
    if (!save?.best || typeof save.best !== "object" || Array.isArray(save.best)) return;
    const spring = NEIGHBOURHOODS[0].routes;
    const finished = [...spring, ...RETIRED_SPRING_ROUTES].every((id) => save.best[id]?.stars > 0);
    const best = trimSpringBests(save.best);
    // Mark the surviving stamps as already shown for players who completed the old season.
    // Write this first: a storage failure can retry before the retired scores are removed.
    if (finished) {
      const villageRaw = a.getItem(ACTIVE_KEYS.VILLAGE_KEY);
      let village;
      try {
        village = JSON.parse(villageRaw ?? "{}");
      } catch {
        village = {};
      }
      if (!village || typeof village !== "object" || Array.isArray(village)) village = {};
      const stamped = Array.isArray(village.stamped) ? village.stamped.filter((id: unknown) => typeof id === "string") : [];
      village.stamped = [...new Set([...stamped.filter((id: string) => !RETIRED_SPRING_ROUTES.some((cut) => cut === id)), ...spring])];
      a.setItem(ACTIVE_KEYS.VILLAGE_KEY, JSON.stringify(village));
    }
    if (Object.keys(best).length !== Object.keys(save.best).length) a.setItem(ACTIVE_KEYS.STARS_KEY, JSON.stringify({ ...save, best }));
  },
];

/**
 * The stored version: 0 when the key is missing (a save from before versions), null when it can't be
 * known (the read threw, or the value is garbage).
 */
export function saveVersion(a: StorageAdapter = getAdapter()): number | null {
  try {
    const raw = (a.openStore?.() ?? a).getItem(ACTIVE_KEYS.VERSION_KEY);
    if (raw === null) return 0;
    return /^\d+$/.test(raw) ? Number(raw) : null;
  } catch {
    return null;
  }
}

export interface MigrateResult {
  /** The version found before migrating (null if unknown). */
  version: number | null;
  /** True only when storage is safe to write: version known, not newer, and every step plus the stamp succeeded (or none was needed). */
  ok: boolean;
}

const pendingMigrations = new WeakSet<StorageAdapter>();

function deferMigration(a: StorageAdapter) {
  if (a !== getAdapter() || pendingMigrations.has(a)) return;
  const generation = (a.openStore?.() ?? a).getItem(ACTIVE_KEYS.RESET_KEY);
  pendingMigrations.add(a);
  const result = progressTransaction((store) => {
    if (store.getItem(ACTIVE_KEYS.RESET_KEY) !== generation) return false;
    return migrate(store).ok;
  }, false);
  void Promise.resolve(result).finally(() => pendingMigrations.delete(a));
}

function runMigrations(a: StorageAdapter): MigrateResult & { deferred?: number } {
  const version = saveVersion(a);
  if (version === null || version > CURRENT_VERSION) return { version, ok: false };
  if (version === CURRENT_VERSION) return { version, ok: true };
  try {
    for (let v = version; v < CURRENT_VERSION; v++) {
      if (MIGRATIONS[v](a) === "defer") {
        deferMigration(a);
        return { version, ok: false, deferred: version };
      }
    }
    a.setItem(ACTIVE_KEYS.VERSION_KEY, String(CURRENT_VERSION));
  } catch {
    return { version, ok: false };
  }
  return { version, ok: true };
}

/**
 * Bring stored data up to CURRENT_VERSION. Data from a newer app, or of unknown version, is left
 * alone and reported as not ok, as is any failure part way (the next call tries again).
 */
export function migrate(a: StorageAdapter = getAdapter()): MigrateResult {
  const { version, ok } = runMigrations(a);
  return { version, ok };
}

/**
 * Migrate, then return what reads should see. A shared adapter defers the real migration to the
 * progress lock, which writes without a storage event in this tab. Reads still get the current
 * shape: the deferred steps are replayed on an in-memory overlay of `store`, and nothing is written.
 * Any other outcome (current, newer, unknown or failed) reads `store` as it is.
 */
export function migratedReader(a: StorageAdapter, store: Pick<StorageAdapter, "getItem"> = a): Pick<StorageAdapter, "getItem"> {
  const { deferred } = runMigrations(a);
  if (deferred === undefined) return store;
  const pending = new Map<string, string | null>();
  const overlay: StorageAdapter = {
    getItem: (key) => (pending.has(key) ? pending.get(key)! : store.getItem(key)),
    setItem: (key, value) => void pending.set(key, value),
    removeItem: (key) => void pending.set(key, null),
  };
  try {
    for (let v = deferred; v < CURRENT_VERSION; v++) MIGRATIONS[v](overlay);
  } catch {
    return store;
  }
  return overlay;
}

/**
 * Read one key's raw text. With no `store` it uses the shared adapter and migrates first; a `store`
 * passed in by a test is used as it is.
 */
export function readRaw(key: string, store?: Pick<StorageAdapter, "getItem"> | null): string | null {
  try {
    if (store !== undefined) return store?.getItem(key) ?? null;
    const a = getAdapter();
    return migratedReader(a).getItem(key);
  } catch {
    return null;
  }
}

/**
 * Write one key's raw text. With the shared adapter this migrates first, like readRaw, and refuses
 * to write unless migration fully succeeded: an unknown or newer version, or a failed migration,
 * means the data may be in a format this code doesn't understand (reads still return whatever is stored).
 */
export function writeRaw(key: string, value: string, store?: Pick<StorageAdapter, "setItem"> | null): void {
  try {
    if (store !== undefined) {
      store?.setItem(key, value);
      return;
    }
    const a = getAdapter();
    if (!migrate(a).ok) return; // never mutate storage unless the version is known and migration succeeded
    a.setItem(key, value);
  } catch {
    /* private mode: play without saving */
  }
}

/** Remove one key, under the same rules as writeRaw: never touch data whose version is unknown or newer. */
export function removeRaw(key: string): void {
  try {
    const a = getAdapter();
    if (migrate(a).ok) a.removeItem(key);
  } catch {
    /* blocked storage: nothing to remove */
  }
}

/**
 * Wipe all progress of the active pack (other packs' keys are never touched; sound and prefs are shared, so they go too, as before). Data keys go first; the version key is removed only if every data removal
 * succeeded, so surviving data is never left without its version marker. Returns whether everything
 * was cleared.
 *
 * The user may explicitly clear an unsupported save version. A per-pack reset marker
 * is separate from the cleared player data and invalidates rounds in older tabs.
 */
export function resetProgress(a: StorageAdapter = getAdapter(), keys: KeySet = ACTIVE_KEYS): boolean {
  dropUnsaved(); // the player asked: unsaved finishes go even if storage then refuses
  let ok = true;
  for (const k of keys.DATA_KEYS) {
    try {
      a.removeItem(k);
      if (a.getItem(k) !== null) ok = false;
    } catch {
      ok = false;
    }
  }
  try {
    // Fence off old writers even if an unrelated key failed to clear. Write
    // after removals so a quota-full store has room for the marker.
    const generation = crypto.getRandomValues(new Uint32Array(4)).join("-");
    a.setItem(keys.RESET_KEY, generation);
    if (!ok || a.getItem(keys.RESET_KEY) !== generation) return false;
    a.removeItem(keys.VERSION_KEY);
    if (a.getItem(keys.VERSION_KEY) !== null) return false;
  } catch {
    return false;
  }
  return true;
}
