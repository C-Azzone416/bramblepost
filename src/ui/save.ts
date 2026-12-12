/** Best stars per route, kept in this browser's localStorage only. */

import { STARS_KEY } from "../save/keys";
import { readRaw, writeRaw } from "../save/core";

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

export function loadSave(): SaveData {
  return decodeSave(readRaw(SAVE_KEY));
}

export function persist(save: SaveData): void {
  try {
    writeRaw(SAVE_KEY, JSON.stringify(save));
  } catch {
    /* ignore */
  }
}

/** Record a finish if it beats the saved best. */
export function recordBest(save: SaveData, id: string, stars: number, moves: number): void {
  const prev = save.best[id];
  if (!prev || stars > prev.stars || (stars === prev.stars && moves < prev.moves)) {
    save.best[id] = { stars, moves };
    persist(save);
  }
}
