// @vitest-environment jsdom
import { beforeAll, expect, it } from "vitest";
import { ROUTES } from "../src/levels";
import { SUMMER } from "../src/levels/summer";
import { mountApp, type App } from "../src/ui/mount";

let app: App;
beforeAll(() => {
  window.scrollTo = () => {};
  const root = document.createElement("div");
  document.body.append(root);
  app = mountApp(root, ROUTES);
});

it("gives all ten Summer boards distinct fixed scenery without adding water or sunflower mechanics", () => {
  const visited = new Set<string>();
  for (const [index, route] of ROUTES.entries()) {
    app.openLevel(index);
    const svg = document.querySelector("#board")!;
    const art = svg.querySelector("[data-summer-landscape]");
    const expected = SUMMER.some(({ id }) => id === route.id);
    expect(Boolean(art)).toBe(expected);
    if (!art) {
      expect(svg.querySelector("[data-summer-ground], [data-summer-tree], [data-summer-water]")).toBeNull();
      continue;
    }
    const mark = art.getAttribute("data-summer-landscape")!;
    visited.add(mark);
    expect(svg.querySelectorAll("[data-summer-motif]").length).toBeGreaterThan(0);
    const cells = svg.querySelectorAll("[data-cell]");
    const { P } = app.G!;
    expect(cells.length).toBe(P.w * P.h);
    cells.forEach((cell, i) => {
      const kind = P.kind[i];
      expect(Boolean(cell.querySelector("[data-summer-water]"))).toBe(kind === "water" || kind === "bridge");
      expect(Boolean(cell.querySelector("[data-summer-ground]"))).toBe(kind !== "water" && kind !== "bridge");
    });
    expect(svg.querySelectorAll('use[href="#sunflower"]')).toHaveLength([3, 7].includes(Number(route.id.slice(7))) ? 2 : 1);
    for (const layer of svg.querySelectorAll("[data-summer-landscape], [data-summer-ground], [data-summer-tree], [data-summer-water], [data-summer-bed]")) {
      expect(layer.getAttribute("pointer-events")).toBe("none");
      expect(layer.getAttribute("aria-hidden")).toBe("true");
    }
    expect(svg.querySelectorAll('[id="summerStraw"]')).toHaveLength(1);
    expect(svg.querySelectorAll('[id="summerMere"]')).toHaveLength(1);
    expect(svg.querySelectorAll('[id="summerOak"]')).toHaveLength(1);
  }
  expect(visited.size).toBe(10);
});
