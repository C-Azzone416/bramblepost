// @vitest-environment jsdom
/** The half-played route (#207): saved after each move, carried on after a reload, and never trusted blindly. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allMoves, apply, deliverChain, parse, teapot, type Move } from "../src/engine";
import { ROUTES } from "../src/levels";
import { readSnapshot, scratchAdapter, snapshot as copySave, writeSnapshot } from "../src/preview/sandbox";
import { ACTIVE_KEYS, CURRENT_VERSION, ROUND_KEY, STARS_KEY, VERSION_KEY, getAdapter, memoryAdapter, resetProgress, setAdapter, type StorageAdapter } from "../src/save";
import { dropUnsaved } from "../src/save/session";
import { mountApp, type App } from "../src/ui/mount";
import { claimRound, halfPlayed, loadRound, newRound, replay, saveRound } from "../src/ui/round";
import { loadSave, recordBest } from "../src/ui/save";

const $ = (id: string) => document.getElementById(id)!;
const R = ROUTES[0];
const real = getAdapter();
let store: ReturnType<typeof memoryAdapter>;
let root: HTMLElement;
let app: App;

/** Load the page again on whatever is stored. */
function reload(skipTitle = true) {
  app?.dispose();
  root?.remove();
  root = document.createElement("div");
  document.body.append(root);
  app = mountApp(root, ROUTES, { skipTitle });
}
/** Let pending promises and Pip's walk finish. Not "all timers": the board's idle animation never ends. */
const idle = async () => {
  await vi.advanceTimersByTimeAsync(20);
  for (let n = 0; n < 400 && app.G?.busy; n++) await vi.advanceTimersByTimeAsync(50);
};
const play = async (m: Move) => (app.tryMove(m), await idle());
const stored = () => JSON.parse(store.getItem(ROUND_KEY)!);
/** Everything about a round the player could notice. */
const state = () => {
  const { v, ids, order, next, at, moves, got, hist, phase } = app.G!;
  return structuredClone({ v, ids, order, next, at, moves, got, hist, phase });
};
/** A move that delivers nothing, so a round can be left half way. */
const idleMove = (): Move => {
  const s = app.G!;
  return allMoves(s.P, s.v).find((m) => !deliverChain(s.P, apply(s.P, s.v, m), s.order, s.next).length)!;
};
/** Put a round for route 1 in storage as the game would, then change it. */
function plant(change: (p: Record<string, unknown>) => unknown = (p) => p) {
  const m = allMoves(parse(R), parse(R).init)[0];
  saveRound(claimRound(), R, replay(R, newRound(R).order, [m])!);
  store.setItem(ROUND_KEY, JSON.stringify(change(stored())));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  document.documentElement.classList.add("reduce-motion");
  store = memoryAdapter();
  setAdapter(store);
  reload();
});
afterEach(() => {
  app.dispose();
  root.remove();
  document.documentElement.classList.remove("reduce-motion");
  setAdapter(real);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("save and restore", () => {
  ROUTES.forEach((L, i) =>
    it(`route ${i + 1}: comes back exactly after every move, and undoes the same way`, async () => {
      app.openLevel(i);
      app.G!.order = L.solution.order.slice();
      for (const m of L.solution.moves.slice(0, -1)) {
        await play(m);
        const live = state();
        reload();
        app.openLevel(i);
        expect(state()).toEqual(live);
      }
      while (app.G!.hist.length) {
        const want = app.G!.hist.at(-1)!;
        app.undo();
        const { v, ids, moves, next, at, got } = app.G!;
        expect({ v, ids, moves, next, at, got, move: want.move }).toEqual(want);
      }
      expect(store.getItem(ROUND_KEY)).toBeNull(); // back at the start: nothing to continue
    }),
  );

  it("is stored before any animation, and says so when it is continued", async () => {
    app.openLevel(0);
    app.tryMove(idleMove());
    expect(stored().moves).toHaveLength(1); // no timer has run yet
    await idle();
    reload();
    expect(app.map.selected).toBe(R.id);
    expect($("mapPanel").textContent).toContain("Half-played · 1 move so far");
    expect($("mapStart").textContent).toBe("Continue route");
    $("mapStart").click();
    expect(app.G!.moves).toBe(1);
    expect($("toast").textContent).toContain("Carrying on from 1 move.");
    expect($("toast").classList.contains("show")).toBe(true);
    expect($("satchelState").textContent).toBe("Order locked");
  });

  it("carries on after going back to the map", async () => {
    app.openLevel(0);
    await play(idleMove());
    const live = state();
    $("toRoutes").click();
    expect($("mapStart").textContent).toBe("Continue route");
    $("mapStart").click();
    expect(state()).toEqual(live);
  });

  it("finishes after a reload with the stars the whole round earned", async () => {
    app.openLevel(0);
    app.G!.order = R.solution.order.slice();
    await play(R.solution.moves[0]);
    reload();
    app.openLevel(0);
    for (const m of R.solution.moves.slice(1)) await play(m);
    expect(loadSave().best[R.id]).toEqual({ stars: 3, moves: R.par });
    expect(store.getItem(ROUND_KEY)).toBeNull();
  });

  it("completes a round whose page closed before Pip's last walk ended", async () => {
    app.openLevel(0);
    app.G!.order = R.solution.order.slice();
    for (const m of R.solution.moves.slice(0, -1)) await play(m);
    app.tryMove(R.solution.moves.at(-1)!);
    reload();
    expect(loadSave().best).toEqual({});
    app.openLevel(0);
    await idle();
    expect(loadSave().best[R.id]).toEqual({ stars: 3, moves: R.par });
    expect($("done").hidden).toBe(false);
    expect(store.getItem(ROUND_KEY)).toBeNull();
  });

  it("comes back on the out-of-tea card, where Undo still works", async () => {
    app.openLevel(0);
    while (app.G!.phase !== "dry") await play(idleMove());
    reload();
    app.openLevel(0);
    expect(app.G!.phase).toBe("dry");
    expect($("done").hidden).toBe(false);
    app.undo();
    expect(app.G!.moves).toBe(teapot(R.par) - 1);
    expect(app.G!.phase).toBe("play");
  });
});

describe("clearing", () => {
  it("Restart starts fresh, and stays fresh after a reload", async () => {
    app.openLevel(0);
    await play(idleMove());
    app.restart();
    expect(app.G!.moves).toBe(0);
    expect(store.getItem(ROUND_KEY)).toBeNull();
    reload();
    expect($("mapStart").textContent).toBe("Start route");
    app.openLevel(0);
    expect(app.G!.phase).toBe("sort");
  });

  it("keeps one route: opening or restarting another leaves it, a move there replaces it", async () => {
    app.openLevel(0);
    await play(idleMove());
    app.openLevel(1);
    app.restart();
    expect(stored().route).toBe(R.id);
    await play(idleMove());
    expect(stored().route).toBe(ROUTES[1].id);
    app.openLevel(0);
    expect(app.G!.moves).toBe(0);
  });

  it("New Game clears it, and a player with nothing else saved is offered Continue", async () => {
    app.openLevel(0);
    await play(idleMove());
    reload(false);
    expect($("titleContinue").hidden).toBe(false);
    $("titleNew").click();
    $("titleNewYes").click();
    await idle();
    expect(store.getItem(ROUND_KEY)).toBeNull();
    app.openLevel(0);
    expect(app.G!.moves).toBe(0);
  });

  it("a tab left open across a reset cannot bring its round back", async () => {
    app.openLevel(0);
    await play(idleMove());
    const old = store.getItem(ROUND_KEY)!;
    expect(resetProgress()).toBe(true);
    await play(idleMove());
    expect(store.getItem(ROUND_KEY)).toBeNull();
    store.setItem(ROUND_KEY, old); // a write that raced the reset
    expect(loadRound(R)).toBeNull();
  });

  it("a finish that could not be stored keeps the round, to try again after a reload", async () => {
    app.openLevel(0);
    app.G!.order = R.solution.order.slice();
    const write = store.setItem;
    store.setItem = (k, v) => void (k === STARS_KEY || write(k, v));
    for (const m of R.solution.moves) await play(m);
    expect($("done").textContent).toContain("wasn’t saved");
    store.setItem = write;
    dropUnsaved(); // a real reload loses what was only in memory
    reload();
    app.openLevel(0);
    await idle();
    expect(loadSave().best[R.id]).toEqual({ stars: 3, moves: R.par });
  });

  it("a slow finish clears its own round only, even if the player has left or started again", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { locks: { request: async (_: string, run: () => unknown) => (await gate, run()) } }));
    setAdapter({ ...store, shared: true } as StorageAdapter);
    store.setItem(VERSION_KEY, String(CURRENT_VERSION));
    reload();
    app.openLevel(0);
    app.G!.order = R.solution.order.slice();
    for (const m of R.solution.moves) await play(m);
    app.restart();
    await play(idleMove());
    release();
    await idle();
    expect(loadSave().best[R.id]?.stars).toBe(3);
    expect(stored().moves).toHaveLength(1);
    vi.unstubAllGlobals();
  });
});

