/**
 * Finishes and closing scenes the browser couldn't save, held in memory until the page closes or a later save succeeds.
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

/** Closing scenes read through but not saved: a route id each, "" for spring's. */
export interface UnsavedEndings {
  adapter: StorageAdapter;
  reset: string | null | undefined;
  routes: string[];
}

let unsaved: Unsaved | null = null;
let endings: UnsavedEndings | null = null;
/** Bumped by every requested reset, so a finish queued before a reset can't put itself back. */
let generation = 0;

export const unsavedGeneration = () => generation;
export const unsavedFor = (adapter: StorageAdapter): Unsaved | null => (unsaved?.adapter === adapter ? unsaved : null);
/** null once they are saved, or storage shows they were reset. */
export function holdUnsaved(next: Unsaved | null): void {
  unsaved = next;
}
export const unsavedEndingsFor = (adapter: StorageAdapter): UnsavedEndings | null => (endings?.adapter === adapter ? endings : null);
export function holdUnsavedEndings(next: UnsavedEndings | null): void {
  endings = next;
}
/** Storage shows progress was reset: everything held is from before. */
export function forgetSession(): void {
  unsaved = null;
  endings = null;
}
/** The player reset progress. */
export function dropUnsaved(): void {
  forgetSession();
  generation++;
}
