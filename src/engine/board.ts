/** Board parsing, tile rules, moves and Pip's pathfinding. Pure functions over plain arrays. */
import type { Board, CellKind, Edges, Move, Puzzle } from "./types";

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;
/** Flowerbed: a movable tile with no lane. */
export const BED = 16;
/** Sunflower flag: a movable tile that turns a quarter clockwise by itself after every move. */
export const SUN = 32;

/** [edge bit, dx, dy, opposite edge bit] for N, E, S, W. */
export const DIRS: ReadonlyArray<readonly [number, number, number, number]> = [
  [N, 0, -1, S],
  [E, 1, 0, W],
  [S, 0, 1, N],
  [W, -1, 0, E],
];

export function rotCW(e: Edges): Edges {
  return ((e << 1) | (e >> 3)) & 15;
}
export function rotCCW(e: Edges): Edges {
  return ((e >> 1) | (e << 3)) & 15;
}

const EDGE_BY_LETTER: Record<string, number> = { N, E, S, W };
export function edgesFrom(str: string): Edges {
  let e = 0;
  for (const ch of str) e |= EDGE_BY_LETTER[ch] ?? 0;
  return e;
}
export function edgesToString(e: Edges): string {
  return (e & N ? "N" : "") + (e & E ? "E" : "") + (e & S ? "S" : "") + (e & W ? "W" : "");
}

/**
 * Level grid tokens (space separated, one string per row):
 *   NS EW NE ES SW NW, NES ...   movable path tile with those lane ends
 *   *                            flowerbed (movable, no lane)
 *   ~                            stream (rooted); may carry a drifting log (level.log)
 *   #                            ice (rooted)
 *   T                            old tree (rooted)
 *   P                            post office (rooted)
 *   A..F                         neighbours' houses, named in level.houses (rooted)
 *   =NS / =EW                    footbridge: turns, never slides
 */
