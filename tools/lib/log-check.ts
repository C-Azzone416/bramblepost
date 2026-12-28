/**
 * Proofs for the Spring river routes, on top of the engine's own solver.
 *
 *  - endings():    what every par line of one satchel order does (does it turn a bridge, on how many moves does Pip cross the river).
 *  - recovers():   can the route still be finished within a move budget from a half-played board?
 *  - mistimed():   after each prefix of the stored solution, waste one tile turn and ask recovers().
 *  - unproven():   what each Spring river route claims about its rules, checked exhaustively (run by check-pars).
 */
import { allMoves, deliverChain, legal, parse, rotCCW, rotCW, solveOrder, step, validOrders, type Board, type Move, type Puzzle } from "../../src/engine";
import { FIELD_BITS, SolverStates, TILE_BITS, TILE_MASK, TILES_PER_WORD } from "../../src/engine/solver-states";
import type { Route } from "../../src/levels/types";
import { ablations, bestPar, matters, type Rule } from "./ablate";

export interface Ending {
  turnedBridge: boolean;
  /** Moves on which a delivery walked over the river, capped at 2. */
  crossingMoves: number;
}

const tileCells = (P: Board) => P.kind.flatMap((k, i) => (k === "m" || k === "bridge" ? [i] : []));

/** Every distinct kind of line that finishes `order` on exactly move `par`. `par` must be that order's minimum. */
export function endings(p: Puzzle, order: number[], par: number): Ending[] {
  const P = parse(p);
  const cells = tileCells(P);
  const words = Math.ceil(cells.length / TILES_PER_WORD);
  const key = new Uint32Array(words + 1);
  const limits = order.map((k) => p.parcels[k].limit ?? 99);
  const col = p.log?.col;
  const found = new Set<number>();
  const states = new SolverStates(key.length);
  // flags: bit 0 = a bridge has been turned, bits 1-2 = crossing moves so far
  const enc = (v: number[], next: number, depth: number, flags: number) => {
    key.fill(0);
    cells.forEach((c, j) => (key[Math.floor(j / TILES_PER_WORD)] |= v[c] << (TILE_BITS * (j % TILES_PER_WORD))));
    key[words] = next | ((depth % P.h) << 8) | (flags << FIELD_BITS);
    return key;
  };
  states.add(enc(P.init, 0, 0, 0), 0, 0);
  const base = P.init.slice();
  let first = 0;
  for (let depth = 1; depth <= par; depth++) {
    const end = states.size;
    for (let id = first; id < end; id++) {
      const record = states.read(id);
      const v = base.slice();
      cells.forEach((c, j) => (v[c] = (record[Math.floor(j / TILES_PER_WORD)] >>> (TILE_BITS * (j % TILES_PER_WORD))) & TILE_MASK));
      // Stream cells are not in the key: put the logs where depth - 1 moves leave them.
      if (col != null) {
        for (let y = 0; y < P.h; y++) v[y * P.w + col] = 0;
        for (const r of p.log!.starts) v[((r + (p.log!.frozen ? 0 : depth - 1)) % P.h) * P.w + col] = 10;
      }
      const next = record[words] & 255;
      const flags = record[words] >>> FIELD_BITS;
      for (const m of allMoves(P, v)) {
        const o = step(P, v, m, depth, true);
        const got = deliverChain(P, o, order, next);
        const nx = next + got.length;
        if (order.some((_, g) => (g >= next && g < nx && depth > limits[g]) || (g >= nx && depth >= limits[g]))) continue;
        const crossed = col != null && got.some((d) => d.path.some((c) => c % P.w === col));
        const bridge = (flags & 1) | (m.t === "r" && P.kind[m.i] === "bridge" ? 1 : 0);
        const f = bridge | (Math.min(2, (flags >> 1) + (crossed ? 1 : 0)) << 1);
        if (nx === order.length) found.add(f);
        else if (depth < par) states.add(enc(o, nx, depth, f), 0, 0);
      }
    }
    first = end;
  }
  return [...found].map((f) => ({ turnedBridge: !!(f & 1), crossingMoves: f >> 1 }));
}

interface Spot {
  v: number[];
  next: number;
  moves: number;
}

const opposite = (m: Move): Move => ({ ...m, d: m.d > 0 ? -1 : 1 });

function play(P: Board, order: number[], s: Spot, m: Move): Spot {
  const v = step(P, s.v, m, s.moves + 1);
  return { v, next: s.next + deliverChain(P, v, order, s.next).length, moves: s.moves + 1 };
}

/** Breadth-first from a half-played board, over `pick(board)` moves only. A cold pie is allowed. */
function search(P: Board, order: number[], from: Spot, budget: number, pick: (v: number[]) => Move[]): boolean {
  if (from.next === order.length) return true;
  const seen = new Set<string>();
  let frontier = [from];
  while (frontier.length && frontier[0].moves < budget) {
    const later: Spot[] = [];
    for (const s of frontier) {
      for (const m of pick(s.v)) {
        if (!legal(P, s.v, m)) continue;
        const t = play(P, order, s, m);
        if (t.next === order.length) return true;
        if (t.moves === budget) continue;
        const k = `${String.fromCharCode(...t.v)}|${t.next}|${t.moves % P.h}`;
        if (!seen.has(k)) {
          seen.add(k);
          later.push(t);
        }
      }
    }
    frontier = later;
  }
  return false;
}

