/**
 * The half-played route, kept under its own key so a reload or a closed page can carry on (#207).
 *
 * One route at a time. Only the satchel order and the moves are stored: loading replays them through the
 * engine, so the board, deliveries and undo history are rebuilt by the real rules and a damaged save can
 * never put the game in a state those rules don't allow. Nothing here touches best stars. Never throws.
 */
import { defaultOrder, deliverChain, gustMove, legal, orderProblem, parse, slide, step, teapot, type Board, type Move } from "../engine";
import type { Route } from "../levels";
import { getAdapter, type StorageAdapter } from "../save/adapter";
import { readRaw, removeRaw, writeRaw } from "../save/core";
import { ACTIVE_KEYS, ROUND_KEY } from "../save/keys";
import { isUnsaved } from "./save";

/** The state before a move, and the move that was then made. */
export interface Snapshot {
  v: number[];
  ids: number[];
  moves: number;
  next: number;
  at: string;
  got: Record<number, number>;
  move: Move;
}

/** The part of the game state that a round is made of. */
export interface RoundState {
  P: Board;
  v: number[];
  ids: number[];
  order: number[];
  next: number;
  at: string;
  moves: number;
  got: Record<number, number>;
  hist: Snapshot[];
}

/** A route before its first move. */
export function newRound(L: Route): RoundState {
  const P = parse(L);
  return { P, v: P.init.slice(), ids: P.init.map((_, j) => j), order: defaultOrder(L), next: 0, at: "P", moves: 0, got: {}, hist: [] };
}

export function snapshot(s: RoundState, move: Move): Snapshot {
  return { v: s.v.slice(), ids: s.ids.slice(), moves: s.moves, next: s.next, at: s.at, got: { ...s.got }, move };
}

/** What the board and tea depend on. If any of it changes in an update, an older half-played save no longer fits. */
const boardOf = (L: Route) => JSON.stringify([L.grid, L.parcels, L.wind ?? null, L.par]);

const whole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

function readMove(m: unknown): Move | null {
  if (!m || typeof m !== "object") return null;
  const { t, i, x, y, d } = m as Record<string, unknown>;
  if (d !== 1 && d !== -1) return null;
  if (t === "r" && whole(i)) return { t, i, d };
  if (t === "row" && whole(y)) return { t, y, d };
  if (t === "col" && whole(x)) return { t, x, d };
  return null;
}

/** Play `moves` from the start with this satchel order, or null if the rules don't allow it. */
export function replay(L: Route, order: unknown, moves: unknown): RoundState | null {
  if (!Array.isArray(order) || !Array.isArray(moves)) return null;
  if (order.length !== L.parcels.length || !L.parcels.every((_, k) => order.includes(k)) || orderProblem(L, order)) return null;
  if (!moves.length || moves.length > teapot(L.par)) return null;
  const s = newRound(L);
  s.order = order.slice();
  for (const raw of moves) {
    const m = readMove(raw);
    if (!m || s.next >= s.order.length || !legal(s.P, s.v, m)) return null;
    s.hist.push(snapshot(s, m));
    s.moves++;
    const gust = gustMove(s.P, s.moves);
    s.v = step(s.P, s.v, m, s.moves);
    if (m.t !== "r") s.ids = slide(s.P, s.ids, m);
    if (gust) s.ids = slide(s.P, s.ids, gust);
    for (const { k } of deliverChain(s.P, s.v, s.order, s.next)) {
      s.got[k] = s.moves;
      s.next++;
      s.at = L.parcels[k].to;
    }
  }
  return s;
}

/**
 * Which save a round belongs to. A reset changes the generation, so a round from before it is neither written
 * (an old tab) nor read. The adapter check keeps a round out of a save swapped in later (the preview tools).
 */
export interface RoundOwner {
  adapter: StorageAdapter;
  reset: string | null;
}

function owner(): RoundOwner | null {
  try {
    const adapter = getAdapter();
    return { adapter, reset: (adapter.openStore?.() ?? adapter).getItem(ACTIVE_KEYS.RESET_KEY) };
  } catch {
    return null; // storage can't be read: play without saving
  }
}

/** The save a round starting now belongs to, or null when storage can't be used. */
export const claimRound = owner;

function owns(mine: RoundOwner | null): mine is RoundOwner {
  const now = mine && owner();
  return !!now && now.adapter === mine!.adapter && now.reset === mine!.reset;
}

function readStored(): Record<string, unknown> | null {
  try {
    const p: unknown = JSON.parse(readRaw(ROUND_KEY) ?? "null");
    return p && typeof p === "object" && !Array.isArray(p) ? (p as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const encode = (mine: RoundOwner, L: Route, s: RoundState) =>
  JSON.stringify({ route: L.id, board: boardOf(L), reset: mine.reset, order: s.order, moves: s.hist.map((h) => h.move) });

/** Store this round, replacing any other. With no moves left (all undone) there is nothing to continue. */
export function saveRound(mine: RoundOwner | null, L: Route, s: RoundState): void {
  if (!s.hist.length) return clearRound(mine, L.id);
  if (!owns(mine)) return;
  const raw = encode(mine, L, s);
  writeRaw(ROUND_KEY, raw);
  // Storage full or failing: an older position must not come back after a reload.
  if (readRaw(ROUND_KEY) !== raw) clearRound(mine, L.id);
}

/** Drop the saved round if it is for this route. Another route's round stays. */
export function clearRound(mine: RoundOwner | null, id: string): void {
  if (owns(mine) && readStored()?.route === id) removeRaw(ROUND_KEY);
}

/**
 * Drop exactly this finished round. Storing a finish can take a moment, so a round started since then
 * (after an undo or restart, or in another tab) is left alone.
 */
export function clearFinished(mine: RoundOwner | null, L: Route, s: RoundState): void {
  if (owns(mine) && readRaw(ROUND_KEY) === encode(mine, L, s)) removeRaw(ROUND_KEY);
}

/** The saved round for this route, rebuilt, or null when there is none that fits. */
export function loadRound(L: Route): RoundState | null {
  const p = readStored();
  if (!p || p.route !== L.id || p.board !== boardOf(L)) return null;
  const now = owner();
  if (!now || p.reset !== now.reset) return null;
  try {
    const s = replay(L, p.order, p.moves);
    // Its finish is already counted for this session, so there is nothing to continue.
    return s && s.next >= s.order.length && isUnsaved(L.id) ? null : s;
  } catch {
    return null;
  }
}

/** The half-played route among `routes`, if there is one that can be continued. */
export function halfPlayed(routes: Route[]): { id: string; moves: number } | null {
  const id = readStored()?.route;
  const L = routes.find((r) => r.id === id);
  const s = L && loadRound(L);
  return s ? { id: L.id, moves: s.moves } : null;
}
