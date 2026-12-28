import { BED, DIRS, E, N, S, SUN, W, canRotate, edgesAt, legal, logRows, reachable, reachableCrossings, transitions } from "../engine";
import type { GameState } from "./game";

const compass: Record<number, string> = { [N]: "north", [E]: "east", [S]: "south", [W]: "west" };

/** "row 2", "rows 1 and 3". */
function rowList(rows: number[]): string {
  const n = rows.map((r) => r + 1);
  return n.length === 1 ? `row ${n[0]}` : `rows ${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}

/** Where the river logs are and where they go next, or "" on a board without a log. */
export function logStatusText(s: GameState): string {
  if (!s.P.level.log) return "";
  const next = logRows(s.P, s.moves + 1);
  const pairs = logRows(s.P, s.moves).map((row, k) => [row, next[k]]).sort((a, b) => a[0] - b[0]);
  return `${pairs.length === 1 ? "Log in" : "Logs in"} ${rowList(pairs.map((p) => p[0]))}. Next: ${rowList(pairs.map((p) => p[1]))}.`;
}

/** Describe the board as it is now. An open end need not connect to a neighbouring lane. */
export function selectionText(s: GameState): string {
  const { P, v, sel: i } = s;
  if (i < 0 || s.phase === "done" || s.phase === "dry") return "";
  const x = i % P.w;
  const y = Math.floor(i / P.w);
  const kind = P.kind[i];
  const parts = [`Row ${y + 1}, column ${x + 1}`];
  if (kind === "b") {
    const code = P.name[i];
    const stop = s.order.findIndex((pk) => s.L.parcels[pk].to === code);
    parts.push(code === "P" ? "Post office" : stop < 0 ? "House" : `House, stop ${stop + 1}`);
    if (s.at === code) parts.push("Pip is here");
    if (s.next === stop) parts.push("Next delivery");
  } else if (kind === "m") {
    parts.push(v[i] === BED ? "Flowerbed" : v[i] & SUN ? "Sunflower, turns automatically" : "Lane");
  } else if (kind === "ice") {
    const crossings = reachableCrossings(P, v, s.at).filter((c) => c.cells.includes(i));
    parts.push("Ice", crossings.length
      ? "Reachable crossing " + crossings.map((c) => c.axis === "h" ? "east to west" : "north to south").join(" and ")
      : "No reachable crossing");
  } else if (kind === "water" && x === P.level.log?.col) {
    if (v[i]) parts.push("Log", `Goes to row ${logRows(P, s.moves + 1)[logRows(P, s.moves).indexOf(y)] + 1} next`);
    else parts.push("Water");
    if (!v[i] && logRows(P, s.moves + 1).includes(y)) parts.push("A log arrives on the next move");
  } else parts.push(kind === "bridge" ? "Anchored bridge" : kind === "tree" ? "Tree" : "Water");

  const edges = edgesAt(P, v, i);
  if (edges) {
    if (kind !== "b") parts.push("Ends " + DIRS.filter(([bit]) => edges & bit).map(([bit]) => compass[bit]).join(", "));
    // transitions also verifies the far bank of an ice crossing and rejects adjacent buildings.
    const steps = transitions(P, v, i).map((path) => path[0]);
    const connections = DIRS.filter(([, dx, dy]) => steps.includes(i + dx + dy * P.w));
    parts.push(connections.length ? "Connected " + connections.map(([bit]) => compass[bit]).join(", ") : "No connections");
  }
  if (i !== P.bld[s.at] && edges && reachable(P, v, s.at).has(i)) parts.push("Pip can reach this tile");
  if (canRotate(P, v, i)) parts.push("Turn left or right");
  // Shift+arrow can move a line from a fixed cell. A swipe must start on a garden tile.
  const hint = kind === "m" ? "" : " with Shift and arrow keys";
  if (legal(P, v, { t: "row", y, d: 1 })) parts.push("Slide row" + hint);
  if (legal(P, v, { t: "col", x, d: 1 })) parts.push("Slide column" + hint);
  return parts.join(". ") + ".";
}
