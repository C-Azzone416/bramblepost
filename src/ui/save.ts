/** Best stars per route, kept in this browser's localStorage only. */

import { ACTIVE_KEYS, STARS_KEY } from "../save/keys";
import { migrate, migratedReader, writeRaw } from "../save/core";
import { getAdapter, type StorageAdapter } from "../save/adapter";
import { progressTransaction } from "../save/transaction";
import { endingHeld, saveHeldEndings } from "../door/endingSave";
import { dropUnsaved, forgetSession, holdUnsaved, holdUnsavedEndings, unsavedFor, unsavedGeneration } from "../save/session";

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

function better(a: Best, b: Best | undefined): boolean {
  return !b || a.stars > b.stars || (a.stars === b.stars && a.moves < b.moves);
}

/** `best` with each of `more` that beats it. */
function merge(best: Record<string, Best>, more: Record<string, Best> = {}): Record<string, Best> {
  const out = { ...best };
  for (const [id, value] of Object.entries(more)) if (better(value, out[id])) out[id] = value;
  return out;
}

/** This session's unsaved finishes, dropped first if what was just read shows a reset since. */
function unsavedBest(adapter: StorageAdapter, reset: string | null, stored: boolean): Record<string, Best> | undefined {
  const held = unsavedFor(adapter);
  if (!held) return;
  if ((held.reset !== undefined && held.reset !== reset) || (held.stored && !stored)) return void forgetSession();
  held.reset = reset;
  held.stored = stored;
  return held.best;
}

const hasAny = (best: Record<string, Best>) => Object.keys(best).length > 0;

// Metadata belongs to the in-memory snapshot, never to the public save format.
// In particular a delayed completion cannot follow an adapter switch.
// `stored` is whether storage itself held bests: unsaved finishes in the snapshot don't count.
// `reset` is undefined when storage couldn't be read at all.
const snapshots = new WeakMap<SaveData, { adapter: StorageAdapter; reset: string | null | undefined; stored: boolean; revoked?: boolean }>();

function readSnapshot(): SaveData | null {
  const adapter = getAdapter();
  try {
    const store = adapter.openStore?.() ?? adapter;
    // Newer formats are still readable. A migration deferred to the lock is
    // already applied here, so this snapshot matches what the lock will write.
    const reader = migratedReader(adapter, store);
    const reset = store.getItem(ACTIVE_KEYS.RESET_KEY);
    const data = decodeSave(reader.getItem(SAVE_KEY));
    const stored = hasAny(data.best);
    data.best = merge(data.best, unsavedBest(adapter, reset, stored));
    snapshots.set(data, { adapter, reset, stored });
    return data;
  } catch {
    return null;
  }
}

export function loadSave(): SaveData {
  const snapshot = readSnapshot();
  if (snapshot) return snapshot;
  // If the data read failed, still remember the reset boundary when possible.
  const adapter = getAdapter();
  const empty: SaveData = { best: merge({}, unsavedFor(adapter)?.best) };
  let reset: string | null | undefined;
  try {
    reset = (adapter.openStore?.() ?? adapter).getItem(ACTIVE_KEYS.RESET_KEY);
  } catch {
    reset = undefined;
  }
  snapshots.set(empty, { adapter, reset, stored: false });
  return empty;
}

/** An external reset invalidates a round even if no storage event was delivered. */
export function refreshSave(save: SaveData, cleared = false): "changed" | "reset" | "unchanged" {
  if (cleared) dropUnsaved();
  const fresh = readSnapshot();
  if (!fresh) return "unchanged";
  const previous = snapshots.get(save);
  const current = snapshots.get(fresh)!;
  const reset = cleared || previous && ((previous.reset !== undefined && previous.reset !== current.reset) ||
    previous.adapter !== current.adapter || (previous.stored && !current.stored));
  if (reset && previous) previous.revoked = true;
  if (reset) holdUnsavedEndings(null);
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

/**
 * Merge this finish, and any this session couldn't save, into a fresh snapshot under the same lock as reset.
 * Once it is stored, unsaved closing scenes are written too.
 * A "failed" finish is held for this session; `save` only ever gains confirmed records.
 */
export function recordBest(save: SaveData, id: string, stars: number, moves: number): SaveResult | Promise<SaveResult> {
  const previous = snapshots.get(save);
  const owner = getAdapter();
  const generation = unsavedGeneration();
  const finish = { [id]: { stars, moves } };
  const keep = (result: SaveResult): SaveResult => {
    if (result !== "failed" || previous?.revoked || getAdapter() !== owner || unsavedGeneration() !== generation) return result;
    const held = unsavedFor(owner);
    const best = merge(held?.best ?? {}, finish);
    holdUnsaved({ adapter: owner, reset: held ? held.reset : previous?.reset, stored: held?.stored ?? previous?.stored ?? false, best });
    return result;
  };
  const result = progressTransaction<SaveResult>((adapter) => {
    try {
      const reset = adapter.getItem(ACTIVE_KEYS.RESET_KEY);
      if (previous && (previous.revoked || previous.adapter !== owner ||
          (previous.reset !== undefined && previous.reset !== reset))) return "reset";
      if (!migrate(adapter).ok) return "failed";
      // Read directly, since readRaw's empty fallback cannot distinguish a
      // failed read from an empty store. Never replace data after a failed read.
      const raw = adapter.getItem(SAVE_KEY);
      if (raw === null && previous?.stored) return "reset";
      const { best } = decodeSave(raw);
      const held = unsavedBest(owner, reset, hasAny(best));
      const known = !!best[id];
      const next = merge(best, merge(held ?? {}, finish));
      if (JSON.stringify(next) !== JSON.stringify(best)) {
        const updated = JSON.stringify({ best: next });
        adapter.setItem(SAVE_KEY, updated);
        if (adapter.getItem(SAVE_KEY) !== updated) return "failed";
      }
      if (held) holdUnsaved(null);
      save.best = next;
      snapshots.set(save, { adapter: owner, reset, stored: true });
      saveHeldEndings();
      return known ? "replay" : "first";
    } catch {
      // Don't acknowledge an in-memory best until the write is confirmed.
      return "failed";
    }
  }, "failed");
  return result instanceof Promise ? result.then(keep) : keep(result);
}

/** `best` plus the finishes this session couldn't save: what the player has done so far. */
export function withUnsaved(best: Record<string, Best>): Record<string, Best> {
  return merge(best, unsavedFor(getAdapter())?.best);
}

/** What is only in memory: finishes, else closing scenes, else nothing. */
export function held(): "finish" | "ending" | null {
  return unsavedFor(getAdapter()) ? "finish" : endingHeld() ? "ending" : null;
}

/** Whether this route's finish is only held in memory. */
export function isUnsaved(id: string): boolean {
  return !!unsavedFor(getAdapter())?.best[id];
}