export function parse(level: Puzzle): Board {
  const rows = level.grid.map((r) => r.trim().split(/\s+/));
  const h = rows.length;
  const w = rows[0].length;
  const kind: CellKind[] = [];
  const init: number[] = [];
  const bld: Record<string, number> = {};
  const name: Record<number, string> = {};
  for (let y = 0; y < h; y++) {
    if (rows[y].length !== w) throw new Error(`Row ${y} has ${rows[y].length} cells, expected ${w}`);
    for (let x = 0; x < w; x++) {
      const t = rows[y][x];
      const i = y * w + x;
      if (t === "*") {
        kind[i] = "m";
        init[i] = BED;
      } else if (t === "#") {
        kind[i] = "ice";
        init[i] = 0;
      } else if (t === "~") {
        kind[i] = "water";
        init[i] = 0;
      } else if (t === "T") {
        kind[i] = "tree";
        init[i] = 0;
      } else if (t === "P" || /^[A-F]$/.test(t)) {
        kind[i] = "b";
        init[i] = 0;
        name[i] = t;
        bld[t] = i;
      } else if (t[0] === "@") {
        kind[i] = "m";
        init[i] = SUN | edgesFrom(t.slice(1));
      } else if (t[0] === "=") {
        kind[i] = "bridge";
        init[i] = edgesFrom(t.slice(1));
      } else {
        kind[i] = "m";
        init[i] = edgesFrom(t);
      }
    }
  }
  for (let i = 0; i < kind.length; i++) {
    if (kind[i] !== "ice") continue;
    for (const [, dx, dy] of DIRS) {
      const x = i % w + dx, y = Math.floor(i / w) + dy;
      if (x >= 0 && x < w && y >= 0 && y < h && kind[y * w + x] === "b")
        throw new Error(`Building ${name[y * w + x]} at column ${x + 1}, row ${y + 1} cannot be adjacent to ice at column ${(i % w) + 1}, row ${Math.floor(i / w) + 1}`);
    }
  }
  const wind = level.wind;
  if (wind) {
    if (wind.line !== "row" && wind.line !== "col") throw new Error(`Wind line must be "row" or "col", got ${JSON.stringify(wind.line)}`);
    const size = wind.line === "row" ? h : w;
    if (!Number.isInteger(wind.index) || wind.index < 0 || wind.index >= size)
      throw new Error(`Wind ${wind.line} index ${wind.index} is out of range: the board has ${size} ${wind.line === "row" ? "rows" : "columns"} (0 to ${size - 1})`);
    if (wind.d !== 1 && wind.d !== -1) throw new Error(`Wind direction must be 1 or -1, got ${wind.d}`);
    if (!Number.isInteger(wind.every) || wind.every < 1) throw new Error(`Wind "every" must be a whole number of moves, 1 or more, got ${wind.every}`);
  }
  const log = level.log;
  if (log) {
    if (wind) throw new Error("A level cannot have both wind and a log");
    if (!Number.isInteger(log.col) || log.col < 0 || log.col >= w)
      throw new Error(`Log column ${log.col} is out of range: the board has ${w} columns (0 to ${w - 1})`);
    for (let y = 0; y < h; y++)
      if (kind[y * w + log.col] !== "water") throw new Error(`Log column ${log.col} must be stream all the way down, but row ${y} is not "~"`);
    if (!Array.isArray(log.starts) || !log.starts.length) throw new Error("A log needs at least one starting row");
    if (!log.starts.every((r) => Number.isInteger(r) && r >= 0 && r < h))
      throw new Error(`Log starting rows must be whole numbers from 0 to ${h - 1}, got ${JSON.stringify(log.starts)}`);
    if (new Set(log.starts).size !== log.starts.length) throw new Error(`Log starting rows must be different, got ${JSON.stringify(log.starts)}`);
    for (const y of log.starts) init[y * w + log.col] = E | W;
  }
  const rowsM: number[][] = [];
  const colsM: number[][] = [];
  for (let y = 0; y < h; y++) {
    const a: number[] = [];
    for (let x = 0; x < w; x++) if (kind[y * w + x] === "m") a.push(y * w + x);
    rowsM.push(a);
  }
  for (let x = 0; x < w; x++) {
    const b: number[] = [];
    for (let y = 0; y < h; y++) if (kind[y * w + x] === "m") b.push(y * w + x);
    colsM.push(b);
  }
  return { w, h, kind, hasIce: kind.includes("ice"), init, bld, name, rowsM, colsM, level };
}

/** Lane edges a cell offers right now. Buildings open on every side. */
export function edgesAt(P: Board, v: readonly number[], i: number): Edges {
  const k = P.kind[i];
  if (k === "m") return v[i] & 15;
  if (k === "bridge") return v[i];
  if (k === "b") return 15;
  if (k === "water") return v[i]; // E|W under a log, otherwise 0
  return 0;
}

/** Valid straight transitions, including all cells in a completed ice crossing. */
export function transitions(P: Board, v: readonly number[], c: number): number[][] {
  const result: number[][] = [];
  for (const D of DIRS) {
    if (!(edgesAt(P, v, c) & D[0])) continue;
    let x = c % P.w + D[1], y = Math.floor(c / P.w) + D[2];
    const path: number[] = [];
    while (x >= 0 && x < P.w && y >= 0 && y < P.h) {
      const n = y * P.w + x;
      path.push(n);
      if (P.kind[n] !== "ice") {
        if ((edgesAt(P, v, n) & D[3]) && !(P.kind[c] === "b" && P.kind[n] === "b")) result.push(path);
        break;
      }
      x += D[1]; y += D[2];
    }
  }
  return result;
}

/** Can cell c step to neighbour n through direction D? Shared by route() and the UI's reach map. */
function canStep(P: Board, v: readonly number[], c: number, n: number, D: readonly [number, number, number, number]): boolean {
  if (!(edgesAt(P, v, n) & D[3])) return false;
  // two buildings side by side are not a lane
  if (P.kind[c] === "b" && P.kind[n] === "b") return false;
  return true;
}

