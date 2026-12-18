// @vitest-environment jsdom
// A tab that defers its own migration to the progress lock gets no storage
// event for the lock's writes. Its reads must already show the migrated shape.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAdapter, memoryAdapter, setAdapter } from "../src/save/adapter";
import { CURRENT_VERSION, readRaw } from "../src/save/core";
import { ACTIVE_KEYS } from "../src/save/keys";
import { resetPlayerProgress } from "../src/save/transaction";
import { loadSave, recordBest, refreshSave } from "../src/ui/save";

vi.mock("../src/village/data", () => ({
  NEIGHBOURHOODS: [{ id: "fixture-hood", name: "Fixture", season: "spring", routes: ["fixture-kept"], slots: [0] }],
}));
vi.mock("../src/village/progress", async (actual) => {
  const RETIRED_SPRING_ROUTES = ["fixture-retired"] as const;
  return {
    ...(await actual<typeof import("../src/village/progress")>()),
    RETIRED_SPRING_ROUTES,
    trimSpringBests: <T>(best: Record<string, T>) =>
      Object.fromEntries(Object.entries(best).filter(([id]) => !RETIRED_SPRING_ROUTES.some((cut) => cut === id))),
  };
});

const { STARS_KEY, VERSION_KEY, VILLAGE_KEY } = ACTIVE_KEYS;
const kept = { stars: 3, moves: 4 };
const retired = { stars: 2, moves: 9 };
const original = getAdapter();
let store: ReturnType<typeof memoryAdapter>;

/** A shared adapter whose lock is granted only when the test releases it. */
function heldLock() {
  const queue: Array<() => void> = [];
  Object.defineProperty(navigator, "locks", { configurable: true, value: {
    request: (_name: string, run: () => unknown) => new Promise((resolve) => queue.push(() => resolve(run()))),
  } });
  setAdapter({ ...store, shared: true });
  return queue;
}

beforeEach(() => {
  store = memoryAdapter();
  setAdapter(store);
});
afterEach(() => {
  Reflect.deleteProperty(navigator, "locks");
  setAdapter(original);
});

describe("reads while a shared tab's migration waits for the lock", () => {
  it.each([null, "1"])("the loaded save is canonical before and after its own migration (stored version %s)", async (version) => {
    const queue = heldLock();
    if (version) store.setItem(VERSION_KEY, version);
    const raw = JSON.stringify({ best: { "fixture-kept": kept, "fixture-retired": retired } });
    store.setItem(STARS_KEY, raw);

    const save = loadSave();
    expect(save.best).toEqual({ "fixture-kept": kept });
    // Reading never writes: storage changes only under the lock.
    expect(queue).toHaveLength(1);
    expect(store.getItem(STARS_KEY)).toBe(raw);
    expect(store.getItem(VERSION_KEY)).toBe(version);

    queue.shift()!();
    await Promise.resolve();
    expect(store.getItem(VERSION_KEY)).toBe(String(CURRENT_VERSION));
    expect(JSON.parse(store.getItem(STARS_KEY)!).best).toEqual({ "fixture-kept": kept });
    // No storage event reaches this tab; the same object must already match.
    expect(refreshSave(save)).toBe("unchanged");
    expect(save.best).toEqual({ "fixture-kept": kept });
  });

  it("a save holding only retired entries loads empty and its own migration is not a reset", async () => {
    const queue = heldLock();
    store.setItem(STARS_KEY, JSON.stringify({ best: { "fixture-retired": retired } }));

    const save = loadSave();
    expect(save.best).toEqual({});

    queue.shift()!();
    await Promise.resolve();
    expect(JSON.parse(store.getItem(STARS_KEY)!).best).toEqual({});
    expect(refreshSave(save)).toBe("unchanged");
    const finish = recordBest(save, "fixture-kept", 3, 5);
    queue.shift()!();
    expect(await finish).toBe("first");
  });

  it("other keys the migration rewrites read in their migrated form too", async () => {
    const queue = heldLock();
    const village = JSON.stringify({ stamped: ["fixture-retired"] });
    store.setItem(VILLAGE_KEY, village);
    store.setItem(STARS_KEY, JSON.stringify({ best: { "fixture-kept": kept, "fixture-retired": retired } }));

    expect(JSON.parse(readRaw(VILLAGE_KEY)!)).toEqual({ stamped: ["fixture-kept"] });
    expect(JSON.parse(readRaw(STARS_KEY)!).best).toEqual({ "fixture-kept": kept });
    expect(store.getItem(VILLAGE_KEY)).toBe(village);

    queue.shift()!();
    await Promise.resolve();
    expect(readRaw(VILLAGE_KEY)).toBe(store.getItem(VILLAGE_KEY));
    expect(JSON.parse(store.getItem(VILLAGE_KEY)!)).toEqual({ stamped: ["fixture-kept"] });
  });

  it("a concurrent write before the lock is kept and reported as a change", async () => {
    const queue = heldLock();
    store.setItem(STARS_KEY, JSON.stringify({ best: { "fixture-kept": kept, "fixture-retired": retired } }));
    const save = loadSave();
    // Another tab running older code writes before this tab gets the lock.
    store.setItem(STARS_KEY, JSON.stringify({ best: { "fixture-kept": kept, "fixture-retired": retired, "fixture-other": kept } }));

    queue.shift()!();
    await Promise.resolve();
    expect(refreshSave(save)).toBe("changed");
    expect(save.best).toEqual({ "fixture-kept": kept, "fixture-other": kept });
  });

  it("a reset that wins the lock first fences the migration; the projection is never written", async () => {
    const queue = heldLock();
    store.setItem(STARS_KEY, JSON.stringify({ best: { "fixture-kept": kept, "fixture-retired": retired } }));
    const save = loadSave();
    expect(save.best).toEqual({ "fixture-kept": kept });

    const reset = resetPlayerProgress();
    queue.pop()!();
    expect(await reset).toBe(true);
    queue.pop()!();
    await Promise.resolve();
    expect(store.getItem(STARS_KEY)).toBeNull();
    expect(store.getItem(VERSION_KEY)).toBeNull();
    expect(refreshSave(save)).toBe("reset");
    expect(save.best).toEqual({});
  });

  it.each(["garbage", String(CURRENT_VERSION + 1)])("version %s is read as stored, never projected, migrated or written", (version) => {
    const queue = heldLock();
    const raw = JSON.stringify({ best: { "fixture-kept": kept, "fixture-retired": retired } });
    store.setItem(VERSION_KEY, version);
    store.setItem(STARS_KEY, raw);

    expect(loadSave().best).toEqual({ "fixture-kept": kept, "fixture-retired": retired });
    expect(readRaw(STARS_KEY)).toBe(raw);
    expect(queue).toHaveLength(0);
    expect(store.getItem(STARS_KEY)).toBe(raw);
    expect(store.getItem(VERSION_KEY)).toBe(version);
  });

  it("an unshared migration that fails part way reads as stored and refuses writes", () => {
    const raw = JSON.stringify({ best: { "fixture-kept": kept, "fixture-retired": retired } });
    store.setItem(STARS_KEY, raw);
    setAdapter({ ...store, setItem: () => { throw new Error("quota"); } });

    const save = loadSave();
    expect(save.best).toEqual({ "fixture-kept": kept, "fixture-retired": retired });
    expect(readRaw(STARS_KEY)).toBe(raw);
    expect(recordBest(save, "fixture-kept", 3, 2)).toBe("failed");
    expect(store.getItem(STARS_KEY)).toBe(raw);
    expect(store.getItem(VERSION_KEY)).toBeNull();
  });
});
