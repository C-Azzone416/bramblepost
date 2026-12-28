/**
 * Whether the closing scene has been seen, under `bramblepost-ending-v1` through the save module.
 * Shape: { seen: boolean, routes?: string[] }; seen preserves spring saves. Never throws. A scene that can't be saved
 * counts as seen until the page closes (not with a caller's own `store`). Reset clears it with the rest.
 */
import { ACTIVE_KEYS, ENDING_KEY } from "../save/keys";
import { migratedReader, readRaw, writeRaw } from "../save/core";
import { getAdapter, type StorageAdapter } from "../save/adapter";
import { holdUnsavedEndings, unsavedEndingsFor } from "../save/session";

export type Store = Pick<Storage, "getItem" | "setItem">;

function plainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}

function parse(raw: string | null): Record<string, unknown> {
  try {
    const p: unknown = raw ? JSON.parse(raw) : {};
    return plainObject(p) ? p : {}; // replace a corrupt value
  } catch {
    return {};
  }
}

/** `previous` with this scene marked: a route's, or spring's when there is no route. */
function mark(previous: Record<string, unknown>, route?: string): Record<string, unknown> {
  const routes = Array.isArray(previous.routes) && previous.routes.every((r) => typeof r === "string") ? previous.routes : [];
  return route ? { ...previous, routes: [...new Set([...routes, route])] } : { ...previous, seen: true };
}

/** The reset marker, or undefined when storage can't be read. */
function resetMarker(adapter: StorageAdapter): string | null | undefined {
  try {
    return (adapter.openStore?.() ?? adapter).getItem(ACTIVE_KEYS.RESET_KEY);
  } catch {
    return undefined;
  }
}

/** This session's unsaved scenes, dropped first if progress has been reset since. */
function unsaved(): string[] {
  const adapter = getAdapter();
  const held = unsavedEndingsFor(adapter);
  if (!held) return [];
  const reset = resetMarker(adapter);
  if (reset !== undefined) {
    if (held.reset !== undefined && held.reset !== reset) {
      holdUnsavedEndings(null);
      return [];
    }
    held.reset = reset;
  }
  return held.routes;
}

export function endingSeen(store?: Store | null, route?: string): boolean {
  if (store === undefined && unsaved().includes(route ?? "")) return true;
  const p = parse(readRaw(ENDING_KEY, store));
  return route ? Array.isArray(p.routes) && p.routes.includes(route) : p.seen === true;
}

export function markEndingSeen(store?: Store | null, route?: string): void {
  if (store !== undefined) {
    writeRaw(ENDING_KEY, JSON.stringify(mark(parse(readRaw(ENDING_KEY, store)), route)), store);
    return;
  }
  write([...new Set([...unsaved(), route ?? ""])]); // with any earlier ones that couldn't be saved
}

/** Try again to save this session's unsaved scenes. */
export function saveHeldEndings(): void {
  const routes = unsaved();
  if (routes.length) write(routes);
}

/** Whether a scene read this session is still only in memory. */
export const endingHeld = () => unsaved().length > 0;

/** Save these scenes, holding them all if the write can't be confirmed. */
function write(routes: string[]): void {
  const adapter = getAdapter();
  try {
    // Read directly: never replace the stored value after a failed read.
    const raw = migratedReader(adapter, adapter.openStore?.() ?? adapter).getItem(ENDING_KEY);
    const next = JSON.stringify(routes.reduce((p, r) => mark(p, r), parse(raw)));
    writeRaw(ENDING_KEY, next);
    if (readRaw(ENDING_KEY) === next) return holdUnsavedEndings(null);
  } catch {
    /* blocked or full: held below */
  }
  holdUnsavedEndings({ adapter, reset: resetMarker(adapter), routes });
}
