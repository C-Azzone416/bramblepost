// @vitest-environment jsdom
/**
 * Plays the real page in jsdom: every route at par, the finish card, cold pie, running out of tea,
 * undo/restart, satchel rules and saved stars. Uses real timers so Pip's walk runs as in the browser.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { allMoves, canRotate, deliverChain, parse, solveOrder, step, teapot, type Move } from "../src/engine";
import { markEndingSeen } from "../src/door/endingSave";
import { ROUTES, type Route } from "../src/levels";
import { ROUND_KEY } from "../src/save/keys";
import { SAVE_KEY, loadSave, persist } from "../src/ui/save";
import { createSatchel } from "../src/ui/satchel";
import { mountApp, type App } from "../src/ui/mount";
import { saveCurrent } from "../src/village/current";
import { NEIGHBOURHOODS } from "../src/village/data";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const $ = (id: string) => document.getElementById(id)!;
let root: HTMLElement;
let bp: App;
const G = () => bp.G!;

async function waitIdle() {
  for (let i = 0; i < 200 && bp.G && bp.G.busy; i++) await sleep(50);
}
async function play(m: Move) {
  bp.tryMove(m);
  await waitIdle();
}
/** Pour cups without delivering anything until `n` moves (or the pot runs dry). */
async function wasteTo(n: number) {
  while (G().moves < n && G().phase !== "dry") {
    const s = G();
    const ms = allMoves(s.P, s.v).filter((m) => !deliverChain(s.P, step(s.P, s.v, m, s.moves + 1), s.order, s.next).length);
    if (!ms.length) break;
    await play(ms[0]);
  }
}
/** Solve from the current board with pie timers ignored. */
function solveFromHere(L: Route, order: number[], maxDepth: number) {
  const P = { ...G().P, init: G().v.slice(), level: { ...L, parcels: L.parcels.map((p) => ({ ...p, limit: undefined })) } };
  for (let d = 1; d <= maxDepth; d++) {
    const r = solveOrder(P, order, d, 3e6);
    if (r.par != null) return r;
  }
  return null;
}
const doneText = () => $("done").textContent ?? "";
const starsLabel = () => document.querySelector("#done .big")?.getAttribute("aria-label");

// Each test opens its route from the start, not from the round the last test left half-played (#207).
beforeEach(() => localStorage.removeItem(ROUND_KEY));

beforeAll(async () => {
  localStorage.clear();
  window.scrollTo = () => {}; // not implemented in jsdom
  const style = document.createElement("style");
  // Vitest stubs out CSS imports, so read the stylesheet straight from disk.
  style.textContent = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
  document.head.appendChild(style);
  root = document.createElement("div");
  document.body.appendChild(root);
  const errors: unknown[] = [];
  window.addEventListener("error", (e) => errors.push(e.error));
  bp = mountApp(root, ROUTES);
  await sleep(50);
  expect(errors).toEqual([]);
});

describe("route list", () => {
  it("does not preload hidden route cards before opening Help", () => {
    expect(document.querySelectorAll("#routeList .rcard")).toHaveLength(0);
  });
});

