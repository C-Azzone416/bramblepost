// @vitest-environment jsdom
import { beforeAll, expect, it } from "vitest";
import { ROUTES } from "../src/levels";
import { SPRING } from "../src/levels/spring";
import { mountApp, type App } from "../src/ui/mount";

let app: App;
beforeAll(() => {
  window.scrollTo = () => {};
  const root = document.createElement("div");
  document.body.append(root);
  app = mountApp(root, ROUTES);
});

it("paints one distinct Spring landscape per board and leaves other seasons alone", () => {
  const seen = new Set<string>();
  for (const [i, route] of ROUTES.entries()) {
    app.openLevel(i);
    const board = document.querySelector("#board")!;
    const art = board.querySelector("[data-spring-landscape]");
    const expected = SPRING.some(({ id }) => route.id === id);
    expect(art !== null).toBe(expected);
    const blossoms = board.querySelectorAll("[data-orchard-blossom]");
    expect(blossoms.length > 0).toBe(["primrose", "sealed"].includes(route.id));
    for (const bloom of blossoms) {
      expect(bloom.querySelector(":scope > path")).not.toBeNull();
      expect(bloom.querySelector(":scope > circle")).not.toBeNull();
    }
    const cells = board.querySelectorAll("[data-cell]");
    const vergeFlowers = board.querySelectorAll("[data-verge-primrose]");
    expect(vergeFlowers.length > 0).toBe(route.id === "primrose");
    expect(vergeFlowers.length).toBeLessThan(cells.length);
    expect(cells).toHaveLength(app.G!.P.w * app.G!.P.h);
    if (!art) continue;
    expect(art.getAttribute("pointer-events")).toBe("none");
    expect(art.getAttribute("aria-hidden")).toBe("true");
    seen.add(art.getAttribute("data-spring-landscape")!);
    expect(board.querySelectorAll('[fill="url(#springWater)"]')).toHaveLength(
      app.G!.P.kind.filter((kind) => kind === "water" || kind === "bridge").length,
    );
  }
  expect(seen.size).toBe(SPRING.length);
});
