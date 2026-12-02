// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markEndingSeen } from "../src/door/endingSave";
import { ROUTES, SPRING, SUMMER } from "../src/levels";
import { SAVE_KEY } from "../src/ui/save";
import { mountApp, type App } from "../src/ui/mount";
import { saveReduceMotion } from "../src/ui/motion";
import { saveCurrent } from "../src/village/current";

let root: HTMLElement;
let app: App | undefined;
const $ = (id: string) => document.getElementById(id)!;
const titleList = () => Array.from(document.querySelectorAll("#routeList .rcard h3"), (x) => x.textContent);
const cardButtons = () => Array.from(document.querySelectorAll<HTMLButtonElement>("#routeList .rcard"));
const next = () => document.querySelector<HTMLButtonElement>('#done [data-act="next"]');
const toVillage = () => document.querySelector<HTMLButtonElement>('#done [data-act="routes"]');
const lane = (id: string) => document.querySelector<HTMLButtonElement>(`#mapLanes [data-lane="${id}"]`)!;
const seed = (ids: readonly string[]) => localStorage.setItem(SAVE_KEY, JSON.stringify({
  best: Object.fromEntries(ids.map((id) => [id, { stars: 1, moves: 9 }])),
}));
const mount = (onEnterVillage?: () => void) => {
  saveReduceMotion(true);
  app = mountApp(root, ROUTES, { skipTitle: true, onEnterVillage });
  return app;
};
async function finish() {
  const active = app!.G!;
  active.order = [...active.L.solution.order];
  for (const m of active.L.solution.moves) {
    app!.tryMove(m);
    await vi.waitFor(() => expect(active.busy).toBe(false));
  }
  expect(active.phase).toBe("done");
  expect($("done").hidden).toBe(false);
}

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = () => {};
  root = document.createElement("div");
  document.body.appendChild(root);
});
afterEach(() => {
  app?.dispose();
  app = undefined;
  root.remove();
  localStorage.clear();
});

describe("route focus lifecycle", () => {
  it("cleans up a pending board focus when leaving or disposing its route", () => {
    const game = mount();
    const add = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(document, "removeEventListener");
    const focus = vi.spyOn($("board"), "focus");
    vi.useFakeTimers();
    try {
      game.openLevel(0);
      const first = add.mock.calls.find(([type]) => type === "focusin")?.[1];
      expect(first).toBeTypeOf("function");
      $("toRoutes").click();
      expect(remove).toHaveBeenCalledWith("focusin", first);
      vi.advanceTimersByTime(31);
      expect(focus).not.toHaveBeenCalled();

      add.mockClear();
      game.openLevel(0);
      const second = add.mock.calls.find(([type]) => type === "focusin")?.[1];
      expect(second).toBeTypeOf("function");
      game.dispose();
      app = undefined;
      expect(remove).toHaveBeenCalledWith("focusin", second);
      vi.advanceTimersByTime(31);
      expect(focus).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      add.mockRestore();
      remove.mockRestore();
      focus.mockRestore();
    }
  });
});

describe("a cancelled focus task", () => {
  it("does not refocus or disrupt a newer route if its callback is invoked", () => {
    const game = mount();
    const focus = vi.spyOn($("board"), "focus");
    vi.useFakeTimers();
    const timers = vi.spyOn(globalThis, "setTimeout");
    try {
      game.openLevel(0);
      const stale = timers.mock.calls.find(([, ms]) => ms === 30)?.[0];
      expect(stale).toBeTypeOf("function");
      game.openLevel(1);
      if (typeof stale === "function") stale();
      expect(focus).not.toHaveBeenCalled();
      // The newer route's timer still runs normally if nothing moves focus.
      vi.advanceTimersByTime(31);
      expect(focus).toHaveBeenCalledTimes(1);
    } finally {
      timers.mockRestore();
      vi.useRealTimers();
      focus.mockRestore();
    }
  });
});

describe("campaign route entry", () => {
  it("offers only the first playable route from Help with no progress", async () => {
    mount();
    $("mapHowTo").click();
    expect(document.activeElement).toBe($("routesTitle"));
    expect(titleList()).toEqual([SPRING[0].name]);
    expect($("routesView").textContent).toContain("Controls and scoring");
    expect($("routesView").textContent).not.toContain("5 routes");
    $("toMap").click();
    expect(document.activeElement).toBe($("mapHowTo"));
    $("mapHowTo").click();
    cardButtons()[0].click();
    expect(app!.G?.L.id).toBe(SPRING[0].id);
    await finish();
    next()!.click();
    expect(app!.G?.L.id).toBe(SPRING[1].id);
  });

  it("keeps an out-of-order stamp replayable without opening the lane after the gap", async () => {
    const stamped = SPRING[2];
    seed([stamped.id]);
    mount();
    expect(lane(stamped.id).classList.contains("done")).toBe(true);
    expect(lane(SPRING[3].id).classList.contains("locked")).toBe(true);
    $("mapHowTo").click();
    expect(titleList()).toEqual([SPRING[0].name, stamped.name]);
    cardButtons()[1].click();
    expect(app!.G?.L.id).toBe(stamped.id);
    await finish();
    expect(next()).toBeNull();
    toVillage()!.click();
    expect(app!.map.selected).toBe(SPRING[0].id);
    expect(lane(stamped.id).classList.contains("done")).toBe(true);
    expect(lane(SPRING[3].id).classList.contains("locked")).toBe(true);
  });

  it("cannot jump to an unrelated village on returning even if its immediate predecessor was stamped", () => {
    seed(SUMMER.map((r) => r.id));
    saveCurrent("conker");
    mount();
    expect(app!.map.village).toBe("thistledown");
    expect(app!.map.progress.hoods.slice(1).map((h) => h.state)).toEqual(["locked", "locked", "locked"]);
    expect(app!.map.progress.hoods[1].stamps).toBe(SUMMER.length);
    expect($("titleDay").textContent).toBe("Spring · Day 1");
    $("mapAlbum").click();
    expect($("alb-hollowmere-stamps").textContent).toContain(`${SUMMER.length} of ${SUMMER.length}`);
    expect($("alb-conker-stamps")).toBeNull();
    $("albumBack").click();
    $("mapHowTo").click();
    expect(titleList()).toEqual([SPRING[0].name]);
  });

  it("uses the village map for the next season once the prior season is stamped and its completion is seen", async () => {
    seed(SPRING.map((r) => r.id));
    const onEnter = vi.fn();
    mount(onEnter);
    expect($("mapEnter").hidden).toBe(true);
    $("mapHowTo").click();
    expect(titleList()).toEqual(SPRING.map((r) => r.name));
    // The completion can become available while the final route's finish flow is on screen.
    cardButtons().at(-1)!.click();
    await finish();
    expect(next()).toBeNull();
    markEndingSeen();
    toVillage()!.click();
    $("mapEnter").click();
    await vi.waitFor(() => expect(app!.map.village).toBe("hollowmere"));
    expect(onEnter).toHaveBeenCalledTimes(1);
    $("mapHowTo").click();
    expect(titleList()).toEqual([SUMMER[0].name]);
  });
});
