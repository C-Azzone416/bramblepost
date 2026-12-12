// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { ROUTES } from "../src/levels";
import { mountApp, type App } from "../src/ui/mount";

it("only the current board accepts a key after repeated remounts", () => {
  vi.useFakeTimers();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const root = document.body.appendChild(document.createElement("div"));
  const apps: App[] = [];
  const selections: { sel: number }[] = [];
  const sendKey = () => root.querySelector("#board")!.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
  );
  try {
    for (let i = 0; i < 11; i++) {
      const app = mountApp(root, ROUTES);
      apps.push(app);
      app.openLevel(0);
      selections.push(app.G!);
    }
    const current = apps.at(-1)!;
    apps[0].dispose(); // a late cleanup must not dispose the replacement
    expect(sendKey()).toBe(false);
    expect(current.G!.sel).toBeGreaterThanOrEqual(0);
    expect(selections.slice(0, -1).every((s) => s.sel === -1)).toBe(true);
    expect(apps.slice(0, -1).every((a) => a.G === null)).toBe(true);
    const focus = vi.spyOn(root.querySelector<SVGSVGElement>("#board")!, "focus");
    current.dispose();
    expect(sendKey()).toBe(true);
    vi.runOnlyPendingTimers();
    expect(focus).not.toHaveBeenCalled();
  } finally {
    apps.at(-1)?.dispose();
    root.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});
