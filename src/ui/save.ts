/** Best stars per route, kept in this browser's localStorage only. */

import { ACTIVE_KEYS, STARS_KEY } from "../save/keys";
import { migrate, migratedReader, writeRaw } from "../save/core";
import { getAdapter, type StorageAdapter } from "../save/adapter";
import { progressTransaction } from "../save/transaction";

export const SAVE_KEY = STARS_KEY;

export interface Best {
  stars: number;
  moves: number;
}
export interface SaveData {
  best: Record<string, Best>;
}

function validBest(value: unknown): value is Best {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const { stars, moves } = value as Partial<Best>;
  return typeof stars === "number" && Number.isInteger(stars) && stars >= 1 && stars <= 3 &&
    typeof moves === "number" && Number.isSafeInteger(moves) && moves > 0;
}

/** Recover valid siblings independently. Never hand a scalar or array to the finish flow. */
function decodeSave(raw: string | null): SaveData {
  const best: Record<string, Best> = {};
  try {
    const data: unknown = raw && JSON.parse(raw);
    if (data && typeof data === "object" && "best" in data && data.best &&
        typeof data.best === "object" && !Array.isArray(data.best)) {
      for (const [id, value] of Object.entries(data.best)) {
        if (id && !Object.hasOwn(Object.prototype, id) && validBest(value)) best[id] = value;
      }
    }
  } catch {
    // Invalid JSON. Recover a writable map when the next route finishes.
  }
  return { best };
}

// Metadata belongs to the in-memory snapshot, never to the public save format.
// In particular a delayed completion cannot follow an adapter switch.
const snapshots = new WeakMap<SaveData, { adapter: StorageAdapter; reset: string | null; revoked?: boolean }>();

function readSnapshot(): SaveData | null {
  const adapter = getAdapter();
  try {
    const store = adapter.openStore?.() ?? adapter;
    // Newer formats are still readable. A migration deferred to the lock is
    // already applied here, so this snapshot matches what the lock will write.
    const reader = migratedReader(adapter, store);
    const reset = store.getItem(ACTIVE_KEYS.RESET_KEY);
    const data = decodeSave(reader.getItem(SAVE_KEY));
    snapshots.set(data, { adapter, reset });
    return data;
  } catch {
    return null;
  }
}

export function loadSave(): SaveData {
  const snapshot = readSnapshot();
  if (snapshot) return snapshot;
  // If the data read failed, still remember the reset boundary when possible.
  const empty: SaveData = { best: {} };
  const adapter = getAdapter();
  try {
    snapshots.set(empty, { adapter, reset: adapter.getItem(ACTIVE_KEYS.RESET_KEY) });
  } catch {
    snapshots.set(empty, { adapter, reset: null });
  }
  return empty;
}

/** An external reset invalidates a round even if no storage event was delivered. */
export function refreshSave(save: SaveData, cleared = false): "changed" | "reset" | "unchanged" {
  const fresh = readSnapshot();
  if (!fresh) return "unchanged";
  const previous = snapshots.get(save);
  const current = snapshots.get(fresh)!;
  const reset = cleared || previous && (previous.reset !== current.reset || previous.adapter !== current.adapter ||
    (Object.keys(save.best).length > 0 && !Object.keys(fresh.best).length));
  if (reset && previous) previous.revoked = true;
  const changed = JSON.stringify(save.best) !== JSON.stringify(fresh.best);
  snapshots.set(save, current);
  save.best = fresh.best;
  return reset ? "reset" : changed ? "changed" : "unchanged";
}

/** Raw replacement for migration tests. Gameplay commits individual finishes below. */
export function persist(save: SaveData): void {
  try {
    writeRaw(SAVE_KEY, JSON.stringify(save));
  } catch {
    /* ignore */
  }
}

export type SaveResult = "first" | "replay" | "reset" | "failed";

/** Merge only this finish into a fresh snapshot under the same lock as reset. */
export function recordBest(save: SaveData, id: string, stars: number, moves: number): SaveResult | Promise<SaveResult> {
  const previous = snapshots.get(save);
  const owner = getAdapter();
  return progressTransaction<SaveResult>((adapter) => {
    try {
      const reset = adapter.getItem(ACTIVE_KEYS.RESET_KEY);
      if (previous && (previous.revoked || previous.adapter !== owner || previous.reset !== reset)) return "reset";
      if (!migrate(adapter).ok) return "failed";
      // Read directly, since readRaw's empty fallback cannot distinguish a
      // failed read from an empty store. Never replace data after a failed read.
      const raw = adapter.getItem(SAVE_KEY);
      if (raw === null && Object.keys(save.best).length) return "reset";
      const { best } = decodeSave(raw);
      const prev = best[id];
      if (!prev || stars > prev.stars || (stars === prev.stars && moves < prev.moves)) {
        best[id] = { stars, moves };
        const updated = JSON.stringify({ best });
        adapter.setItem(SAVE_KEY, updated);
        if (adapter.getItem(SAVE_KEY) !== updated) return "failed";
      }
      save.best = best;
      snapshots.set(save, { adapter: owner, reset });
      return prev ? "replay" : "first";
    } catch {
      // Don't acknowledge an in-memory best until the write is confirmed.
      return "failed";
    }
  }, "failed");
}