/**
 * Can every remaining parcel still arrive by move `budget`? First tries the moves named in `hints` (and their reverses), which finds
 * a way through quickly; then, when few moves are left, every legal move. A true answer is a proof. A false answer is a proof only
 * when budget - from.moves <= EXACT.
 */
export const EXACT = 4;
export function recovers(P: Board, order: number[], from: Spot, budget: number, hints: Move[]): boolean {
  const set = new Map<string, Move>();
  for (const m of hints) for (const x of [m, opposite(m)]) set.set(JSON.stringify(x), x);
  const moves = [...set.values()];
  if (search(P, order, from, budget, () => moves)) return true;
  return budget - from.moves <= EXACT && search(P, order, from, budget, (v) => allMoves(P, v));
}

export interface Mistimed {
  /** Solution moves made before the wasted turn. */
  after: number;
  turns: number;
  survivable: number;
}

/** After each of 0 .. par-1 solution moves, try every tile turn that is not one of the solution's remaining moves. */
export function mistimed(p: Puzzle, solution: { order: number[]; moves: Move[] }, spare = 4): Mistimed[] {
  const P = parse(p);
  const { order, moves } = solution;
  const budget = moves.length + spare;
  let s: Spot = { v: P.init.slice(), next: 0, moves: 0 };
  return moves.map((own, after) => {
    // A turn the solution still needs is only early, not wasted. (A straight tile turns the same either way.)
    const needed = (m: Move) => m.t === "r" && moves.slice(after).some((x) => x.t === "r" && x.i === m.i && (x.d === m.d || rotCW(s.v[m.i]) === rotCCW(s.v[m.i])));
    const wasted = allMoves(P, s.v).filter((m) => m.t === "r" && !needed(m));
    const survivable = wasted.filter((w) => recovers(P, order, play(P, order, s, w), budget, [...moves.slice(after), w])).length;
    s = play(P, order, s, own);
    return { after, turns: wasted.length, survivable };
  });
}

/** Fewest moves for each valid order, up to `depth` (null: none). */
export function orderPars(p: Puzzle, depth: number) {
  const P = parse(p);
  return validOrders(p).map((order) => ({ order, par: solveOrder(P, order, depth, 6e6).par }));
}

/** The puzzle with every pie made a plain parcel. */
export const noTimers = (p: Puzzle): Puzzle => ({ ...p, parcels: p.parcels.map((q) => ({ ...q, limit: undefined })) });

/**
 * A route is unfair on an order if the pies are the only reason that order can't finish within par. Returns those orders.
 * (Lines that beat par by letting a pie go cold are what make the timer matter; see the `pie` ablation.)
 */
export function coldOrders(p: Puzzle, par: number): number[][] {
  const P = parse(p);
  const relaxed = parse(noTimers(p));
  return validOrders(p).filter((o) => solveOrder(P, o, par, 6e6).par == null && solveOrder(relaxed, o, par, 6e6).par != null);
}

export interface Claim {
  /** The footbridge already faces the crossing, and no par line turns it. */
  readyBridge?: boolean;
  /** Rules that must matter at par (see ablate.ts). */
  rules?: Rule[];
  /** Every log is needed, and every par line crosses the river on this many different moves. */
  crossings?: number;
}

/** Last Round's pie timers cannot change its par: the logs alone decide the moves its pies can arrive on. */
export const SPRING_CLAIMS: Record<string, Claim> = {
  footbridge: { readyBridge: true },
  hollow: { readyBridge: true },
  latch: { rules: ["log", "drift"] },
  pietin: { rules: ["log", "drift", "pie"] },
  lastround: { rules: ["log", "drift"], crossings: 2 },
};

/** The claims a route does not live up to, in words. Empty when all hold. `L.par` must already be its true par. */
export function unproven(L: Route, claim: Claim): string[] {
  const P = parse(L);
  const failed: string[] = [];
  const lines = () => validOrders(L).filter((o) => solveOrder(P, o, L.par, 6e6).par === L.par).flatMap((o) => endings(L, o, L.par));
  if (claim.readyBridge) {
    if (!L.grid.join(" ").includes("=EW")) failed.push("the footbridge does not start facing the crossing");
    const found = lines();
    if (!found.length || found.some((e) => e.turnedBridge)) failed.push("a par line turns the footbridge");
  }
  if (claim.rules) {
    const all = ablations(L);
    for (const rule of claim.rules) {
      const a = all.find((x) => x.rule === rule);
      if (!a || !matters(a, L.par)) failed.push(`the ${rule} rule does not matter`);
    }
    if (coldOrders(L, L.par).length) failed.push("only a cold pie can finish one order in par");
  }
  if (claim.crossings) {
    const { col, starts } = L.log!;
    for (const keep of starts)
      if (bestPar({ ...L, log: { col, starts: [keep] } }, L.par) != null) failed.push(`the log starting in row ${keep} is enough on its own`);
    const found = lines();
    if (!found.length || found.some((e) => e.crossingMoves < claim.crossings!)) failed.push("a par line crosses the river on too few moves");
  }
  return failed;
}
