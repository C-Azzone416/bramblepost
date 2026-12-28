// @vitest-environment jsdom
/** The drifting river log on the board: drawing, drift, undo, delivery and what is said about it. Every board here is synthetic. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Move } from "../src/engine";
import type { Route } from "../src/levels";
import { PREFS_KEY, ROUND_KEY } from "../src/save/keys";
import type { GameApi } from "../src/ui/game";
import { mountApp } from "../src/ui/mount";
import { selectionText } from "../src/ui/selection";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const $ = (id: string) => document.getElementById(id)!;
let bp: GameApi;
let root: HTMLElement;
const G = () => bp.G!;
const idle = async () => {
  for (let i = 0; i < 100 && G().busy; i++) await sleep(20);
};

/** A river four rows deep (column 1) with the post office and house A on its banks, and two lane tiles to spend moves on. */
const route = (id: string, starts: number[], grid = ["P ~ A", "T ~ T", "NS ~ T", "NS ~ T"]): Route => ({
  id,
  name: "Test river",
  blurb: "Test.",
  teach: "Test.",
  grid,
  parcels: [{ to: "A", kind: "letter" }],
  houses: { A: "tea" },
  par: 9,
  solution: { order: [0], moves: [] },
  log: { col: 1, starts },
});
const turn: Move = { t: "r", i: 9, d: 1 };
const slideCol: Move = { t: "col", x: 0, d: 1 };
/** House A is three rows away from the log's lane here, so nothing is delivered while the log goes round. */
const FAR = ["P ~ T", "T ~ T", "NS ~ A", "NS ~ T"];
const ONE = route("log-one", [0], FAR);
const TWO = route("log-two", [0, 1], FAR);
const CROSS = route("log-cross", [2]);
const DRY: Route = { ...route("log-none", [0], FAR), log: undefined };
const ROUTES = [ONE, TWO, CROSS, DRY];

/** Rows (from 0) whose river cell holds the thing matched by `sel`. */
const rows = (sel: string) =>
  [...document.querySelectorAll(`#board [data-cell] ${sel}`)]
    .map((n) => Math.floor(Number(n.closest("[data-cell]")!.getAttribute("data-cell")) / G().P.w))
    .sort();
const logs = () => rows(".log:not(.leaving)");
const hints = () => rows(".loghint");
const open = (r: Route) => bp.openLevel(ROUTES.indexOf(r));
const describeCell = (i: number) => selectionText({ ...G(), sel: i });
const said = () => $("logStatus").textContent;

beforeAll(async () => {
  localStorage.clear();
  window.scrollTo = () => {};
  const style = document.createElement("style");
  style.textContent = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
  document.head.appendChild(style);
  root = document.createElement("div");
  document.body.appendChild(root);
});
beforeEach(async () => {
  localStorage.removeItem(ROUND_KEY);
  bp = mountApp(root, ROUTES);
  await sleep(10);
});
afterEach(() => localStorage.removeItem(PREFS_KEY));

describe("the log and its hint", () => {
  it("are in the right rows at the start, after a turn, after a slide and at the wrap", () => {
    open(ONE);
    expect([logs(), hints()]).toEqual([[0], [1]]);
    bp.tryMove(turn);
    expect([logs(), hints()]).toEqual([[1], [2]]);
    bp.tryMove(slideCol);
    expect([logs(), hints()]).toEqual([[2], [3]]);
    bp.tryMove(turn);
    expect([logs(), hints()]).toEqual([[3], [0]]);
    bp.tryMove(turn);
    expect([logs(), hints()]).toEqual([[0], [1]]);
  });

  it("with two logs, a row one is leaving and the other is coming to shows both", () => {
    open(TWO);
    expect([logs(), hints()]).toEqual([[0, 1], [1, 2]]);
    const shared = document.querySelector('#board [data-cell="4"]')!;
    expect(shared.querySelector(".log")).not.toBeNull();
    expect(shared.querySelector(".loghint + .log")).not.toBeNull(); // painted under a log drifting in
    // the arrow sits clear of the log, without the outline that the log would hide
    expect(shared.querySelector(".loghint rect")).toBeNull();
    expect(shared.querySelector(".loghint path")!.getAttribute("transform")).toContain("-35");
    expect(document.querySelector('#board [data-cell="7"] .loghint rect')).not.toBeNull();
  });

  it("lights the log only when Pip can reach it", () => {
    open(ONE);
    expect(rows(".log.lit")).toEqual([0]);
    bp.tryMove(turn);
    expect(rows(".log.lit")).toEqual([]);
  });

  it("are put back at once by undo, restart and resume", async () => {
    open(ONE);
    bp.tryMove(turn);
    bp.tryMove(turn);
    const still = () => [...document.querySelectorAll<SVGElement>("#board .log")].every((n) => !n.style.transform);
    bp.undo();
    expect([logs(), hints(), still()]).toEqual([[1], [2], true]);
    bp = mountApp(root, ROUTES);
    open(ONE);
    expect([logs(), hints(), still()]).toEqual([[1], [2], true]);
    bp.restart();
    expect([logs(), hints(), still()]).toEqual([[0], [1], true]);
  });
});