/** Shortest walk from building `from` to building `to` over lanes. Returns the cell list, or null. */
export function route(P: Board, v: readonly number[], from: string, to: string): number[] | null {
  if (P.hasIce) return routeWithIce(P, v, from, to);
  const s = P.bld[from];
  const t = P.bld[to];
  const { w, h } = P;
  const prev = new Int16Array(w * h).fill(-1);
  prev[s] = s;
  const q = [s];
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi];
    if (c === t) break;
    if (P.kind[c] === "b" && c !== s) continue; // never walk through another building
    const ce = edgesAt(P, v, c);
    const cx = c % w;
    const cy = (c / w) | 0;
    for (const D of DIRS) {
      if (!(ce & D[0])) continue;
      const nx = cx + D[1];
      const ny = cy + D[2];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if (prev[n] !== -1) continue;
      if (P.kind[n] === "b" && n !== t) continue;
      if (!canStep(P, v, c, n, D)) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  if (prev[t] === -1) return null;
  const path = [t];
  while (path[0] !== s) path.unshift(prev[path[0]]);
  return path;
}

function routeWithIce(P: Board, v: readonly number[], from: string, to: string): number[] | null {
  const s = P.bld[from], t = P.bld[to];
  const prev = new Int32Array(P.w * P.h).fill(-1);
  const crossings: (number[] | undefined)[] = [];
  prev[s] = s;
  const q = [s];
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi];
    if (c === t) break;
    if (P.kind[c] === "b" && c !== s) continue;
    for (const path of transitions(P, v, c)) {
      const n = path[path.length - 1];
      if (prev[n] !== -1 || (P.kind[n] === "b" && n !== t)) continue;
      prev[n] = c;
      crossings[n] = path;
      q.push(n);
    }
  }
  if (prev[t] === -1) return null;
  const segments: number[][] = [];
  for (let c = t; c !== s; c = prev[c]) segments.push(crossings[c]!);
  const path = [s];
  for (let i = segments.length - 1; i >= 0; i--) path.push(...segments[i]);
  return path;
}

/** Every cell on a completed walk from building `from`. */
export function reachable(P: Board, v: readonly number[], from: string): Set<number> {
  const start = P.bld[from], seen = new Set<number>([start]);
  walkReachable(P, v, start, (_c, path) => {
    for (const n of path) seen.add(n);
  });
  return seen;
}

function walkReachable(
  P: Board, v: readonly number[], start: number,
  visit: (c: number, path: number[]) => void,
): void {
  const visited = new Set<number>([start]);
  const q = [start];
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi];
    if (P.kind[c] === "b" && c !== start) continue;
    for (const path of transitions(P, v, c)) {
      visit(c, path);
      const n = path[path.length - 1];
      if (!visited.has(n)) { visited.add(n); q.push(n); }
    }
  }
}

/** One completed walk over ice: the ice cells Pip slides across, and whether he goes left-right ("h") or up-down ("v"). */
export interface IceCrossing {
  cells: number[];
  axis: "h" | "v";
}

/**
 * Every completed ice crossing on a walk from building `from`, with its direction. `reachable()` only says which cells are on some
 * walk, so it can't tell a horizontal crossing from a vertical one that merely has reachable neighbours: this can.
 */
export function reachableCrossings(P: Board, v: readonly number[], from: string): IceCrossing[] {
  const out: IceCrossing[] = [];
  if (!P.hasIce) return out;
  const seen = new Set<string>(); // a crossing is found from both banks: list it once
  walkReachable(P, v, P.bld[from], (c, path) => {
  const cells = path.slice(0, -1); // the last cell is the tile (or building) Pip lands on
  const axis = Math.floor(path[0] / P.w) === Math.floor(c / P.w) ? "h" : "v";
  const key = axis + cells.slice().sort((a, b) => a - b).join(",");
  if (cells.length && !seen.has(key)) {
    seen.add(key);
    out.push({ cells, axis });
  }
  });
  return out;
}

export function canRotate(P: Board, v: readonly number[], i: number): boolean {
  const k = P.kind[i];
  if (k === "bridge") return true;
  return k === "m" && v[i] !== BED && !(v[i] & SUN) && v[i] !== 15;
}

function lineOf(P: Board, m: Move): number[] | undefined {
  if (m.t === "row") return P.rowsM[m.y];
  if (m.t === "col") return P.colsM[m.x];
  return undefined;
}

