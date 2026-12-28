/**
 * A report of the river-route checks for one route, or for one candidate layout in a JSON file. Orders are searched to 7 moves.
 *   npx tsx tools/log-check.ts latch
 *   npx tsx tools/log-check.ts candidate.json          { grid, parcels, log?, def? }
 *   npx tsx tools/log-check.ts candidate.json quick    par and one solution only
 */
import { readFileSync } from "node:fs";
import { parse, solveLevel, deliverChain, step, type Puzzle, type Move } from "../src/engine";
import { ROUTES } from "../src/levels";
import { ablations, bestPar } from "./lib/ablate";
import { coldOrders, endings, mistimed } from "./lib/log-check";

const [arg, flag] = process.argv.slice(2);
if (!arg) throw new Error("Give a route id or a candidate .json file");
const route = ROUTES.find((r) => r.id === arg);
const level: Puzzle & { solution?: { order: number[]; moves: Move[] } } = route ?? JSON.parse(readFileSync(arg, "utf8"));
const P = parse(level);
const t0 = Date.now();
const took = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;

const { best, orders } = solveLevel(P, 7);
for (const o of orders) console.log(`order ${o.order.join("")}: par ${o.par ?? (o.capped ? "capped" : "none")}${o.solutions ? ` (${o.solutions} solutions)` : ""}`);
if (!best?.line) throw new Error("No solution");
const par = best.par!;
const solution = level.solution ?? { order: best.order, moves: best.line };
console.log(`par ${par}  solution ${JSON.stringify({ order: best.order, moves: best.line })}  [${took()}]`);

{
  let v = P.init.slice(), next = 0;
  const at: string[] = [];
  solution.moves.forEach((m, i) => {
    v = step(P, v, m, i + 1);
    for (const d of deliverChain(P, v, solution.order, next)) {
      at.push(`parcel ${d.k} on move ${i + 1}${level.log && d.path.some((c) => c % P.w === level.log!.col) ? ` (crosses row ${Math.floor(d.path.find((c) => c % P.w === level.log!.col)! / P.w)})` : ""}`);
      next++;
    }
  });
  console.log(at.join("; "));
}
if (flag === "quick") process.exit(0);

const variants = ablations(level);
if ((level.log?.starts.length ?? 0) > 1)
  for (const [i] of level.log!.starts.entries())
    variants.push({ rule: `log ${i} only removed` as "log", mode: "help", puzzle: { ...level, log: { ...level.log!, starts: level.log!.starts.filter((_, j) => j !== i) } } });
for (const a of variants) {
  const got = bestPar(a.puzzle, a.mode === "help" ? par : par - 1);
  console.log(`${a.rule} off: ${got == null ? "no line" : `solves in ${got}`}  -> ${(a.mode === "help") === (got == null) ? "matters" : "DOES NOT MATTER"}  [${took()}]`);
}
console.log(`orders that only a cold pie could finish within par: ${JSON.stringify(coldOrders(level, par))}`);
for (const o of orders.filter((o) => o.par === par)) console.log(`order ${o.order.join("")} par lines: ${JSON.stringify(endings(level, o.order, par))}  [${took()}]`);
const rows = mistimed(level, solution);
for (const r of rows) console.log(`wasted turn after ${r.after} moves: ${r.survivable}/${r.turns} survivable`);
const sum = (k: "turns" | "survivable") => rows.reduce((a, r) => a + r[k], 0);
console.log(`survivable ${sum("survivable")}/${sum("turns")} (${Math.round((100 * sum("survivable")) / sum("turns"))}%)  [${took()}]`);