describe("the drift", () => {
  it("glides down from the row above, and wraps out at the bottom and in at the top", async () => {
    open(ONE);
    const log = () => document.querySelector<SVGElement>("#board .log:not(.leaving)")!;
    bp.tryMove(turn);
    expect(log().style.transform).toBe("translate(0px, -100px)");
    expect(document.querySelector("#board .leaving")).toBeNull();
    bp.tryMove(turn);
    bp.tryMove(turn);
    bp.tryMove(turn); // row 4 to row 1
    expect(log().style.transform).toBe("translate(0px, -100px)");
    expect(rows(".leaving")).toEqual([3]);
    // the incoming log is clipped at the board's top edge
    expect(log().parentElement!.getAttribute("clip-path")).toBe("url(#logTop)");
    expect(document.querySelector("#logTop rect")!.getAttribute("y")).toBe("-50");
    const gone = document.querySelector<SVGElement>("#board .leaving")!;
    await sleep(100);
    expect(gone.style.transform).toBe("translate(0px, 100px)");
    await sleep(300);
    expect(document.querySelector("#board .leaving")).toBeNull();
  });

  it("does not animate with reduced motion", () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ reduceMotion: true }));
    open(ONE);
    for (let n = 0; n < 4; n++) bp.tryMove(turn);
    expect(logs()).toEqual([0]);
    expect(document.querySelector("#board .leaving")).toBeNull();
    expect(document.querySelector<SVGElement>("#board .log")!.style.transform).toBe("");
  });
});

describe("delivery across the log", () => {
  it("happens on the move the log arrives, not the move before, and only once the log has stopped", async () => {
    open(CROSS);
    bp.tryMove(turn); // row 3 to row 4
    expect(G().busy).toBe(false);
    expect(G().next).toBe(0);
    bp.tryMove(turn); // round to the lane's row
    expect(G().busy).toBe(true);
    const pip = $("pipMover").style.transform;
    await sleep(270);
    expect($("pipMover").style.transform).toBe(pip);
    await idle();
    expect(G().next).toBe(1);
    expect(G().got[0]).toBe(2);
  });
});

describe("what is said", () => {
  it("names a log, its next row, and the water a log is about to reach", () => {
    open(ONE);
    expect(describeCell(1)).toMatch(/^Row 1, column 2\. Log\. Goes to row 2 next\. Ends east, west\./);
    expect(describeCell(4)).toBe("Row 2, column 2. Water. A log arrives on the next move.");
    expect(describeCell(7)).toBe("Row 3, column 2. Water.");
  });

  it("says a log with a lane on one bank only is connected that way and reachable", () => {
    open(ONE); // the post office is west of the log, a tree is east
    expect(describeCell(1)).toContain("Connected west. Pip can reach this tile.");
  });

  it("explains that the log drifts when it is turned", () => {
    open(ONE);
    bp.tryMove({ t: "r", i: 1, d: 1 });
    expect($("toast").textContent).toBe("The log drifts by itself after every move.");
    bp.tryMove({ t: "r", i: 4, d: 1 });
    expect($("toast").textContent).toBe("That's the stream. Bridges turn, water doesn't.");
    expect(G().moves).toBe(0);
  });

  it("announces the log's row and next row after every move, apart from the delivery message", async () => {
    open(ONE);
    expect($("logStatus").getAttribute("role")).toBe("status");
    bp.tryMove(turn);
    expect(said()).toBe("Log in row 2. Next: row 3.");
    bp.tryMove(turn);
    bp.tryMove(turn);
    expect(said()).toBe("Log in row 4. Next: row 1.");
    open(TWO);
    expect(said()).toBe("Logs in rows 1 and 2. Next: rows 2 and 3.");
    open(CROSS);
    bp.tryMove(turn);
    bp.tryMove(turn);
    expect(said()).toBe("Log in row 1. Next: row 2.");
    await idle();
    expect($("toast").textContent).toContain("delivered to");
    expect(said()).toBe("Log in row 1. Next: row 2.");
  });

  it("is nothing on a board without a log, which has no log marks", () => {
    open(ONE);
    open(DRY);
    bp.tryMove(turn);
    expect(document.querySelectorAll("#board .log, #board .loghint")).toHaveLength(0);
    expect(said()).toBe("");
    expect(describeCell(1)).toBe("Row 1, column 2. Water.");
  });
});
