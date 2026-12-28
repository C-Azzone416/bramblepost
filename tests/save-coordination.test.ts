// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACTIVE_KEYS, CURRENT_VERSION, STARS_KEY, VERSION_KEY, getAdapter, keysFor, memoryAdapter, migrate, resetProgress, setAdapter } from "../src/save";
import { resetPlayerProgress } from "../src/save/transaction";
import { loadSave, recordBest, refreshSave } from "../src/ui/save";
import { createFinish } from "../src/ui/finish";
import * as finishModule from "../src/ui/finish";
import type { GameState } from "../src/ui/game";
import { mountApp } from "../src/ui/mount";
import { ROUTES } from "../src/levels";
import { RETIRED_SPRING_ROUTES } from "../src/village/progress";

const original = getAdapter();
let store: ReturnType<typeof memoryAdapter>;
beforeEach(() => {
  store = memoryAdapter();
  setAdapter(store);
});
afterEach(() => {
  Reflect.deleteProperty(navigator, "locks");
  setAdapter(original);
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

// Hold both requests before either read so the test controls the actual write order.
function deferLocks() {
  const queue: Array<() => void> = [];
  Object.defineProperty(navigator, "locks", { configurable: true, value: {
    request: (name: string, callback: () => unknown) => {
      expect(name).toBe(STARS_KEY);
      return new Promise((resolve) => queue.push(() => resolve(callback())));
    },
  } });
  setAdapter({ ...store, shared: true });
  return queue;
}

describe("regular save coordination", () => {
  it.each([true, false])("retains distinct concurrent finishes in either order (reverse %s)", async (reverse) => {
    const queue = deferLocks();
    const a = loadSave(), b = loadSave();
    const finishes = [recordBest(a, "a", 3, 4), recordBest(b, "b", 2, 9)];
    expect(queue).toHaveLength(2);
    if (reverse) queue.reverse();
    queue.forEach((lock) => lock());
    expect(await Promise.all(finishes)).toEqual(["first", "first"]);
    expect(loadSave().best).toEqual({ a: { stars: 3, moves: 4 }, b: { stars: 2, moves: 9 } });
  });

  it.each([true, false])("retains higher stars, then fewer moves, from stale tabs (reverse %s)", async (reverse) => {
    const a = loadSave(), b = loadSave(), c = loadSave();
    const finishes = [() => recordBest(a, "a", 2, 4), () => recordBest(b, "a", 3, 9), () => recordBest(c, "a", 3, 8)];
    if (reverse) finishes.reverse();
    expect(finishes.map((run) => run())).toEqual(["first", "replay", "replay"]);
    expect(loadSave().best.a).toEqual({ stars: 3, moves: 8 });
  });

  it.each([0, 1])("holds legacy v%i migration until the lock and drops it if reset won", async (version) => {
    const queue = deferLocks();
    const legacy = JSON.stringify({ best: { a: { stars: 2, moves: 6 }, [RETIRED_SPRING_ROUTES[0]]: { stars: 1, moves: 8 } } });
    if (version) store.setItem(VERSION_KEY, String(version));
    store.setItem(STARS_KEY, legacy);
    loadSave();
    loadSave();
    expect(queue).toHaveLength(1);
    expect(store.getItem(STARS_KEY)).toBe(legacy);
    const reset = resetPlayerProgress();
    queue.pop()!();
    expect(await reset).toBe(true);
    queue.pop()!();
    expect(store.getItem(STARS_KEY)).toBeNull();
    expect(store.getItem(VERSION_KEY)).toBeNull();
  });

  it("does not stamp a legacy save as migrated when the browser storage getter is unavailable", () => {
    const legacy = JSON.stringify({ best: { a: { stars: 2, moves: 6 } } });
    store.setItem(STARS_KEY, legacy);
    setAdapter({ ...store, shared: true, getItem: () => null, openStore: () => { throw new Error("temporary"); } });
    expect(migrate().ok).toBe(false);
    expect(store.getItem(VERSION_KEY)).toBeNull();
    expect(store.getItem(STARS_KEY)).toBe(legacy);
  });

  it("migrates the latest legacy records under lock before a competing finish", async () => {
    const queue = deferLocks();
    store.setItem(VERSION_KEY, "1");
    store.setItem(STARS_KEY, JSON.stringify({ best: { [RETIRED_SPRING_ROUTES[0]]: { stars: 1, moves: 8 } } }));
    const first = loadSave();
    const finish = recordBest(first, "new", 3, 5);
    store.setItem(STARS_KEY, JSON.stringify({ best: { a: { stars: 2, moves: 6 }, [RETIRED_SPRING_ROUTES[0]]: { stars: 1, moves: 8 } } }));
    queue.shift()!();
    expect(store.getItem(VERSION_KEY)).toBe(String(CURRENT_VERSION));
    expect(loadSave().best).toEqual({ a: { stars: 2, moves: 6 } });
    queue.shift()!();
    expect(await finish).toBe("first");
    expect(loadSave().best).toEqual({ a: { stars: 2, moves: 6 }, new: { stars: 3, moves: 5 } });
  });

  it("does not restore a delayed finish across reset, even after fresh progress", async () => {
    const queue = deferLocks();
    const stale = loadSave();
    const delayed = recordBest(stale, "before", 2, 7);
    const reset = resetPlayerProgress();
    queue.pop()!();
    expect(await reset).toBe(true);
    const fresh = recordBest(loadSave(), "after", 3, 5);
    queue.pop()!();
    expect(await fresh).toBe("first");
    queue.pop()!();
    expect(await delayed).toBe("reset");
    expect(loadSave().best).toEqual({ after: { stars: 3, moves: 5 } });
    expect(refreshSave(stale)).toBe("reset");
    expect(stale.best).toEqual(loadSave().best);
  });

  it("revokes a queued finish even when a browser clear removed the generation marker", async () => {
    const queue = deferLocks();
    const tab = loadSave();
    const delayed = recordBest(tab, "before", 2, 7);
    store.data.clear();
    expect(refreshSave(tab, true)).toBe("reset");
    queue.pop()!();
    expect(await delayed).toBe("reset");
    expect(loadSave().best).toEqual({});
  });

  it("leaves another pack's reset boundary and records intact", () => {
    const other = keysFor("stand-in");
    const before = loadSave();
    expect(resetProgress(store, other)).toBe(true);
    expect(recordBest(before, "a", 3, 4)).toBe("first");
    expect(store.getItem(other.RESET_KEY)).toBeTruthy();
    expect(store.getItem(ACTIVE_KEYS.RESET_KEY)).toBeNull();
  });

  it("recovers from transient initial and commit reads without truncating valid records", () => {
    recordBest(loadSave(), "old", 2, 7);
    const read = store.getItem;
    let failed = true;
    store.getItem = (key) => {
      if (failed && key === STARS_KEY) throw new Error("transient");
      return read(key);
    };
    const stale = loadSave();
    expect(recordBest(stale, "new", 3, 6)).toBe("failed");
    expect(stale.best).toEqual({});
    failed = false;
    expect(recordBest(stale, "new", 3, 6)).toBe("first");
    expect(loadSave().best).toEqual({ old: { stars: 2, moves: 7 }, new: { stars: 3, moves: 6 } });
  });

  it("retries an identical finish when the write throws and keeps its peers", () => {
    recordBest(loadSave(), "old", 2, 7);
    const stale = loadSave();
    const write = store.setItem;
    store.setItem = () => { throw new Error("quota"); };
    expect(recordBest(stale, "new", 3, 6)).toBe("failed");
    expect(stale.best).toEqual({ old: { stars: 2, moves: 7 } });
    store.setItem = write;
    expect(recordBest(stale, "new", 3, 6)).toBe("first");
    expect(loadSave().best).toEqual({ old: { stars: 2, moves: 7 }, new: { stars: 3, moves: 6 } });
  });

  it("refuses a queued write when switching adapters", async () => {
    const queue = deferLocks();
    const delayed = recordBest(loadSave(), "old", 2, 7);
    setAdapter(memoryAdapter());
    queue.pop()!();
    expect(await delayed).toBe("failed");
    expect(store.getItem(STARS_KEY)).toBeNull();
    expect(loadSave().best).toEqual({});
  });

  it("refuses an unknown or newer save at write time", () => {
    const stale = loadSave();
    for (const version of ["?", String(CURRENT_VERSION + 1)]) {
      store.setItem(VERSION_KEY, version);
      expect(recordBest(stale, "a", 2, 7)).toBe("failed");
      expect(store.getItem(STARS_KEY)).toBeNull();
    }
  });

  it("makes a dropped write visible and retries the same result before celebrating", () => {
    document.body.innerHTML = '<div id="board" tabindex="0"></div><div id="done" hidden></div>';
    const L = { id: "a", name: "Test", par: 4, parcels: [] };
    const s = { L, li: 0, moves: 4, phase: "play", got: [] } as unknown as GameState;
    const afterRoute = vi.fn((_: unknown, go: () => void) => go());
    const host = { G: s, g: () => s, routes: [s.L], opts: { afterRoute }, save: loadSave(),
      clearToast: vi.fn(), renderSide: vi.fn(), openLevel: vi.fn(), restart: vi.fn(), undo: vi.fn(),
      backToRoutes: vi.fn(), stored: vi.fn(), canPlay: () => false };
    const write = store.setItem;
    store.setItem = () => {};
    createFinish(host).finish();
    expect(document.querySelector("#saveStatus")?.textContent).toContain("wasn’t saved");
    expect(document.querySelector(".big")?.getAttribute("aria-label")).toBe("3 of 3 stars");
    expect(afterRoute).toHaveBeenCalledOnce();
    expect(host.save.best).toEqual({});
    store.setItem = write;
    document.querySelector<HTMLButtonElement>('[data-act="retry"]')!.click();
    expect(afterRoute).toHaveBeenCalledOnce();
    expect(loadSave().best.a).toEqual({ stars: 3, moves: 4 });
  });

  it("preserves a returning tab’s state when the storage getter is temporarily denied", () => {
    let blocked = false;
    setAdapter({ ...store, openStore: () => {
      if (blocked) throw new Error("temporary");
      return store;
    }, getItem: (key) => blocked ? null : store.getItem(key) });
    recordBest(loadSave(), "a", 3, 4);
    const stale = loadSave();
    blocked = true;
    expect(refreshSave(stale)).toBe("unchanged");
    expect(stale.best.a).toEqual({ stars: 3, moves: 4 });
  });

  it("retires a stale completion even when the reset event never reaches this tab", () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const flow = vi.spyOn(finishModule, "createFinish");
    const root = document.createElement("div");
    document.body.append(root);
    recordBest(loadSave(), ROUTES[0].id, 3, 4);
    const app = mountApp(root, ROUTES, { skipTitle: true });
    app.map.hide();
    app.openLevel(1);
    const s = app.G!;
    s.hist.push({ ...s, move: { t: "row", y: 0, d: 1 } });
    s.moves = 4;
    expect(resetProgress()).toBe(true);
    // Exercise the actual finish host without replaying puzzle data.
    flow.mock.results[0].value.finish();
    expect(app.G === null).toBe(true);
    expect(app.map.visible).toBe(true);
    expect(document.getElementById("mapNews")?.textContent).toContain("reset");
    app.undo();
    app.restart();
    expect(app.G === null).toBe(true);
    expect(loadSave().best).toEqual({});
    app.dispose();
  });

  it("synchronizes on returning and cancels an active round on another tab's reset", () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const root = document.createElement("div");
    document.body.append(root);
    const app = mountApp(root, ROUTES);
    recordBest(loadSave(), ROUTES[0].id, 3, 4);
    window.dispatchEvent(new Event("pageshow"));
    expect(app.title.returning).toBe(true);
    document.getElementById("titleContinue")!.click();
    app.map.hide();
    app.openLevel(0);
    expect(app.G).not.toBeNull();
    expect(resetProgress()).toBe(true);
    window.dispatchEvent(new StorageEvent("storage", { key: ACTIVE_KEYS.RESET_KEY }));
    expect(app.G === null).toBe(true);
    expect(app.map.visible).toBe(true);
    expect(app.title.returning).toBe(false);
    app.dispose();
  });
});
