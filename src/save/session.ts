/**
 * Finishes the browser couldn't save, held in memory until the page closes or a later save succeeds.
 * Kept apart from the stored data so an empty store is never mistaken for one that lost them.
 */
import type { StorageAdapter } from "./adapter";

export interface Unsaved {
  adapter: StorageAdapter;
  /** The reset marker they were earned under; undefined while storage has never been readable. */
  reset: string | null | undefined;
  /** Storage has held bests since, so finding none means it was cleared. */
  stored: boolean;
  best: Record<string, { stars: number; moves: number }>;
}

let unsaved: Unsaved | null = null;
/** Bumped by every requested reset, so a finish queued before a reset can't put itself back. */
let generation = 0;

export const unsavedGeneration = () => generation;
export const unsavedFor = (adapter: StorageAdapter): Unsaved | null => (unsaved?.adapter === adapter ? unsaved : null);
/** null once they are saved, or storage shows they were reset. */
export function holdUnsaved(next: Unsaved | null): void {
  unsaved = next;
}
/** The player reset progress. */
export function dropUnsaved(): void {
  unsaved = null;
  generation++;
}
