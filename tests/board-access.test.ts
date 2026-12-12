// @vitest-environment jsdom
/** Synthetic boards isolate keyboard and screen reader state from campaign layouts. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ROUTES, type Route } from "../src/levels";
import { parse, teapot } from "../src/engine";
import { selectionText } from "../src/ui/selection";
import { mountApp, type App } from "../src/ui/mount";

const fixture: Route = {
  ...ROUTES[0],
  id: ROUTES[1].id,
  grid: ["P EW NS T", "T NE T T", "A T * T", "T T T T"],
  parcels: [{ to: "A", kind: "letter" }],
  def: [0],
  par: 4,
};
const finishable: Route = {
  ...fixture,
  id: ROUTES[0].id,
  grid: ["P NS A", "T T T", "T T T"],
};
let app: App;
const get = (id: string) => document.getElementById(id)!;
const text = () => get("tileStatus").textContent;
const key = (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key, ...init });
  document.activeElement!.dispatchEvent(event);
  return event.defaultPrevented;
};

beforeAll(() => {
  window.scrollTo = () => {};
  localStorage.clear();
  localStorage.setItem("bramblepost-prefs-v1", JSON.stringify({ reduceMotion: true }));
  const root = document.createElement("div");
  document.body.appendChild(root);
  app = mountApp(root, [finishable, fixture, ...ROUTES.slice(2)]);
});
beforeEach(() => {
  app.openLevel(1);
  get("board").focus();
});
afterAll(() => app.dispose());

describe("board accessibility", () => {
  it("announces the actual connections once per selection, then reflects rotation, slide, undo and restart", () => {
    expect(get("board").closest('[role="main"]')).toBeTruthy();
    expect(get("board").getAttribute("aria-describedby")).toBe("tileStatus");
    expect(get("tileStatus").getAttribute("role")).toBe("status");
    expect(get("cups").getAttribute("role")).toBe("img");
    const observer = new MutationObserver(() => {});
    for (const id of ["tileStatus", "bannerText", "cups", "moveCount"]) {
      observer.observe(get(id), { childList: true, attributes: true });
    }
    key("ArrowRight");
    expect(observer.takeRecords().map((r) => (r.target as Element).id)).toEqual(["tileStatus"]);
    observer.disconnect();
    expect(app.G!.moves).toBe(0);
    const original = text();
    expect(original).toContain("Row 1, column 2. Lane. Ends east, west. Connected west. Pip can reach this tile. Turn left or right. Slide row. Slide column.");
    key("r");
    expect(text()).toContain("Ends north, south. Connected south.");
    expect(get("cups").getAttribute("aria-label")).toBe("7 of 8 cups left");
    key("z");
    expect(text()).toBe(original);
    key("ArrowDown", { shiftKey: true });
    expect(text()).toContain("Ends north, east. No connections.");
    get("restartBtn").click();
    expect(text()).toBe(original);
    key("ArrowLeft");
    expect(text()).toContain("Post office. Pip is here.");
    expect(text()).not.toContain("Turn");
  });

  it("only announces a crossing when both banks connect, including on anchored bridges", () => {
    const across = (bank: string, sel: number) => {
      const P = parse({ ...fixture, grid: [`P =EW # ${bank} T`, "A T T T T"] });
      return selectionText({ ...app.G!, P, sel, v: P.init });
    };
    expect(across("EW", 1)).toContain("Anchored bridge. Ends east, west. Connected east, west.");
    expect(across("NS", 1)).toContain("Connected west.");
    expect(across("EW", 2)).toContain("Reachable crossing east to west");
    expect(across("NS", 2)).toContain("No reachable crossing");
    expect(across("EW", 0)).not.toContain("Connected south");
  });

  it("leaves browser shortcuts alone and charges exactly one for valid turns and slides", () => {
    key("ArrowRight");
    for (const k of ["r", "q", "Enter", " ", "ArrowRight", "ArrowDown"]) {
      expect(key(k, { shiftKey: k.startsWith("Arrow") })).toBe(true);
      expect(app.G!.moves).toBe(1);
      for (const modifiers of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
        for (const modified of ["r", "R", "q", "z", "Enter", " ", "ArrowRight", "ArrowDown"]) {
          expect(key(modified, { ...modifiers, shiftKey: modified === "ArrowDown" })).toBe(false);
        }
      }
      expect(app.G!.moves).toBe(1);
      expect(app.G!.sel).toBe(1);
      expect(key("z")).toBe(true);
      expect(app.G!.moves).toBe(0);
    }
  });

  it("keeps the focused turn button enabled across ordinary moves", () => {
    key("ArrowRight");
    const button = get("cwBtn");
    button.focus();
    const observer = new MutationObserver(() => {});
    observer.observe(button, { attributes: true, attributeFilter: ["disabled"] });
    for (let moves = 1; moves <= 2; moves++) {
      button.click();
      expect(app.G!.moves).toBe(moves);
      expect(observer.takeRecords().length).toBe(0);
      expect(document.activeElement === button).toBe(true);
    }
    observer.disconnect();
  });

  function verifyCard() {
    const actions = Array.from(get("done").querySelectorAll("button"));
    expect(document.activeElement === actions[0]).toBe(true);
    expect(get("board").getAttribute("aria-hidden")).toBe("true");
    expect(get("board").hasAttribute("inert")).toBe(true);
    expect(get("board").tabIndex).toBe(-1);
    for (const action of [...actions].reverse()) {
      expect(key("Tab", { shiftKey: true })).toBe(true);
      expect(document.activeElement === action).toBe(true);
    }
    for (const action of [...actions.slice(1), actions[0]]) {
      expect(key("Tab")).toBe(true);
      expect(document.activeElement === action).toBe(true);
    }
  }

  function verifyBoard() {
    expect(get("done").hidden).toBe(true);
    expect(get("board").hasAttribute("aria-hidden")).toBe(false);
    expect(get("board").hasAttribute("inert")).toBe(false);
    expect(get("board").tabIndex).toBe(0);
    expect(document.activeElement === get("board")).toBe(true);
  }

  it("cycles the out-of-tea actions and restores board focus on undo", () => {
    key("ArrowRight");
    for (let i = 0; i < teapot(fixture.par); i++) key("r");
    verifyCard();
    get("done").querySelector<HTMLButtonElement>('[data-act="undo"]')!.click();
    verifyBoard();
  });

  it.each(["replay", "next"])("cycles the completion actions and restores board focus on %s", async (action) => {
    app.openLevel(0);
    get("board").focus();
    key("ArrowRight");
    key("r");
    await vi.waitFor(() => expect(get("done").hidden).toBe(false));
    verifyCard();
    get("done").querySelector<HTMLButtonElement>(`[data-act="${action}"]`)!.click();
    await vi.waitFor(verifyBoard);
    expect(app.G!.li).toBe(action === "next" ? 1 : 0);
  });
});
