// @vitest-environment jsdom
/** The drifting river log: the rules, the solver, half-played saves and the ablations. Every board here is synthetic. */
import { afterEach, describe, expect, it } from "vitest";
import { E, W, apply, applyUnchecked, deliverChain, edgesAt, legal, logRows, parse, route, solveOrder, step, validOrders, type Move, type Puzzle } from "../src/engine";
import { ROUTES, type Route } from "../src/levels";
import { ROUND_KEY, getAdapter, memoryAdapter, setAdapter } from "../src/save";
import { claimRound, loadRound, newRound, replay, saveRound, snapshot } from "../src/ui/round";
import { ablations, matters } from "../tools/lib/ablate";
import { fill } from "../tools/lib/generate";
import { solveOrder as reference } from "./fixtures/reference-solver";

const letter = [{ to: "A", kind: "letter" as const }];
/** A river four rows deep, the post office and house A on its banks in row 0, and one lane tile (cell 9) to spend moves on. */
const ford = (starts: number[]): Puzzle => ({
  grid: ["P ~ A", "T ~ T", "T ~ T", "NS ~ T"],
  parcels: letter,
  log: { col: 1, starts },
});
const turn: Move = { t: "r", i: 9, d: 1 };
/** The rows that hold a log on this board. */
const wet = (v: readonly number[], w = 3, col = 1) => v.flatMap((x, i) => (i % w === col && x === (E | W) ? [Math.floor(i / w)] : []));

describe("log position", () => {
  it.each([[[1]], [[0, 2]]])("drifts one row down a move and wraps, starting at %j", (starts) => {
    const P = parse(ford(starts));
    const h = P.h;
    let v = P.init.slice();
    for (let n = 0; n <= h + 1; n++) {
      if (n) v = step(P, v, turn, n);
      if (![0, 1, h - 1, h, h + 1].includes(n)) continue;
      const rows = starts.map((r) => (r + n) % h);
      expect(logRows(P, n)).toEqual(rows);
      expect(wet(v)).toEqual(rows.slice().sort((a, b) => a - b));
    }
  });

  it("moves on a slide as well as a turn, but not through apply()", () => {
    const P = parse({ grid: ["P ~ A", "NS ~ T", "EW ~ T"], parcels: letter, log: { col: 1, starts: [2] } });
    const slideColumn: Move = { t: "col", x: 0, d: 1 };
    expect(wet(step(P, P.init, slideColumn, 1))).toEqual([0]);
    expect(wet(apply(P, P.init, slideColumn))).toEqual([2]);
    expect(wet(applyUnchecked(P, P.init, slideColumn))).toEqual([2]);
  });

  it("stays put on an illegal move", () => {
    const P = parse(ford([1]));
    for (const m of [{ t: "r", i: 1, d: 1 }, { t: "r", i: 4, d: 1 }, { t: "row", y: 3, d: 1 }] as Move[]) {
      expect(legal(P, P.init, m)).toBe(false);
      expect(step(P, P.init, m, 1)).toEqual(P.init);
    }
  });

  it("has no rows on a board without a log", () => {
    expect(logRows(parse({ grid: ["P ~ A"], parcels: letter }), 3)).toEqual([]);
  });
});

describe("crossing", () => {
  it("is possible only while the log is in the lane's row", () => {
    const P = parse(ford([1]));
    let v = P.init.slice();
    for (let n = 0; n <= 2 * P.h; n++) {
      if (n) v = step(P, v, turn, n);
      expect(route(P, v, "P", "A") !== null).toBe((1 + n) % P.h === 0);
    }
    expect(edgesAt(P, P.init, 4)).toBe(E | W);
    expect(edgesAt(P, P.init, 1)).toBe(0);
  });

  it.each([["P ~ NS A"], ["P NS ~ A"]])("needs a lane on both banks: %s", (row) => {
    const P = parse({ grid: [row], parcels: letter, log: { col: row.split(" ").indexOf("~"), starts: [0] } });
    expect(route(P, P.init, "P", "A")).toBeNull();
  });

  it("checks delivery after the log has moved", () => {
    const arriving = parse(ford([3]));
    expect(deliverChain(arriving, arriving.init, [0], 0)).toEqual([]);
    expect(deliverChain(arriving, step(arriving, arriving.init, turn, 1), [0], 0)).toHaveLength(1);
    const leaving = parse(ford([0]));
    expect(deliverChain(leaving, leaving.init, [0], 0)).toHaveLength(1);
    expect(deliverChain(leaving, step(leaving, leaving.init, turn, 1), [0], 0)).toEqual([]);
  });
});

describe("parse", () => {
  const bad = (log: unknown, extra: Partial<Puzzle> = {}) => () => parse({ ...ford([0]), ...extra, log: log as Puzzle["log"] });
  it.each([-1, 3, 0.5])("rejects column %s", (col) => expect(bad({ col, starts: [0] })).toThrow(/out of range/));
  it("rejects a column that is not all stream", () => {
    expect(bad({ col: 0, starts: [0] })).toThrow(/stream all the way down/);
    expect(bad({ col: 1, starts: [0] }, { grid: ["P ~ A", "T T T"] })).toThrow(/stream all the way down/);
  });
  it("rejects missing or empty starts", () => {
    expect(bad({ col: 1, starts: [] })).toThrow(/at least one/);
    expect(bad({ col: 1 })).toThrow(/at least one/);
  });
  it.each([[[-1]], [[4]], [[1.5]]])("rejects starts %j", (starts) => expect(bad({ col: 1, starts })).toThrow(/whole numbers from 0 to 3/));
  it("rejects repeated starts", () => expect(bad({ col: 1, starts: [2, 2] })).toThrow(/different/));
  it("rejects wind and a log together", () => {
    expect(bad({ col: 1, starts: [0] }, { wind: { line: "row", index: 3, d: 1, every: 2 } })).toThrow(/both wind and a log/);
  });
});