describe("every route at par", () => {
  ROUTES.forEach((L, li) => {
    it(`${L.name}: 3 stars, finish card on top, campaign navigation works`, async () => {
      const hoodIndex = NEIGHBOURHOODS.findIndex((h) => h.routes.includes(L.id));
      const hood = NEIGHBOURHOODS[hoodIndex];
      // Seed only prerequisites so any one case can run independently. Keep earlier
      // real finishes intact: one-star fixture records cannot satisfy the suite's
      // final assertion that every route actually earned three stars.
      const save = loadSave();
      for (const prior of ROUTES.slice(0, li)) {
        save.best[prior.id] ??= { stars: 1, moves: prior.par + 4 };
      }
      persist(save);
      for (const [i, prior] of NEIGHBOURHOODS.slice(0, hoodIndex).entries()) {
        markEndingSeen(undefined, i === 0 ? undefined : prior.routes.at(-1));
      }
      saveCurrent(hood.id);
      bp.reloadProgress();
      bp.map.show();
      expect(bp.map.village).toBe(hood.id);
      bp.map.select(L.id);
      $("mapStart").click();
      expect(G().L.id).toBe(L.id);
      expect($("gameView").hidden).toBe(false);
      expect(document.querySelectorAll("#plist li")).toHaveLength(L.parcels.length);
      expect(document.querySelectorAll("#board .hdl").length).toBeGreaterThan(0);

      // sort the satchel with the nudge buttons
      const target = L.solution.order;
      for (let pass = 0; pass < 6; pass++)
        for (let i = 0; i < target.length - 1; i++)
          if (target.indexOf(G().order[i]) > target.indexOf(G().order[i + 1]))
            (document.querySelector(`[data-down="${i}"]`) as HTMLButtonElement).click();
      expect(G().order).toEqual(target);

      for (const m of L.solution.moves) await play(m);
      await sleep(300);
      expect(G().phase).toBe("done");
      expect(G().moves).toBe(L.par);
      expect($("done").hidden).toBe(false);
      expect($("done").innerHTML).toMatch(/3 of 3/);

      // delivered satchel cards stay in the satchel, not as a blurred overlay
      const cards = [...document.querySelectorAll<HTMLElement>("#plist li")];
      for (const c of cards) expect(getComputedStyle(c).position).not.toBe("absolute");
      expect(+getComputedStyle($("done")).zIndex).toBeGreaterThan(+getComputedStyle($("toast")).zIndex);
      expect($("toast").classList.contains("show")).toBe(false);

      expect(loadSave().best[L.id]).toEqual({ stars: 3, moves: L.par });
      const next = document.querySelector<HTMLButtonElement>('#done [data-act="next"]');
      const routes = document.querySelector<HTMLButtonElement>('#done [data-act="routes"]');
      if (hood.routes.at(-1) !== L.id) {
        expect(next).not.toBeNull();
        next!.click();
        expect(G().li).toBe(li + 1);
        expect(G().phase).toBe("sort");
        expect($("done").hidden).toBe(true);
      } else {
        expect(next).toBeNull();
        expect(routes?.textContent).toBe("Village map");
        routes!.click();
        expect($("mapView").hidden).toBe(false);
        expect(bp.map.village).toBe(hood.id);
        expect(bp.G === null).toBe(true);
      }
    });
  });

  it("saves 3 stars for every route", () => {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY)!);
    expect(Object.keys(saved.best)).toHaveLength(ROUTES.length);
    expect(Object.values(saved.best).every((b) => (b as { stars: number }).stars === 3)).toBe(true);
  });
});