describe("saves that do not fit", () => {
  const bad: [string, (p: Record<string, unknown>) => unknown][] = [
    ["another board", (p) => ({ ...p, board: "[]" })],
    ["no board", ({ board: _, ...p }) => p],
    ["an unknown route", (p) => ({ ...p, route: "nowhere" })],
    ["no reset marker", ({ reset: _, ...p }) => p],
    ["no moves", (p) => ({ ...p, moves: [] })],
    ["moves that are not a list", (p) => ({ ...p, moves: { length: 1 } })],
    ["more moves than tea", (p) => ({ ...p, moves: Array(teapot(R.par) + 1).fill((p.moves as Move[])[0]) })],
    ["a move off the board", (p) => ({ ...p, moves: [{ t: "r", i: 9999, d: 1 }] })],
    ["a negative row", (p) => ({ ...p, moves: [{ t: "row", y: -1, d: 1 }] })],
    ["a move that is not allowed", (p) => ({ ...p, moves: [{ t: "r", i: parse(R).bld.P, d: 1 }] })],
    ["a wrong direction", (p) => ({ ...p, moves: [{ t: "row", y: 0, d: 5 }] })],
    ["an empty move", (p) => ({ ...p, moves: [null] })],
    ["a short order", (p) => ({ ...p, order: [] })],
    ["a repeated parcel", (p) => ({ ...p, order: R.parcels.map(() => 0) })],
    ["a list", () => []],
    ["a number", () => 7],
    ["null", () => null],
  ];
  it("accepts the planted save before it is damaged", () => {
    plant();
    expect(halfPlayed(ROUTES)).toEqual({ id: R.id, moves: 1 });
  });
  it.each(bad)("%s: the route starts fresh and best stars stay", (_, change) => {
    void recordBest(loadSave(), R.id, 2, 5);
    plant(change);
    reload();
    app.openLevel(0);
    expect(app.G!.moves).toBe(0);
    expect(app.G!.phase).toBe("sort");
    expect(loadSave().best[R.id]).toEqual({ stars: 2, moves: 5 });
  });
  it("text that is not JSON is ignored", () => {
    store.setItem(ROUND_KEY, "{half");
    expect(halfPlayed(ROUTES)).toBeNull();
    app.openLevel(0);
    expect(app.G!.moves).toBe(0);
  });
  it("moves after the last delivery are refused", () => {
    const { order, moves } = R.solution;
    expect(replay(R, order, moves)!.next).toBe(order.length);
    expect(replay(R, order, [...moves, moves[0]])).toBeNull();
  });
});

