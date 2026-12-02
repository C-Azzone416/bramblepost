// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { ROUTES } from "../src/levels";
import { mountApp } from "../src/ui/mount";
import { THISTLEDOWN_SLOTS } from "../src/village/data";

beforeEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
  window.scrollTo = () => {};
});

function mount() {
  const root = document.createElement("div");
  document.body.append(root);
  const app = mountApp(root, ROUTES, { skipTitle: true, openAll: true });
  return { app, root, svg: root.querySelector<SVGSVGElement>("#villageSvg")! };
}

it("has its own composition, drawn behind the unchanged postal road and lane markers", () => {
  const { app, root, svg } = mount();
  expect(root.querySelectorAll("#mapWheel [data-wheel-motif='spring-sprout']")).toHaveLength(1);
  expect(root.querySelectorAll("#mapWheel > path")).toHaveLength(4);
  const atlas = svg.querySelector("[data-atlas='thaw']")!;
  const waters = svg.querySelector("[data-water='spring-thaw']")!;
  expect([...atlas.querySelectorAll("[data-tract]")].map(e => e.getAttribute("data-tract"))).toEqual([
    "rainwashed-ridge", "hedge-and-orchard", "willow-flood-meadow",
    "primrose-allotments", "wet-loam-hollow", "rough-paper",
  ]);
  for (const art of [atlas, waters]) {
    expect(art.getAttribute("aria-hidden")).toBe("true");
    expect(art.getAttribute("pointer-events")).toBe("none");
    expect(art.compareDocumentPosition(svg.querySelector(".vlaneLines")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
  const footbridges = svg.querySelector("[data-structures='spring-rill-footbridges']")!;
  expect(footbridges.children).toHaveLength(2);
  expect(footbridges.getAttribute("pointer-events")).toBe("none");
  expect(footbridges.compareDocumentPosition(svg.querySelector(".vnodes")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect([...svg.querySelectorAll(".vnode")].map(e => e.getAttribute("transform"))).toEqual(
    THISTLEDOWN_SLOTS.map(({x, y}) => `translate(${x} ${y})`),
  );
  expect(root.querySelector('[data-lane="primrose"] .vhit')).not.toBeNull();
  const orchard = atlas.querySelector("[data-tract='hedge-and-orchard']")!;
  const trees = orchard.querySelectorAll("[data-orchard-tree]");
  expect(trees).toHaveLength(8);
  for (const tree of trees) {
    expect(tree.querySelectorAll("[data-orchard-blossom] > path")).toHaveLength(2);
    expect(tree.querySelectorAll("[data-orchard-blossom] > circle")).toHaveLength(2);
  }
  const borderTrees = svg.querySelectorAll("[data-spring-border-tree]");
  expect(borderTrees.length).toBeGreaterThan(0);
  const flowering = [...borderTrees].filter(tree => tree.querySelector("[data-orchard-blossom]"));
  expect(flowering.length).toBeGreaterThan(0);
  expect(flowering.length).toBeLessThan(borderTrees.length);
  expect(svg.querySelector("[data-spring-border-tree] .vtree-accent")).toBeNull();
  const encoded = atlas.outerHTML;
  app.map.select("primrose");
  expect(svg.querySelector("[data-atlas='thaw']")!.outerHTML).toBe(encoded);
  app.dispose();
});

it("keeps the new thaw art out of the other villages", async () => {
  const { app, root, svg } = mount();
  root.querySelector<HTMLButtonElement>("#mapEnter")!.click();
  for (let i = 0; i < 40 && app.map.village !== "hollowmere"; i++) await new Promise(r => setTimeout(r, 10));
  expect(app.map.village).toBe("hollowmere");
  expect(svg.querySelector("[data-atlas=thaw], [data-water=spring-thaw]")).toBeNull();
  expect(root.querySelector("#mapWheel [data-wheel-motif=spring-sprout]")).toBeNull();
  expect(svg.querySelector(".vmeadow-details")).not.toBeNull();
  app.dispose();
});