describe("Mill Pond rules", () => {
  const li = ROUTES.findIndex((r) => r.id === "millpond");
  const L = ROUTES[li];

  it("first move locks the order; undo back to sorting", async () => {
    bp.openLevel(li);
    expect(G().order).toEqual(L.def);
    await play({ t: "r", i: 0, d: 1 });
    expect(G().moves).toBe(1);
    expect(G().phase).toBe("play");
    expect(document.querySelector("[data-up]")).toBeNull();
    bp.undo();
    expect(G().moves).toBe(0);
    expect(G().phase).toBe("sort");
  });

  it("a late pie arrives cold and caps the stars", async () => {
    bp.openLevel(li);
    G().order = L.solution.order.slice();
    // Four turns restore the board while using the spare cups, so the known solution delivers the pie late.
    for (let k = 0; k < 4; k++) await play({ t: "r", i: 0, d: 1 });
    for (const m of L.solution.moves) await play(m);
    await sleep(300);
    expect(G().phase).toBe("done");
    expect(doneText()).toMatch(/pie arrived cold/);
    expect(starsLabel()).toMatch(/[12] of 3/);
  });

  it("no card while one cup is left, and a last-cup warning", async () => {
    bp.openLevel(li);
    await wasteTo(teapot(L.par) - 1);
    expect(G().phase).toBe("play");
    expect($("done").hidden).toBe(true);
    expect($("bannerText").textContent).toMatch(/Last cup/);
  });

  it("an empty pot shows the gentle out-of-tea card", async () => {
    bp.openLevel(li);
    const pot = teapot(L.par);
    await wasteTo(pot);
    await sleep(100);
    expect(G().phase).toBe("dry");
    expect(G().moves).toBe(pot);
    expect($("done").hidden).toBe(false);
    expect(doneText()).toMatch(/Pip ran out of tea!/);
    expect(doneText()).toMatch(/he will start/);
    expect(doneText()).not.toMatch(/fail|lose|loser/i);
    const restart = document.querySelector('#done [data-act="replay"]')!;
    expect(restart.textContent).toBe("Restart route");
    expect(document.querySelector("#done .btn.red")!.getAttribute("data-act")).toBe("replay");
    expect($("toast").classList.contains("show")).toBe(false);
  });

  it("moves are blocked on an empty pot, and Undo steps back one cup", async () => {
    bp.openLevel(li);
    const pot = teapot(L.par);
    await wasteTo(pot);
    await play({ t: "r", i: 0, d: 1 });
    expect(G().moves).toBe(pot);
    (document.querySelector('#done [data-act="undo"]') as HTMLButtonElement).click();
    expect(G().phase).toBe("play");
    expect(G().moves).toBe(pot - 1);
    expect($("done").hidden).toBe(true);
  });

  it("finishing on the very last cup still completes the route", async () => {
    bp.openLevel(li);
    G().order = L.solution.order.slice();
    await wasteTo(teapot(L.par) - L.par);
    const r = solveFromHere(L, G().order, L.par);
    expect(r, "a finish from the wasted board").not.toBeNull();
    for (const m of r!.line!) await play(m);
    await sleep(200);
    expect(G().phase).toBe("done");
    expect(starsLabel()).toMatch(/[12] of 3/);
  });

  it("Restart route on the tea card resets the round", async () => {
    bp.openLevel(li);
    await wasteTo(teapot(L.par));
    (document.querySelector('#done [data-act="replay"]') as HTMLButtonElement).click();
    expect(G().moves).toBe(0);
    expect(G().phase).toBe("sort");
    expect($("done").hidden).toBe(true);
  });

  it.each(["fresh", "returning"])("no stars are saved for a round that ran dry, and it can be continued (%s)", async (player) => {
    // Keep this case independent of both the campaign replays and the other dry-round tests.
    const prior = localStorage.getItem(SAVE_KEY);
    const seeded = player === "fresh" ? null : JSON.stringify({ best: { [L.id]: { stars: 3, moves: L.par } } });
    const setScores = (raw: string | null) => raw === null ? localStorage.removeItem(SAVE_KEY) : localStorage.setItem(SAVE_KEY, raw);
    try {
      setScores(seeded);
      bp = mountApp(root, ROUTES);
      bp.openLevel(li);
      await wasteTo(teapot(L.par));
      expect(G().phase).toBe("dry");
      expect($("done").hidden).toBe(false);
      expect(localStorage.getItem(SAVE_KEY) === seeded).toBe(true);
      bp = mountApp(root, ROUTES);
      expect(localStorage.getItem(SAVE_KEY) === seeded).toBe(true);
      expect($("titleContinue").hidden).toBe(false);
    } finally {
      setScores(prior);
      bp = mountApp(root, ROUTES);
    }
  });
});

