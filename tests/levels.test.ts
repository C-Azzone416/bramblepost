/**
 * Replay every stored solution and check the satchel rules. The exhaustive proof
 * that every par is minimal lives in `npm run check-pars`.
 */
import { describe, expect, it } from "vitest";
import { step, defaultOrder, deliverChain, orderProblem, parse, teapot, validOrders } from "../src/engine";
import { NEIGHBOURS } from "../src/ui/cast";
import { ROUTES, SPRING } from "../src/levels";

describe("routes", () => {
  it("have unique ids", () => {
    expect(new Set(ROUTES.map((r) => r.id)).size).toBe(ROUTES.length);
  });

  it("keeps the spring route order and pars", () => {
    const expected = { primrose: 2, millpond: 2, footbridge: 3, hollow: 4, willow: 6, brook: 7, latch: 6, pietin: 6, sealed: 5, lastround: 6 };
    expect(SPRING.map((r) => [r.id, r.par])).toEqual(Object.entries(expected));
  });

  it("introduces turning, sliding, then delivery order on a larger board before any pie deadline", () => {
    expect(SPRING.slice(0, 5).map((L) => [parse(L).w, parse(L).h])).toEqual([
      [4, 4], [4, 4], [5, 5], [5, 5], [5, 5],
    ]);
    expect(new Set(SPRING[0].solution.moves.map((m) => m.t))).toEqual(new Set(["r"]));
    expect(new Set(SPRING[1].solution.moves.map((m) => m.t))).toEqual(new Set(["row"]));
    for (const L of SPRING.slice(0, 6)) {
      expect(defaultOrder(L), L.id).toEqual(L.solution.order);
    }
    expect(SPRING.findIndex((L) => L.parcels.some((p) => p.kind === "pie" && p.limit != null))).toBe(4);
  });

  for (const L of ROUTES) {
    describe(L.name, () => {
      const P = parse(L);

      it("has a post office, every house it delivers to, and a neighbour for each", () => {
        expect(P.bld.P).toBeDefined();
        for (const p of L.parcels) {
          expect(P.bld[p.to], p.to).toBeDefined();
          expect(NEIGHBOURS[L.houses[p.to]], p.to).toBeDefined();
        }
      });

      it("starts with a legal satchel order", () => {
        expect(orderProblem(L, defaultOrder(L))).toBeNull();
      });

      it("isn't already solved before the first move", () => {
        for (const o of validOrders(L)) expect(deliverChain(P, P.init, o, 0)).toEqual([]);
      });

      it("stored solution delivers everything on time in par moves", () => {
        const { order, moves } = L.solution;
        expect(orderProblem(L, order)).toBeNull();
        expect(moves).toHaveLength(L.par);
        let v = P.init.slice();
        let next = 0;
        const got: number[] = [];
        moves.forEach((m, j) => {
          v = step(P, v, m, j + 1);
          for (const d of deliverChain(P, v, order, next)) {
            got[d.k] = j + 1;
            next++;
          }
        });
        expect(next).toBe(L.parcels.length);
        L.parcels.forEach((p, k) => {
          if (p.limit) expect(got[k]).toBeLessThanOrEqual(p.limit);
        });
        expect(L.par).toBeLessThanOrEqual(teapot(L.par));
      });

    });
  }
});