/** Move an array without applying tile effects; slides preserve arbitrary tile IDs. */
export function slide<T>(P: Board, v: readonly T[], m: Move): T[] {
  const o = v.slice();
  if (m.t === "r") {
    o[m.i] = (m.d > 0 ? rotCW(v[m.i] as number) : rotCCW(v[m.i] as number)) as T;
  } else {
    const line = lineOf(P, m);
    if (!line || line.length < 2) return o;
    const n = line.length;
    for (let j = 0; j < n; j++) o[line[(j + m.d + n) % n]] = v[line[j]];
  }
  return o;
}

/** Apply the player move, then turn all sunflowers before delivery is checked. */
export function apply(P: Board, v: readonly number[], m: Move): number[] {
  if (!legal(P, v, m)) return v.slice();
  return applyUnchecked(P, v, m);
}

/** Apply a move known to be legal. */
export function applyUnchecked(P: Board, v: readonly number[], m: Move): number[] {
  const o = slide(P, v, m);
  for (let i = 0; i < o.length; i++) {
    if (P.kind[i] === "m" && (o[i] & SUN)) o[i] = SUN | rotCW(o[i] & 15);
  }
  return o;
}

/** The slide the wind makes after move number `moves` (1 for the first move), or null if there is no gust on that move. */
export function gustMove(P: Board, moves: number): Exclude<Move, { t: "r" }> | null {
  const wind = P.level.wind;
  if (!wind || moves % wind.every !== 0) return null;
  return wind.line === "row" ? { t: "row", y: wind.index, d: wind.d } : { t: "col", x: wind.index, d: wind.d };
}

/** The rows holding a log after `moves` moves (0 is the start), in the order of `starts`. Empty when the level has no log. */
export function logRows(P: Board, moves: number): number[] {
  const log = P.level.log;
  if (!log) return [];
  return log.starts.map((r) => (r + (log.frozen ? 0 : moves)) % P.h);
}

/** Put the logs where they are after `moves` moves, changing `v` in place. */
export function placeLogs(P: Board, v: number[], moves: number): void {
  const log = P.level.log;
  if (!log) return;
  for (let y = 0; y < P.h; y++) v[y * P.w + log.col] = 0;
  for (const y of logRows(P, moves)) v[y * P.w + log.col] = E | W;
}

/** Player move, sunflower turn, then gust or log drift, then the caller checks delivery. `moves` is the number of this move (1 for the first). */
export function step(P: Board, v: readonly number[], m: Move, moves: number, unchecked = false): number[] {
  if (!unchecked && !legal(P, v, m)) return v.slice();
  const o = applyUnchecked(P, v, m);
  placeLogs(P, o, moves);
  const gust = gustMove(P, moves);
  return gust ? slide(P, o, gust) : o;
}

export function legal(P: Board, v: readonly number[], m: Move): boolean {
  if (m.t === "r") return canRotate(P, v, m.i);
  const line = lineOf(P, m);
  return !!line && line.length >= 2;
}

/** All distinct moves from this board (skips duplicate rotations and 2-tile reverse slides). */
export function allMoves(P: Board, v: readonly number[]): Move[] {
  const out: Move[] = [];
  for (let i = 0; i < P.w * P.h; i++) {
    if (!canRotate(P, v, i)) continue;
    out.push({ t: "r", i, d: 1 });
    const e = edgesAt(P, v, i);
    if (rotCW(e) !== rotCCW(e)) out.push({ t: "r", i, d: -1 });
  }
  for (let y = 0; y < P.h; y++) {
    if (P.rowsM[y].length >= 2) {
      out.push({ t: "row", y, d: 1 });
      if (P.rowsM[y].length > 2) out.push({ t: "row", y, d: -1 });
    }
  }
  for (let x = 0; x < P.w; x++) {
    if (P.colsM[x].length >= 2) {
      out.push({ t: "col", x, d: 1 });
      if (P.colsM[x].length > 2) out.push({ t: "col", x, d: -1 });
    }
  }
  return out;
}