describe("satchel and board rules", () => {
  it("the cat cannot move earlier or be displaced by another parcel", () => {
    bp.openLevel(ROUTES.findIndex((r) => r.id === "footbridge"));
    const before = G().order.slice();
    const up = document.querySelector('[data-up="2"]') as HTMLButtonElement;
    const down = document.querySelector('[data-down="1"]') as HTMLButtonElement;
    expect(up.disabled).toBe(true);
    expect(down.disabled).toBe(true);
    up.click();
    down.click();
    // Even synthetic events cannot bypass the handler's rule guard.
    up.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    down.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(G().order).toEqual(before);
    expect($("rulemsg").textContent).toBe("");
    (document.querySelector('[data-down="0"]') as HTMLButtonElement).click();
    expect(G().order).toEqual([1, 0, 2]);
    expect(document.activeElement?.getAttribute("data-up")).toBe("1");
  });

  it("a misplaced cat can move later to repair an old order", () => {
    bp.openLevel(ROUTES.findIndex((r) => r.id === "footbridge"));
    G().order = [2, 0, 1];
    const panel = createSatchel({ g: G, render: () => panel.renderSide() });
    panel.renderSide();
    (document.querySelector('[data-down="0"]') as HTMLButtonElement).click();
    (document.querySelector('[data-down="1"]') as HTMLButtonElement).click();
    expect(G().order).toEqual([0, 1, 2]);
  });

  it("engine defense still blocks a forced invalid cat order", () => {
    bp.openLevel(ROUTES.findIndex((r) => r.id === "footbridge"));
    G().order = [0, 2, 1];
    const panel = createSatchel({ g: G, render: () => panel.renderSide() });
    panel.renderSide();
    expect($("rulemsg").textContent).toMatch(/cat/i);
    bp.tryMove({ t: "r", i: 1, d: 1 });
    expect(G().moves).toBe(0);
  });

  it("rooted tiles say they never move", () => {
    bp.openLevel(ROUTES.findIndex((r) => r.id === "footbridge"));
    bp.tryMove({ t: "r", i: parse(ROUTES.find((r) => r.id === "footbridge")!).bld.P, d: 1 });
    expect($("toast").textContent).toMatch(/never move/);
  });

  it("the signed letter shows a latched gate", () => {
    bp.openLevel(ROUTES.findIndex((r) => r.id === "hollow"));
    expect($("plist").textContent).toMatch(/latched/i);
  });

  it("the lock and the delivered check sit on a cream disc (#140)", async () => {
    const li = ROUTES.findIndex((r) => r.id === "hollow");
    bp.openLevel(li);
    const disc = (href: string) =>
      [...document.querySelectorAll(`#board use[href="${href}"]`)].map((u) => {
        const d = u.previousElementSibling;
        return d?.tagName === "circle" ? d.getAttribute("fill") : null;
      });
    const locks = disc("#icoLock");
    expect(locks.length).toBeGreaterThan(0);
    for (const f of locks) expect(f).toBe("#fffaee");
    G().order = ROUTES[li].solution.order.slice();
    for (const m of ROUTES[li].solution.moves) await play(m);
    const checks = disc("#icoCheckRim");
    expect(checks.length).toBeGreaterThan(0);
    for (const f of checks) expect(f).toBe("#fffaee");
    bp.openLevel(li);
  });

  it("leaving a route goes back to the village map", () => {
    $("toRoutes").click();
    expect($("gameView").hidden).toBe(true);
    expect($("mapView").hidden).toBe(false);
    expect($("routesView").hidden).toBe(true);
  });
});


describe("delivery control states", () => {
  it("disables route-changing controls immediately for every delivery chain", async () => {
    let sawDelivery = false;
    let sawMultiple = false;
    for (let li = 0; li < ROUTES.length && !sawMultiple; li++) {
      bp.openLevel(li);
      G().order = ROUTES[li].solution.order.slice();
      for (const move of ROUTES[li].solution.moves) {
        const s = G();
        const chain = deliverChain(s.P, step(s.P, s.v, move, s.moves + 1), s.order, s.next);
        s.sel = s.v.findIndex((_, i) => canRotate(s.P, s.v, i));
        bp.tryMove(move);
        if (chain.length) {
          sawDelivery = true;
          sawMultiple ||= chain.length > 1;
          expect(G().busy).toBe(true);
          for (const id of ["undoBtn", "ccwBtn", "restartBtn"]) {
            const button = $(id) as HTMLButtonElement;
            expect(button.disabled, id).toBe(true);
            const before = JSON.stringify({ moves: G().moves, order: G().order, v: G().v });
            button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
            expect(JSON.stringify({ moves: G().moves, order: G().order, v: G().v })).toBe(before);
          }
        }
        await waitIdle();
        expect(($("restartBtn") as HTMLButtonElement).disabled).toBe(false);
        expect(($("undoBtn") as HTMLButtonElement).disabled).toBe(false);
        expect(($("ccwBtn") as HTMLButtonElement).disabled).toBe(
          G().phase === "done" || G().phase === "dry" || G().sel < 0 || !canRotate(G().P, G().v, G().sel),
        );
      }
    }
    expect(sawDelivery).toBe(true);
    expect(sawMultiple).toBe(true);
  });
});
