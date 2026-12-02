// @vitest-environment jsdom
/**
 * Preview tools (#120): jumps play on a scratch save and never write the real one, every season's village map
 * can be opened (even ones with no routes yet), any route opens directly, and a production build has none of it.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AUTUMN, ROUTES, SUMMER } from "../src/levels";
import { TWIST_PREVIEW } from "../src/preview/twists";
import { ACTIVE_KEYS, CURRENT_VERSION, getAdapter, localStorageAdapter, memoryAdapter, setAdapter } from "../src/save";
import { NEIGHBOURHOODS } from "../src/village/data";
import { villageProgress } from "../src/village/progress";
import {
  SCRATCH_PREFIX,
  SESSION_KEY,
  SNAPSHOT_KEY,
  bootPreview,
  clearSession,
  hasSnapshot,
  removeSnapshot,
  needsOpenAll,
  readSession,
  readSessionStrict,
  readSnapshot,
  scratchAdapter,
  seedVillage,
  snapshot,
  writeSession,
  type Preview,
} from "../src/preview";

const $ = (id: string) => document.getElementById(id)!;
const K = ACTIVE_KEYS;
const spring = NEIGHBOURHOODS[0];

/** A real save part way through spring: first two routes done. */
const REAL: Record<string, string> = {
  [K.VERSION_KEY]: String(CURRENT_VERSION),
  [K.STARS_KEY]: JSON.stringify({ best: { primrose: { stars: 2, moves: 9 }, millpond: { stars: 3, moves: 7 } } }),
  [K.VILLAGE_KEY]: JSON.stringify({ stamped: ["primrose", "millpond"] }),
};

