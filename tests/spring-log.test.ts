/**
 * The Spring river routes: two early ones with a footbridge that is ready to cross, then three with a drifting log.
 * The quick proofs are here. `npm run check-pars` proves that each stored par is minimal and every claim in SPRING_CLAIMS,
 * including the slow ones (Hollow Lane, Last Round). `npx tsx tools/log-check.ts <id>` prints the numbers behind a route.
 */
import { describe, expect, it } from "vitest";
import { parse } from "../src/engine";
import { SPRING } from "../src/levels";
import { SPRING_CLAIMS, endings, mistimed, recovers, unproven } from "../tools/lib/log-check";

const route = (id: string) => SPRING.find((r) => r.id === id)!;
const LOGGED = ["latch", "pietin", "lastround"];

describe("spring river routes", () => {
  it("have a log on the three later ones only, and two on Last Round", () => {
    expect(SPRING.filter((r) => r.log).map((r) => [r.id, r.log!.starts.length])).toEqual([["latch", 1], ["pietin", 1], ["lastround", 2]]);
    expect(Object.keys(SPRING_CLAIMS)).toEqual(["footbridge", "hollow", ...LOGGED]);
  });

  it.each(["footbridge", "latch", "pietin"])("%s: the bridge or log claims hold", (id) => {
    expect(unproven(route(id), SPRING_CLAIMS[id])).toEqual([]);
  }, 300_000);

  // par + 4 is the teapot; par + 2 still earns two stars, so a missed log does not drop the route to one.
  it.each(LOGGED.flatMap((id) => [[id, 4], [id, 2]] as const))("%s: a wasted turn at any point still leaves a finish within par + %i", (id, spare) => {
    const L = route(id);
    const rows = mistimed(L, L.solution, spare);
    expect(rows.map((r) => r.after)).toEqual([...Array(L.par).keys()]);
    for (const r of rows) expect(r.survivable, `after ${r.after} moves`).toBeGreaterThan(0);
  });
});

describe("the checks themselves (synthetic boards)", () => {
  const letter = [{ to: "A", kind: "letter" as const }];

  it("see a bridge turn, and a crossing on the river", () => {
    expect(endings({ grid: ["P =NS A"], parcels: letter }, [0], 1)).toEqual([{ turnedBridge: true, crossingMoves: 0 }]);
    const ford = { grid: ["P ~ A", "T ~ T", "NS ~ T"], parcels: letter, log: { col: 1, starts: [2] } };
    expect(endings(ford, [0], 1)).toEqual([{ turnedBridge: false, crossingMoves: 1 }]);
  });

  it("say no when the budget ends before the log comes round", () => {
    const P = parse({ grid: ["P ~ A", "T ~ T", "T ~ T", "NS ~ T"], parcels: letter, log: { col: 1, starts: [1] } });
    const start = { v: P.init.slice(), next: 0, moves: 0 };
    expect(recovers(P, [0], start, 3, [])).toBe(true);
    expect(recovers(P, [0], start, 2, [])).toBe(false);
  });
});
