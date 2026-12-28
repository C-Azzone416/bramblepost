import { describe, expect, it } from "vitest";
import { E, N, S, W, reachable, reachableCrossings } from "../src/engine/board";
import type { Board, CellKind } from "../src/engine/types";

function board(w: number, kind: CellKind[], init: number[], start = 0): Board {
  const h = kind.length / w;
  return {
    w, h, kind, init, hasIce: kind.includes("ice"), bld: { A: start }, name: { [start]: "A" },
    rowsM: [], colsM: [], level: { grid: [], parcels: [] },
  };
}

describe("reachability traversal", () => {
  it("visits a cycle once in discovery order and excludes a disconnected cell", () => {
    const p = board(3, ["b", "m", "water", "m", "m", "m"], [0, W | S, 0, N | E, N | W, 0]);
    const before = JSON.stringify(p);
    expect([...reachable(p, p.init, "A")]).toEqual([0, 1, 3, 4]);
    expect(reachableCrossings(p, p.init, "A")).toEqual([]);
    expect([...reachable(p, p.init, "A")]).toEqual([0, 1, 3, 4]);
    expect(JSON.stringify(p)).toBe(before);
  });

  it("keeps intermediate cells and deduplicates reverse horizontal and vertical crossings", () => {
    const p = board(4, ["b", "ice", "ice", "m", "water", "water", "water", "ice", "water", "water", "water", "m"], [0, 0, 0, W | S, 0, 0, 0, 0, 0, 0, 0, N]);
    expect([...reachable(p, p.init, "A")]).toEqual([0, 1, 2, 3, 7, 11]);
    expect(reachableCrossings(p, p.init, "A")).toEqual([
      { cells: [1, 2], axis: "h" }, { cells: [7], axis: "v" },
    ]);
  });

  it("retains perpendicular crossings through one shared ice cell", () => {
    const p = board(3, ["water", "m", "water", "b", "ice", "m", "water", "m", "water"], [0, S, 0, 0, 0, W, 0, N, 0], 3);
    // The vertical endpoints need an independent connection to the origin.
    p.kind[0] = "m"; p.init[0] = E | S; p.init[1] |= W;
    expect([...reachable(p, p.init, "A")]).toEqual([3, 0, 4, 5, 1, 7]);
    expect(reachableCrossings(p, p.init, "A")).toEqual([
      { cells: [4], axis: "h" }, { cells: [4], axis: "v" },
    ]);
  });

  it("stops at buildings and forbids building-to-building hops", () => {
    const p = board(5, ["b", "m", "b", "m", "b"], [0, W | E, 0, W | E, 0]);
    expect([...reachable(p, p.init, "A")]).toEqual([0, 1, 2]);
    const adjacent = board(2, ["b", "b"], [0, 0]);
    expect([...reachable(adjacent, adjacent.init, "A")]).toEqual([0]);
  });

  it("excludes ice paths without a compatible in-bounds landing", () => {
    const boundary = board(2, ["b", "ice"], [0, 0]);
    const incompatible = board(3, ["b", "ice", "m"], [0, 0, N]);
    for (const p of [boundary, incompatible]) {
      expect([...reachable(p, p.init, "A")]).toEqual([0]);
      expect(reachableCrossings(p, p.init, "A")).toEqual([]);
    }
  });

  it("collects a crossing when both endpoints were already discovered", () => {
    const p = board(3, [
      "m", "b", "m",
      "m", "water", "m",
      "m", "ice", "m",
      "water", "water", "water",
    ], [
      E | S, 0, W | S,
      N | S, 0, N | S,
      N | E, 0, N | W,
      0, 0, 0,
    ], 1);
    const before = JSON.stringify(p);
    expect([...reachable(p, p.init, "A")]).toEqual([1, 2, 0, 5, 3, 8, 6, 7]);
    expect(reachableCrossings(p, p.init, "A")).toEqual([{ cells: [7], axis: "h" }]);
    expect(JSON.stringify(p)).toBe(before);
  });

});