/** Every order, both counting modes, several depths: the packed solver and the string-keyed reference must agree exactly. */
function agrees(p: Puzzle, depth: number) {
  const P = parse(p);
  for (const order of validOrders(p))
    for (const countAll of [false, true])
      for (let d = 1; d <= depth; d++) expect(solveOrder(P, order, d, 4e6, countAll)).toEqual(reference(P, order, d, 4e6, countAll));
}

/** Play a solver line through step(), returning how many parcels arrived after each move. */
function playLine(p: Puzzle, order: number[], line: Move[]) {
  const P = parse(p);
  let v = P.init.slice(), next = 0;
  return line.map((m, i) => {
    expect(legal(P, v, m)).toBe(true);
    v = step(P, v, m, i + 1);
    return (next += deliverChain(P, v, order, next).length);
  });
}

describe("solver", () => {
  it("keeps the log's phase in the key: the same tiles later lead somewhere else", () => {
    // Only cell 9 can move, so waiting means returning to tiles already seen. Without the phase the search would stop there.
    expect([1, 2, 3].map((s) => solveOrder(parse(ford([s])), [0], 6).par)).toEqual([3, 2, 1]);
    for (const starts of [[1], [2], [1, 2]]) agrees(ford(starts), 5);
  });

  const layout = ["P ? ~ ? A", "? ? ~ ? ?", "B ? ~ ? ?"];
  const parcels = [{ to: "A", kind: "pie" as const, limit: 3 }, { to: "B", kind: "letter" as const }];
  it.each([[1, [1]], [2, [2]], [3, [0, 2]], [5, [1]]])("agrees with the reference solver on seed %i with logs at %j", (seed, starts) => {
    agrees({ grid: fill(layout, seed, { bed: 0.1, tee: 0.1, str: 0.45 }), parcels, log: { col: 2, starts } }, 3);
  });

  it("returns a line that step() replays to the same result", () => {
    const p: Puzzle = { grid: ["P ~ NE", "T ~ A", "T ~ T"], parcels: letter, log: { col: 1, starts: [2] } };
    const r = solveOrder(parse(p), [0], 6);
    expect(r.par).toBeGreaterThan(0);
    const arrived = playLine(p, [0], r.line!);
    expect(arrived).toHaveLength(r.par!);
    expect(arrived.at(-1)).toBe(1);
    expect(arrived.slice(0, -1).every((n) => n === 0)).toBe(true);
  });
});

describe("ablations", () => {
  it("removes the log and freezes it, and both matter when the drift is needed", () => {
    const list = ablations(ford([1]));
    expect(list.map((a) => [a.rule, a.mode])).toEqual([["log", "help"], ["drift", "help"]]);
    expect(list[0].puzzle.log).toBeUndefined();
    const frozen = parse(list[1].puzzle);
    expect(wet(step(frozen, frozen.init, turn, 1))).toEqual([1]);
    expect(list.every((a) => matters(a, 3))).toBe(true);
  });
});

describe("half-played log route", () => {
  const real = getAdapter();
  afterEach(() => setAdapter(real));
  const L: Route = { ...ROUTES[0], ...ford([1]), def: undefined, wind: undefined, houses: { A: "tea" }, par: 3 };

  it("replays to the exact board, and undo restores each earlier log position", () => {
    const P = parse(L);
    const boards = [P.init.slice()];
    for (let n = 1; n <= 2; n++) boards.push(step(P, boards[n - 1], turn, n));
    const s = replay(L, [0], [turn, turn])!;
    expect(s.v).toEqual(boards[2]);
    expect(wet(s.v)).toEqual([3]);
    for (let n = 1; n >= 0; n--) {
      const h = s.hist.pop()!;
      expect(h.v).toEqual(boards[n]);
      expect(wet(h.v)).toEqual([1 + n]);
    }
  });

  it("is saved against the log, so a changed log drops it", () => {
    setAdapter(memoryAdapter());
    saveRound(claimRound(), L, replay(L, [0], [turn])!);
    expect(loadRound(L)?.v).toEqual(replay(L, [0], [turn])!.v);
    expect(loadRound({ ...L, log: { col: 1, starts: [2] } })).toBeNull();
  });

  it("leaves the saved board string of every route without a log as it was", () => {
    const store = memoryAdapter();
    setAdapter(store);
    for (const R of ROUTES.filter((r) => !r.log)) {
      const s = newRound(R);
      s.hist.push(snapshot(s, { t: "r", i: 0, d: 1 }));
      saveRound(claimRound(), R, s);
      expect(JSON.parse(store.getItem(ROUND_KEY)!).board).toBe(JSON.stringify([R.grid, R.parcels, R.wind ?? null, R.par]));
    }
  });
});
