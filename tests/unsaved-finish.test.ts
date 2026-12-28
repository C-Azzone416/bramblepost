// @vitest-environment jsdom
/** A browser that can't save: a finished route still counts for the session, and is never reported as saved. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allMoves, apply, deliverChain, type Move } from "../src/engine";
import { ROUTES } from "../src/levels";
import { ROUND_KEY, STARS_KEY, getAdapter, memoryAdapter, resetProgress, setAdapter } from "../src/save";
import { dropUnsaved } from "../src/save/session";
import { localStorageAdapter } from "../src/save/adapter";
import { mountApp, type App } from "../src/ui/mount";
import { loadSave } from "../src/ui/save";

const $ = (id: string) => document.getElementById(id)!;
const [A, B] = ROUTES;
const real = getAdapter();
let app: App;
let root: HTMLElement;
let store: ReturnType<typeof memoryAdapter>;
let broken: "" | "write" | "read";

const boom = () => {
  throw new DOMException("no", "QuotaExceededError");
};
/** The browser adapter over a Map, so both faults go through the real code paths. */
function install() {
  const ls = {
    getItem: (k: string) => store.getItem(k),
    setItem: (k: string, v: string) => (broken === "write" ? boom() : store.setItem(k, v)),
    removeItem: (k: string) => store.removeItem(k),
  };
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => (broken === "read" ? boom() : (ls as Storage)));
  setAdapter({ ...localStorageAdapter(), shared: false });
}
function mount() {
  app?.dispose();
  root?.remove();
  root = document.createElement("div");
  document.body.append(root);
  app = mountApp(root, ROUTES, { skipTitle: true });
}
const idle = async () => {
  await vi.advanceTimersByTimeAsync(20);
  for (let n = 0; n < 400 && app.G?.busy; n++) await vi.advanceTimersByTimeAsync(50);
};
const play = async (m: Move) => (app.tryMove(m), await idle());
async function solve(i: number) {
  app.openLevel(i);
  const { order, moves } = ROUTES[i].solution;
  app.G!.order = order.slice();
  for (const m of moves) await play(m);
}
const click = (act: string) => $("done").querySelector<HTMLButtonElement>(`[data-act="${act}"]`)!.click();
const status = () => document.getElementById("saveStatus");
const stored = () => JSON.parse(store.getItem(STARS_KEY) ?? '{"best":{}}').best;
const lanes = () => (app.map.show(), app.map.progress.hoods[0].lanes);
const three = (L: (typeof ROUTES)[number]) => ({ stars: 3, moves: L.par });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  document.documentElement.classList.add("reduce-motion");
  store = memoryAdapter();
  broken = "";
  dropUnsaved();
  install();
});
afterEach(() => {
  app.dispose();
  root.remove();
  app = undefined!;
  document.documentElement.classList.remove("reduce-motion");
  setAdapter(real);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe.each(["write", "read"] as const)("when localStorage fails on %s", (fault) => {
  beforeEach(() => {
    broken = fault;
    mount();
  });

  it("shows the normal card with a warning, and Next route and the map carry on", async () => {
    await solve(0);
    expect($("done").textContent).toContain("Route complete");
    expect($("done").querySelector(".big")!.getAttribute("aria-label")).toBe("3 of 3 stars");
    expect(status()!.getAttribute("role")).toBe("alert");
    expect(status()!.textContent).toContain("wasn’t saved. It will be lost if you close or reload");
    expect($("done").querySelector('[data-act="retry"]')).not.toBeNull();
    expect($("done").querySelector('[data-act="routes"]')!.textContent).toBe("Village map");
    expect(lanes()[0]).toMatchObject({ state: "done", stars: 3 });
    expect(lanes()[1].state).toBe("open");
    expect($("mapPanel").textContent).not.toContain("Half-played");
    click("next");
    expect(app.G!.L.id).toBe(B.id);
    await solve(1);
    expect(lanes().slice(0, 2).map((l) => l.state)).toEqual(["done", "done"]);
    expect(stored()).toEqual({});
  });

  it("opens a finished route fresh, and replaying it keeps one record", async () => {
    await solve(0);
    app.openLevel(0);
    expect(app.G!.moves).toBe(0);
    expect($("done").hidden).toBe(true);
    await solve(0);
    lanes();
    expect(app.map.progress.stamps).toBe(1);
  });

  it("saves on retry into empty storage, and only then says so", async () => {
    await solve(0);
    click("retry");
    expect(status()!.textContent).toContain("Still not saved");
    broken = "";
    click("retry");
    expect(status()!.textContent).toBe("Saved.");
    expect($("done").querySelector<HTMLElement>('[data-act="retry"]')!.hidden).toBe(true);
    expect(document.activeElement!.getAttribute("data-act")).toBe("next");
    expect(stored()).toEqual({ [A.id]: three(A) });
    expect(store.getItem(ROUND_KEY)).toBeNull();
    expect(lanes()[1].state).toBe("open");
  });

  it("saves the earlier finish with the next one", async () => {
    await solve(0);
    broken = "";
    click("next");
    await solve(1);
    expect(status()).toBeNull();
    expect(stored()).toEqual({ [A.id]: three(A), [B.id]: three(B) });
  });

  it("keeps a better stored record", async () => {
    await solve(0);
    broken = "";
    const better = { stars: 3, moves: 1 };
    store.setItem(STARS_KEY, JSON.stringify({ best: { [A.id]: better } }));
    expect(loadSave().best[A.id]).toEqual(better);
    click("retry");
    expect(stored()).toEqual({ [A.id]: better });
  });

  it("is cleared by a reset", async () => {
    await solve(0);
    broken = "";
    expect(resetProgress()).toBe(true);
    app.forgetProgress(); // what the app does after its own reset
    expect(loadSave().best).toEqual({});
    expect(lanes()[1].state).toBe("locked");
    await solve(1);
    expect(Object.keys(stored())).toEqual([B.id]);
  });
});

describe("resets seen only in storage", () => {
  const prior = { stars: 1, moves: 20 };
  beforeEach(() => {
    store.setItem(STARS_KEY, JSON.stringify({ best: { [A.id]: prior } }));
    mount();
    broken = "write";
  });

  it.each(["marker", "emptied"])("another tab's reset (%s) drops unsaved finishes", async (kind) => {
    await solve(1);
    broken = "";
    store.removeItem(STARS_KEY);
    if (kind === "marker") store.setItem("bramblepost-reset-generation", "other-tab");
    window.dispatchEvent(new Event("pageshow"));
    expect(loadSave().best).toEqual({});
    expect(lanes()[1].state).toBe("locked");
  });

  it("New Game drops them even when storage refuses the reset", async () => {
    await solve(1);
    app.dispose();
    app = mountApp(root, ROUTES);
    $("titleNew").click();
    $("titleNewYes").click();
    await idle();
    expect(loadSave().best[B.id]).toBeUndefined();
  });
});

describe("a half-played route and a failed write", () => {
  const quiet = (): Move => {
    const s = app.G!;
    return allMoves(s.P, s.v).find((m) => !deliverChain(s.P, apply(s.P, s.v, m), s.order, s.next).length)!;
  };

  it("doesn't bring back an older position after a reload", async () => {
    mount();
    app.openLevel(0);
    await play(quiet());
    expect(store.getItem(ROUND_KEY)).not.toBeNull();
    broken = "write";
    await play(quiet());
    expect(store.getItem(ROUND_KEY)).toBeNull();
    broken = "";
    mount();
    app.openLevel(0);
    expect(app.G!.moves).toBe(0);
  });

  it("leaves another route's round alone", async () => {
    mount();
    app.openLevel(0);
    await play(quiet());
    const mine = store.getItem(ROUND_KEY);
    broken = "write";
    app.openLevel(1);
    await play(quiet());
    expect(store.getItem(ROUND_KEY)).toBe(mine);
  });
});