describe("other saves", () => {
  it("a save from before this feature loads as it was and can hold a round", async () => {
    store.data.clear();
    store.setItem(STARS_KEY, JSON.stringify({ best: { [R.id]: { stars: 2, moves: 5 } } }));
    reload();
    app.openLevel(0);
    await play(idleMove());
    expect(stored().moves).toHaveLength(1);
    expect(loadSave().best[R.id]).toEqual({ stars: 2, moves: 5 });
  });

  it("a save from a newer version is never written", async () => {
    store.setItem(VERSION_KEY, String(CURRENT_VERSION + 1));
    app.openLevel(0);
    await play(idleMove());
    expect(app.G!.moves).toBe(1);
    expect(store.getItem(ROUND_KEY)).toBeNull();
  });

  it("storage that throws never stops play", async () => {
    const boom = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    setAdapter({ getItem: boom, setItem: boom, removeItem: boom });
    reload();
    app.openLevel(0);
    await play(idleMove());
    app.undo();
    app.restart();
    expect(app.G!.moves).toBe(0);
  });

  it("the preview scratch save holds its own round, and a swapped save is never written into", async () => {
    resetProgress(); // so the copy has a reset marker to carry
    reload();
    app.openLevel(0);
    await play(idleMove());
    const mine = store.getItem(ROUND_KEY);
    writeSnapshot(store, copySave(store, ACTIVE_KEYS));
    setAdapter(scratchAdapter(store));
    expect(loadRound(R)!.moves).toBe(1); // the scratch save starts as a copy
    await play(idleMove()); // the round opened on the real save does not leak into the scratch one
    expect(readSnapshot(store)[ROUND_KEY]).toBe(mine);
    reload();
    app.openLevel(0);
    await play(idleMove());
    expect(JSON.parse(readSnapshot(store)[ROUND_KEY]).moves).toHaveLength(2);
    expect(store.getItem(ROUND_KEY)).toBe(mine);
    setAdapter(store); // back to the real save under a live scratch round
    await play(idleMove());
    expect(store.getItem(ROUND_KEY)).toBe(mine);
  });
});