function sessionStore() {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

/** The real save's keys only (nothing the preview tools own), as stored. */
const realKeys = (data: Map<string, string>) => Object.fromEntries([...data].filter(([k]) => !k.startsWith(SCRATCH_PREFIX)));

describe("scratch save helpers", () => {
  it("keeps the whole scratch save in one value and never touches another key", () => {
    const base = memoryAdapter({ [K.STARS_KEY]: "real" });
    const s = scratchAdapter(base);
    expect(s.getItem(K.STARS_KEY)).toBeNull();
    s.setItem(K.STARS_KEY, "scratch");
    s.setItem(K.VERSION_KEY, String(CURRENT_VERSION));
    expect(base.data.get(K.STARS_KEY)).toBe("real");
    expect([...base.data.keys()].sort()).toEqual([K.STARS_KEY, SNAPSHOT_KEY].sort());
    expect(readSnapshot(base)).toEqual({ [K.STARS_KEY]: "scratch", [K.VERSION_KEY]: String(CURRENT_VERSION) });
    s.removeItem(K.STARS_KEY);
    expect(s.getItem(K.STARS_KEY)).toBeNull();
    expect(s.getItem(K.VERSION_KEY)).toBe(String(CURRENT_VERSION));
    expect(base.data.get(K.STARS_KEY)).toBe("real");
  });

  it("reads a missing or damaged snapshot as empty", () => {
    const base = memoryAdapter();
    expect(readSnapshot(base)).toEqual({});
    for (const bad of ["{nope", "[1]", "null", '{"a":1}']) {
      base.data.set(SNAPSHOT_KEY, bad);
      expect(readSnapshot(base)).toEqual({});
    }
  });

  it("reads and writes the session, and garbage reads as off", () => {
    const s = sessionStore();
    expect(readSession(s)).toEqual({ scratch: false, openAll: false });
    writeSession(s, { scratch: true, openAll: true });
    expect(readSession(s)).toEqual({ scratch: true, openAll: true });
    writeSession(s, { scratch: false, openAll: false });
    expect(s.m.has(SESSION_KEY)).toBe(false);
    s.m.set(SESSION_KEY, "{nope");
    expect(readSession(s)).toEqual({ scratch: false, openAll: false });
    expect(readSession(null)).toEqual({ scratch: false, openAll: false });
  });

  it("a session write throws on a storage error, a throwing read-back or a value that doesn't read back", () => {
    const boom = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    const s = sessionStore();
    writeSession(s, { scratch: true, openAll: false });
    // the old value already matches, but the write itself threw: still a failure
    expect(() => writeSession({ ...s, setItem: boom }, { scratch: true, openAll: false })).toThrow();
    expect(() => writeSession({ ...s, removeItem: boom }, { scratch: false, openAll: false })).toThrow();
    // the write went through but reading it back threw
    expect(() => writeSession({ ...s, getItem: boom }, { scratch: false, openAll: false })).toThrow();
    expect(() => writeSession({ ...s, setItem: () => {} }, { scratch: true, openAll: true })).toThrow();
    expect(() => readSessionStrict({ ...s, getItem: boom })).toThrow();
    expect(readSession({ ...s, getItem: boom })).toEqual({ scratch: false, openAll: false });
    // no store: only off holds
    expect(() => writeSession(null, { scratch: false, openAll: false })).not.toThrow();
    expect(() => writeSession(null, { scratch: true, openAll: false })).toThrow();
  });

  it("clears the session flag by removing it, or by overwriting it when removal fails, and says when neither held", () => {
    const boom = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    const s = sessionStore();
    s.setItem(SESSION_KEY, JSON.stringify({ scratch: true, openAll: true }));
    expect(clearSession({ ...s, removeItem: boom })).toBe(true);
    expect(readSession(s)).toEqual({ scratch: false, openAll: false });
    s.setItem(SESSION_KEY, JSON.stringify({ scratch: true, openAll: false }));
    expect(clearSession({ ...s, removeItem: boom, setItem: boom })).toBe(false);
    expect(clearSession({ ...s, getItem: boom })).toBe(false);
    expect(clearSession(s)).toBe(true);
    expect(s.m.has(SESSION_KEY)).toBe(false);
  });

  it("tells a valid scratch snapshot from a missing or damaged one, and removal must stick", () => {
    const base = memoryAdapter();
    expect(hasSnapshot(base)).toBe(false);
    for (const bad of ["{nope", "[1]", "null", "7"]) {
      base.data.set(SNAPSHOT_KEY, bad);
      expect(hasSnapshot(base)).toBe(false);
    }
    base.data.set(SNAPSHOT_KEY, "{}"); // an emptied scratch save is still a scratch save
    expect(hasSnapshot(base)).toBe(true);
    removeSnapshot(base);
    expect(base.data.has(SNAPSHOT_KEY)).toBe(false);
    base.data.set(SNAPSHOT_KEY, "{}");
    expect(() => removeSnapshot({ ...base, removeItem: () => {} })).toThrow();
    expect(() => removeSnapshot({ ...base, removeItem: () => { throw new Error("blocked"); } })).toThrow();
    expect(hasSnapshot({ ...base, getItem: () => { throw new Error("blocked"); } })).toBe(false);
  });

  it("seeds Thistledown as a fresh start", () => {
    expect(seedVillage("thistledown", K, ROUTES)).toEqual({});
  });

  it("seeds Hollowmere with all of spring stamped and the closing scene seen", () => {
    const seed = seedVillage("hollowmere", K, ROUTES);
    const best = JSON.parse(seed[K.STARS_KEY]).best;
    expect(Object.keys(best)).toEqual(spring.routes);
    for (const id of spring.routes) expect(best[id]).toEqual({ stars: 3, moves: ROUTES.find((r) => r.id === id)!.par });
    expect(JSON.parse(seed[K.VILLAGE_KEY]).stamped).toEqual(spring.routes);
    expect(JSON.parse(seed[K.ENDING_KEY])).toEqual({ seen: true });
    expect(JSON.parse(seed[K.CURRENT_VILLAGE_KEY])).toEqual({ id: "hollowmere", visited: ["thistledown", "hollowmere"] });
    const p = villageProgress(best);
    expect(p.hoods.map((h) => h.state)).toEqual(["open", "open", "locked", "locked"]);
  });

  it("knows which jumps need every village open (a season before has no routes yet)", () => {
    expect(needsOpenAll("thistledown")).toBe(false);
    expect(needsOpenAll("hollowmere")).toBe(false);
    expect(needsOpenAll("conker")).toBe(NEIGHBOURHOODS[1].routes.length === 0);
    expect(needsOpenAll("snowberry")).toBe(NEIGHBOURHOODS.slice(0, 3).some((h) => !h.routes.length));
  });

  it("rejects an unknown village", () => {
    expect(() => seedVillage("nowhere", K, ROUTES)).toThrow();
  });

  it("snapshots every key of a save", () => {
    expect(snapshot(memoryAdapter(REAL), K)).toEqual(REAL);
  });
});

describe("preview panel", () => {
  let root: HTMLElement;
  let base: ReturnType<typeof memoryAdapter>;
  let session: ReturnType<typeof sessionStore>;
  let pv: Preview;

  beforeAll(() => {
    window.scrollTo = () => {};
  });
  beforeEach(() => {
    root = document.createElement("div");
    document.body.appendChild(root);
    base = memoryAdapter(REAL);
    session = sessionStore();
    pv = bootPreview(root, ROUTES, {}, { base, session });
  });
  afterEach(() => {
    pv.dispose();
    root.remove();
    setAdapter(localStorageAdapter());
  });

  it("starts on the real save with the title, and the panel closed", () => {
    expect(pv.state).toEqual({ scratch: false, openAll: false });
    expect($("titleView").hidden).toBe(false);
    expect($("pvPanel").hidden).toBe(true);
    expect($("pvBadge").hidden).toBe(true);
    $("pvToggle").click();
    expect($("pvPanel").hidden).toBe(false);
    expect($("pvToggle").getAttribute("aria-expanded")).toBe("true");
    expect($("pvStatus").textContent).toContain("real save");
    expect((document.getElementById("pvOpenAll") as HTMLInputElement).disabled).toBe(true);
    expect(document.querySelectorAll("#pvVillages button")).toHaveLength(NEIGHBOURHOODS.length);
    expect(document.querySelectorAll("#pvRoute option")).toHaveLength(ROUTES.length);
  });

  it("jumps to summer: Hollowmere's map on a scratch save, real save untouched", () => {
    document.querySelector<HTMLButtonElement>('#pvVillages [data-hood="hollowmere"]')!.click();
    expect(pv.state).toEqual({ scratch: true, openAll: false });
    expect(readSession(session)).toEqual({ scratch: true, openAll: false });
    expect($("mapView").hidden).toBe(false);
    expect($("mapTitle").textContent).toBe("Hollowmere");
    expect($("mapSeason").textContent).toBe("Summer");
    expect(root.dataset.season).toBe("summer");
    expect($("pvBadge").hidden).toBe(false);
    expect(realKeys(base.data)).toEqual(REAL);
    // Back to Thistledown shows every spring lane stamped
    $("mapBack").click();
    expect($("mapTitle").textContent).toBe("Thistledown");
    expect(document.querySelectorAll("#mapLanes .vchip.done")).toHaveLength(spring.routes.length);
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it.each([
    ["conker", "Conker Corner", "autumn", "Autumn"],
    ["snowberry", "Snowberry End", "winter", "Winter"],
  ])("opens %s's map using the required preview access", (id, name, season, label) => {
    pv.goToVillage(id);
    expect(pv.state.scratch).toBe(true);
    expect(pv.state.openAll).toBe(needsOpenAll(id));
    expect($("mapView").hidden).toBe(false);
    expect($("mapTitle").textContent).toBe(name);
    expect($("mapSeason").textContent).toBe(label);
    expect(root.dataset.season).toBe(season);
    expect(document.querySelectorAll("#mapLanes .vchip")).toHaveLength(NEIGHBOURHOODS.find((h) => h.id === id)!.routes.length);
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("walks forward through every village when every village is open", () => {
    pv.goToVillage("hollowmere");
    pv.setOpenAll(true);
    expect($("mapEnter").hidden).toBe(false);
    expect($("mapEnter").textContent).toBe("Go to Conker Corner");
  });

  it("previews all ten summer lanes and opens each route with summer numbering and neutral houses", () => {
    pv.goToVillage("hollowmere");
    expect([...document.querySelectorAll("#mapLanes .vchip")].map((n) => n.getAttribute("data-lane"))).toEqual(SUMMER.map((r) => r.id));
    expect([...document.querySelectorAll("#villageSvg .vnode")].map((n) => n.getAttribute("transform"))).toEqual(NEIGHBOURHOODS[1].slots.map((s) => `translate(${s.x} ${s.y})`));
    for (const [i, route] of SUMMER.entries()) {
      pv.openRoute(route.id);
      expect(pv.app.G!.L).toBe(route);
      expect($("routeName").textContent).toBe(route.name);
      expect($("routeNum").textContent).toBe(`Summer · Route ${i + 1}` + (route.sunday ? " · Sunday puzzle" : ""));
      expect($("board").innerHTML).toContain("sunflower");
      expect($("board").textContent).not.toMatch(/Clementine|Barnaby|Mole Bros|Bea Thimblewick/);
    }
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("previews all ten autumn lanes and opens each route with autumn numbering and neutral houses", () => {
    pv.goToVillage("conker");
    expect([...document.querySelectorAll("#mapLanes .vchip")].map((n) => n.getAttribute("data-lane"))).toEqual(AUTUMN.map((r) => r.id));
    expect([...document.querySelectorAll("#villageSvg .vnode")].map((n) => n.getAttribute("transform"))).toEqual(NEIGHBOURHOODS[2].slots.map((s) => `translate(${s.x} ${s.y})`));
    for (const [i, route] of AUTUMN.entries()) {
      pv.openRoute(route.id);
      expect(pv.app.G!.L).toBe(route);
      expect($("routeName").textContent).toBe(route.name);
      expect($("routeNum").textContent).toBe(`Autumn · Route ${i + 1}` + (route.sunday ? " · Sunday puzzle" : ""));
      expect($("board").textContent).not.toMatch(/Clementine|Barnaby|Mole Bros|Bea Thimblewick/);
    }
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("opens a route directly on a scratch copy of the real save", () => {
    pv.openRoute("hollow");
    const i = ROUTES.findIndex((r) => r.id === "hollow");
    expect($("gameView").hidden).toBe(false);
    expect($("mapView").hidden).toBe(true);
    expect($("titleView").hidden).toBe(true);
    expect(pv.app.G!.li).toBe(i);
    expect($("routeName").textContent).toBe(ROUTES[i].name);
    expect(pv.state.scratch).toBe(true);
    // the scratch save started as a copy of the real one
    expect(readSnapshot(base)[K.STARS_KEY]).toBe(REAL[K.STARS_KEY]);
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("goes back to the real save and deletes the scratch save", () => {
    pv.goToVillage("snowberry");
    $("pvReal").click();
    expect(pv.state).toEqual({ scratch: false, openAll: false });
    expect(session.m.has(SESSION_KEY)).toBe(false);
    expect($("titleView").hidden).toBe(false);
    expect(pv.app.map.village).toBe("thistledown");
    expect(base.data.has(SNAPSHOT_KEY)).toBe(false);
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("clears the scratch save back to the start of spring", () => {
    pv.goToVillage("hollowmere");
    $("pvClear").click();
    expect(Object.keys(readSnapshot(base)).filter((k) => k !== K.VERSION_KEY)).toEqual([]);
    expect($("mapTitle").textContent).toBe("Thistledown");
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("stays on the scratch save after a reload", () => {
    pv.goToVillage("hollowmere");
    pv.dispose();
    pv = bootPreview(root, ROUTES, {}, { base, session });
    expect(pv.state.scratch).toBe(true);
    $("titleContinue").click();
    expect($("mapTitle").textContent).toBe("Hollowmere");
  });
});

describe("preview panel when storage fails at any step", () => {
  /** Every write or removal on the real storage, in order, tagged with where it went. */
  type Op = { op: "set" | "remove"; store: "base" | "session"; key: string };

  let root: HTMLElement;
  let base: ReturnType<typeof memoryAdapter>;
  let session: ReturnType<typeof build>["s"];
  let log: Op[];
  let f: {
    failSnapshot: boolean;
    failFlagSet: boolean;
    dropFlagSet: boolean;
    failFlagRemove: boolean;
    failFlagGet: boolean;
    failReload: boolean;
    failSnapshotRemove: boolean;
  };
  let reloads: number;
  let heldAtFailure: string | undefined;
  let pv: Preview;

  function build() {
    const inner = memoryAdapter(REAL);
    const b = Object.assign(inner, {
      setItem(k: string, v: string) {
        log.push({ op: "set", store: "base", key: k });
        if (f.failSnapshot && k === SNAPSHOT_KEY) {
          heldAtFailure = inner.data.get(SNAPSHOT_KEY); // what the failed write left behind
          throw new DOMException("full", "QuotaExceededError");
        }
        inner.data.set(k, v);
      },
      removeItem(k: string) {
        log.push({ op: "remove", store: "base", key: k });
        if (f.failSnapshotRemove && k === SNAPSHOT_KEY) throw new DOMException("blocked", "SecurityError");
        inner.data.delete(k);
      },
    });
    const m = new Map<string, string>();
    const s = {
      m,
      getItem(k: string) {
        if (f.failFlagGet) throw new DOMException("blocked", "SecurityError");
        return m.get(k) ?? null;
      },
      setItem(k: string, v: string): void {
        log.push({ op: "set", store: "session", key: k });
        if (f.failFlagSet) throw new DOMException("full", "QuotaExceededError");
        if (!f.dropFlagSet) m.set(k, v); // dropFlagSet: accepted but not kept, so the read-back doesn't match
      },
      removeItem(k: string): void {
        log.push({ op: "remove", store: "session", key: k });
        if (f.failFlagRemove) throw new DOMException("blocked", "SecurityError");
        m.delete(k);
      },
    };
    return { b, s };
  }
  const reload = () => {
    reloads++;
    if (f.failReload) throw new Error("reload blocked");
  };
  const boot = () => (pv = bootPreview(root, ROUTES, {}, { base, session, reload }));
  const flag = () => session.m.get(SESSION_KEY) ?? null;
  /** Writes the preview tools made to the real storage: only ever the one snapshot key. */
  const baseWrites = () => log.filter((o) => o.store === "base").map((o) => `${o.op}:${o.key}`);

  beforeAll(() => {
    window.scrollTo = () => {};
  });
  beforeEach(() => {
    root = document.createElement("div");
    document.body.appendChild(root);
    f = { failSnapshot: false, failFlagSet: false, dropFlagSet: false, failFlagRemove: false, failFlagGet: false, failReload: false, failSnapshotRemove: false };
    log = [];
    reloads = 0;
    const made = build();
    base = made.b;
    session = made.s;
    boot();
    log.length = 0; // only what a change does
  });
  afterEach(() => {
    pv.dispose();
    root.remove();
    setAdapter(localStorageAdapter());
  });

  /** After an abort: flag off, real adapter active, state off, real keys untouched, only the snapshot key ever written. */
  function expectAbortedToReal() {
    expect(flag()).toBeNull();
    expect(getAdapter()).toBe(base);
    expect(pv.state).toEqual({ scratch: false, openAll: false });
    expect(realKeys(base.data)).toEqual(REAL);
    expect(baseWrites().every((w) => w === `set:${SNAPSHOT_KEY}` || w === `remove:${SNAPSHOT_KEY}`)).toBe(true); // only the snapshot key, ever
    expect(base.data.has(SNAPSHOT_KEY)).toBe(false); // the scratch save is gone
    expect($("pvStatus").textContent).toContain("went back to your real save");
  }
  /** A reload now would start on the real save. */
  function expectReloadIsReal() {
    pv.dispose();
    boot();
    expect(pv.state.scratch).toBe(false);
    expect(getAdapter()).toBe(base);
    expect(realKeys(base.data)).toEqual(REAL);
  }

  it("switches in order: snapshot in one write, flag last, then the game is on the scratch save", () => {
    pv.goToVillage("hollowmere");
    expect(log.map((o) => `${o.store}:${o.op}:${o.key}`)).toEqual([`base:set:${SNAPSHOT_KEY}`, `session:set:${SESSION_KEY}`]);
    expect(flag()).not.toBeNull();
    expect(getAdapter()).not.toBe(base);
    expect(reloads).toBe(0);
  });

  it("a snapshot write failing aborts to the real save and reloads (from the real save)", () => {
    f.failSnapshot = true;
    pv.goToVillage("hollowmere");
    expectAbortedToReal();
    expect(reloads).toBe(1);
    expect(log.some((o) => o.store === "session" && o.op === "set")).toBe(false); // the flag was never set
    expectReloadIsReal();
  });

  it("a snapshot write failing from the scratch save also aborts to the real save", () => {
    pv.goToVillage("hollowmere");
    log.length = 0;
    const was = base.data.get(SNAPSHOT_KEY);
    f.failSnapshot = true;
    pv.goToVillage("snowberry");
    expectAbortedToReal();
    expect(reloads).toBe(1);
    expect(heldAtFailure).toBe(was); // the failed write left the old scratch save whole, not partly overwritten (the abort then deletes it)
    expectReloadIsReal();
  });

  it("opening a route fails the same way when the snapshot can't be written", () => {
    f.failSnapshot = true;
    pv.openRoute("hollow");
    expectAbortedToReal();
    expect($("gameView").hidden).toBe(true);
    expect(reloads).toBe(1);
  });

  it("a flag write failing aborts to the real save and reloads", () => {
    f.failFlagSet = true;
    pv.goToVillage("hollowmere");
    expectAbortedToReal();
    expect(reloads).toBe(1);
    expectReloadIsReal();
  });

  it("a flag that doesn't read back aborts to the real save and reloads", () => {
    f.dropFlagSet = true;
    pv.goToVillage("hollowmere");
    expectAbortedToReal();
    expect(reloads).toBe(1);
    expectReloadIsReal();
  });

  it("with no session storage at all, a jump aborts to the real save", () => {
    pv.dispose();
    pv = bootPreview(root, ROUTES, {}, { base, session: null, reload });
    pv.goToVillage("hollowmere");
    expect(getAdapter()).toBe(base);
    expect(pv.state.scratch).toBe(false);
    expect(reloads).toBe(1);
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("a failed clear of the scratch save (the reset step) aborts to the real save", () => {
    pv.goToVillage("hollowmere");
    log.length = 0;
    f.failSnapshot = true;
    pv.clearScratch();
    expectAbortedToReal();
    expect(reloads).toBe(1);
    expectReloadIsReal();
  });

  it("clearing from the real save empties the scratch save in one write and keeps the real save running", () => {
    pv.goToVillage("hollowmere");
    pv.backToReal();
    log.length = 0;
    const app = pv.app;
    pv.clearScratch();
    expect(baseWrites()).toEqual([`set:${SNAPSHOT_KEY}`]);
    expect(readSnapshot(base)).toEqual({});
    expect(pv.app).toBe(app);
    expect(getAdapter()).toBe(base);
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("Back to my real save failing to remove the flag aborts to the real save and reloads", () => {
    pv.goToVillage("hollowmere");
    log.length = 0;
    f.failFlagRemove = true;
    pv.backToReal();
    // the removal failed, so the flag is cleared by overwriting it with "off" (which reads as the real save)
    expect(readSession(session)).toEqual({ scratch: false, openAll: false });
    expect(getAdapter()).toBe(base);
    expect(pv.state).toEqual({ scratch: false, openAll: false });
    expect(reloads).toBe(1);
    expect(realKeys(base.data)).toEqual(REAL);
    expect(baseWrites()).toEqual([`remove:${SNAPSHOT_KEY}`]);
    expect(base.data.has(SNAPSHOT_KEY)).toBe(false);
    expectReloadIsReal();
  });

  it("a jump from the scratch save whose flag write throws aborts, even though the old flag already matched", () => {
    pv.goToVillage("hollowmere");
    expect(flag()).toBe(JSON.stringify({ scratch: true, openAll: false }));
    f.failFlagSet = true;
    pv.goToVillage("hollowmere"); // same flag value as now: only the thrown write shows it failed
    expectAbortedToReal();
    expect(reloads).toBe(1);
    expectReloadIsReal();
  });

  it("a read-back that throws during a jump aborts to the real save", () => {
    pv.goToVillage("hollowmere");
    f.failFlagGet = true;
    pv.goToVillage("conker");
    expect(getAdapter()).toBe(base);
    expect(pv.state).toEqual({ scratch: false, openAll: false });
    expect(reloads).toBe(1);
    expect(base.data.has(SNAPSHOT_KEY)).toBe(false);
    expectReloadIsReal();
  });

  it("a read-back that throws during Back to my real save isn't taken as success", () => {
    pv.goToVillage("hollowmere");
    f.failFlagGet = true;
    pv.backToReal();
    expect($("pvStatus").textContent).toContain("went back to your real save");
    expect(getAdapter()).toBe(base);
    expect(reloads).toBe(1);
    expect(base.data.has(SNAPSHOT_KEY)).toBe(false);
    expectReloadIsReal();
  });

  it("when the flag can't be cleared at all, the snapshot is deleted and every boot lands on the real save", () => {
    pv.goToVillage("hollowmere");
    log.length = 0;
    f.failFlagRemove = true;
    f.failFlagSet = true;
    pv.backToReal();
    expect(getAdapter()).toBe(base);
    expect(reloads).toBe(1);
    expect(realKeys(base.data)).toEqual(REAL);
    expect(baseWrites()).toEqual([`remove:${SNAPSHOT_KEY}`]);
    // the scratch flag is still stored, but there is no scratch save behind it
    expect(readSession(session).scratch).toBe(true);
    expect(base.data.has(SNAPSHOT_KEY)).toBe(false);
    expectReloadIsReal();
    // and again on every reload while storage stays broken
    expectReloadIsReal();
    // once storage works, the boot also switches the stale flag off
    f.failFlagRemove = false;
    f.failFlagSet = false;
    expectReloadIsReal();
    expect(flag()).toBeNull();
  });

  it("when the snapshot can't be deleted but the flag is cleared, it reloads and boots on the real save", () => {
    pv.goToVillage("hollowmere");
    f.failSnapshotRemove = true;
    pv.backToReal();
    expect(reloads).toBe(1);
    expect(flag()).toBeNull();
    expect(getAdapter()).toBe(base);
    expect(base.data.has(SNAPSHOT_KEY)).toBe(true); // still there, but nothing points at it
    expectReloadIsReal();
    expect(base.data.has(SNAPSHOT_KEY)).toBe(true);
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("when neither the flag nor the snapshot can be cleared, it doesn't reload and says to close the tab", () => {
    pv.goToVillage("hollowmere");
    f.failFlagRemove = true;
    f.failFlagSet = true;
    f.failSnapshotRemove = true;
    expect(() => pv.backToReal()).not.toThrow();
    expect(reloads).toBe(0);
    expect(getAdapter()).toBe(base);
    expect(pv.state).toEqual({ scratch: false, openAll: false });
    expect($("titleView").hidden).toBe(false); // remounted on the real save
    expect($("pvStatus").textContent).toContain("Couldn't leave the preview save, close this tab");
    expect(realKeys(base.data)).toEqual(REAL);
    // the notice is also shown when a failed jump ends the same way
    pv.dispose();
    boot();
    pv.goToVillage("conker");
    f.failSnapshot = true;
    pv.goToVillage("snowberry");
    expect(reloads).toBe(0);
    expect($("pvStatus").textContent).toContain("close this tab");
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("a scratch flag with no valid snapshot boots into the real save", () => {
    for (const bad of [null, "{nope", "[1]"]) {
      session.m.set(SESSION_KEY, JSON.stringify({ scratch: true, openAll: true }));
      if (bad === null) base.data.delete(SNAPSHOT_KEY);
      else base.data.set(SNAPSHOT_KEY, bad);
      pv.dispose();
      boot();
      expect(pv.state).toEqual({ scratch: false, openAll: false });
      expect(getAdapter()).toBe(base);
      expect($("titleView").hidden).toBe(false);
      expect(flag()).toBeNull(); // the stale flag is cleared too
      expect(realKeys(base.data)).toEqual(REAL);
    }
  });

  it("a scratch flag with a valid snapshot (even an emptied one) still boots into the scratch save", () => {
    session.m.set(SESSION_KEY, JSON.stringify({ scratch: true, openAll: false }));
    base.data.set(SNAPSHOT_KEY, "{}");
    pv.dispose();
    boot();
    expect(pv.state.scratch).toBe(true);
    expect(getAdapter()).not.toBe(base);
  });

  it("a failed snapshot removal while leaving the scratch save by Back aborts and reloads onto the real save", () => {
    pv.goToVillage("hollowmere");
    f.failSnapshotRemove = true;
    pv.backToReal();
    expect(reloads).toBe(1);
    expect(flag()).toBeNull();
    expect(getAdapter()).toBe(base);
    expect($("pvStatus").textContent).toContain("went back to your real save");
    expectReloadIsReal();
  });

  it("a failing reload doesn't throw: the game is remounted on the real save with the flag cleared", () => {
    f.failSnapshot = true;
    f.failReload = true;
    expect(() => pv.goToVillage("hollowmere")).not.toThrow();
    expect(reloads).toBe(1);
    expect(flag()).toBeNull();
    expect(getAdapter()).toBe(base);
    expect(pv.state).toEqual({ scratch: false, openAll: false });
    expect($("titleView").hidden).toBe(false);
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("a failing reload after a failed back-to-real also ends on the real save", () => {
    pv.goToVillage("hollowmere");
    f.failFlagRemove = true;
    f.failReload = true;
    expect(() => pv.backToReal()).not.toThrow();
    expect(getAdapter()).toBe(base);
    expect(readSession(session).scratch).toBe(false);
    expect(realKeys(base.data)).toEqual(REAL);
  });

  it("can't leave a partial scratch save: a jump is one write, so a failure keeps the old scratch save byte for byte", () => {
    pv.goToVillage("hollowmere");
    const old = base.data.get(SNAPSHOT_KEY);
    log.length = 0;
    // a successful jump is exactly one write to the real storage and no removals (the old clear-then-write-keys-one-by-one is gone)
    pv.goToVillage("conker");
    expect(baseWrites()).toEqual([`set:${SNAPSHOT_KEY}`]);
    expect(base.data.get(SNAPSHOT_KEY)).not.toBe(old);
    // and a failing one leaves what was there
    const mid = base.data.get(SNAPSHOT_KEY);
    f.failSnapshot = true;
    pv.goToVillage("snowberry");
    expect(heldAtFailure).toBe(mid); // the failed write left the old scratch save byte for byte (the abort then deletes it)
    expect(() => JSON.parse(heldAtFailure!)).not.toThrow();
    expect([...base.data.keys()].filter((k) => k.startsWith(SCRATCH_PREFIX))).toEqual([]);
  });
});

describe("production build", () => {
  let out: string;
  beforeAll(() => {
    out = fs.mkdtempSync(path.join(os.tmpdir(), "bramblepost-prod-"));
    execFileSync(process.execPath, [path.resolve("node_modules/vite/bin/vite.js"), "build", "--outDir", out, "--logLevel", "silent"], {
      env: { ...process.env, NODE_ENV: "production", VITE_STORY_PACK: "standard", VITEST: "" },
      stdio: "ignore",
    });
  });
  afterAll(() => fs.rmSync(out, { recursive: true, force: true }));

  it("has no trace of the preview tools", () => {
    const files = fs.readdirSync(path.join(out, "assets")).map((f) => fs.readFileSync(path.join(out, "assets", f), "utf8"));
    expect(files.length).toBeGreaterThan(0);
    // the preview-only twist routes (src/preview/twists.ts) are in no production file either: each route's id and its own teach line
    const twistMarkers = TWIST_PREVIEW.flatMap((r) => [r.id, r.name, r.teach]);
    expect(twistMarkers.length).toBeGreaterThan(0);
    for (const marker of ["pvToggle", "Preview tools", SCRATCH_PREFIX, SESSION_KEY, ...twistMarkers]) expect(files.some((t) => t.includes(marker))).toBe(false);
  });
});

describe("private hosted playtest build", () => {
  let out: string;
  beforeAll(() => {
    out = fs.mkdtempSync(path.join(os.tmpdir(), "bramblepost-playtest-"));
    execFileSync(process.execPath, [path.resolve("node_modules/vite/bin/vite.js"), "build", "--mode", "private-playtest", "--outDir", out, "--logLevel", "silent"], {
      env: { ...process.env, NODE_ENV: "production", VITE_STORY_PACK: "stand-in", VITEST: "" },
      stdio: "ignore",
    });
  });
  afterAll(() => fs.rmSync(out, { recursive: true, force: true }));

  it("includes the isolated test tools, forces standard, and excludes local demo routes", () => {
    const assets = fs.readdirSync(path.join(out, "assets")).map((f) => fs.readFileSync(path.join(out, "assets", f), "utf8")).join("\n");
    for (const marker of ["pvToggle", "Playtest mode", SCRATCH_PREFIX, SESSION_KEY]) expect(assets).toContain(marker);
    expect(assets).toMatch(/mode:\x60standard\x60|mode:"standard"/);
    for (const marker of TWIST_PREVIEW.flatMap((r) => [r.id, r.teach])) expect(assets).not.toContain(marker);
  });
});
