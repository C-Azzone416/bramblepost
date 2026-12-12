// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ROUTES, SPRING } from "../src/levels";
import { mountApp } from "../src/ui/mount";
import { SAVE_KEY } from "../src/ui/save";
import { ENDING_KEY } from "../src/save";
import { HOLLOWMERE_SLOTS, NEIGHBOURHOODS, sceneryOf } from "../src/village/data";

let app: ReturnType<typeof mountApp> | undefined;
beforeEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
  window.scrollTo = () => {};
});
afterEach(() => app?.dispose());

function mount(openAll = false) {
  const root = document.createElement("div");
  document.body.append(root);
  app = mountApp(root, ROUTES, { skipTitle: true, openAll });
  return { app, root, svg: root.querySelector<SVGSVGElement>("#villageSvg")! };
}

it("does not draw the mere or the new season mark in normal Spring before Hollowmere opens", () => {
  const { root, svg } = mount();
  expect(root.querySelectorAll("#mapSeasons .vseason.summer.locked")).toHaveLength(1);
  expect(root.querySelector(".summer-illustrated")).toBeNull();
  expect(svg.querySelector("[data-atlas=hollowmere-heat], [data-water=hollowmere]")).toBeNull();
  expect(root.querySelector("#mapWheel [data-wheel-motif=summer-reed-sun]")).toBeNull();
});

it("keeps the art behind the original roads, lanes and stops, with grounded no-hit decoration", async () => {
  localStorage.setItem(SAVE_KEY, JSON.stringify({ best: Object.fromEntries(SPRING.map(route => [route.id, { stars: 2, moves: route.par + 1 }])) }));
  localStorage.setItem(ENDING_KEY, JSON.stringify({ seen: true }));
  const { app, root, svg } = mount(true);
  if (app.map.village !== "hollowmere") root.querySelector<HTMLButtonElement>("#mapEnter")!.click();
  await vi.waitFor(() => expect(app.map.village).toBe("hollowmere"));
  expect(root.querySelectorAll("#mapWheel > path")).toHaveLength(4);
  expect(root.querySelectorAll("#mapWheel [data-wheel-motif=summer-reed-sun]")).toHaveLength(1);
  expect(root.querySelectorAll("#mapSeasons .vseason.summer.summer-illustrated")).toHaveLength(1);

  const atlas = svg.querySelector("[data-atlas=hollowmere-heat]")!;
  expect([...atlas.querySelectorAll("[data-tract]")].map(e => e.getAttribute("data-tract"))).toEqual([
    "north-straw-ridge", "west-orchard", "east-cut-fields", "south-jetty-verge", "straw-paper-grain",
  ]);
  expect(atlas.querySelectorAll("[data-stubble-field]")).toHaveLength(5);
  expect(atlas.querySelectorAll("[data-summer-canopy]")).toHaveLength(6);
  expect(atlas.querySelectorAll("[data-shutter-cottage]")).toHaveLength(4);

  const mere = svg.querySelector("[data-water=hollowmere]")!;
  const sc = sceneryOf(NEIGHBOURHOODS[1]);
  const water = mere.querySelector("[data-mere-water]")!;
  for (const [key, value] of Object.entries(sc.mere!.water)) expect(water.getAttribute(key)).toBe(String(value));
  expect(mere.querySelectorAll("[data-mere-reeds]").length).toBeGreaterThan(sc.mere!.reeds.length);
  const { x, y } = sc.mere!.jetty;
  expect(mere.querySelector("[data-mere-jetty]")!.getAttribute("transform")).toBe(`translate(${x} ${y})`);

  for (const art of [atlas, mere, ...svg.querySelectorAll("[data-summer-canopy]")]) {
    expect(art.getAttribute("aria-hidden")).toBe("true");
    expect(art.getAttribute("pointer-events")).toBe("none");
    expect(art.compareDocumentPosition(svg.querySelector(".vnodes")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
  for (const art of [atlas, mere]) {
    expect(art.compareDocumentPosition(svg.querySelector(".vlaneLines")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
  expect(svg.querySelector("[data-summer-canopy] .vtree-accent, [data-sunflower-stem] circle")).toBeNull();
  expect([...svg.querySelectorAll("[data-summer-turn-hint]")].map(e => e.getAttribute("transform"))).toEqual(
    sc.turnHints!.map(([x, y]) => `translate(${x} ${y})`),
  );
  for (const hint of svg.querySelectorAll("[data-summer-turn-hint]")) {
    expect(hint.querySelectorAll("path[stroke-dasharray='5 5']")).toHaveLength(2);
    expect(hint.querySelector("path[stroke='#fffaf0']")).not.toBeNull();
  }
  expect([...svg.querySelectorAll(".vnode")].map(e => e.getAttribute("transform"))).toEqual(
    HOLLOWMERE_SLOTS.map(({ x, y }) => `translate(${x} ${y})`),
  );
  expect(root.querySelector('[data-lane="summer-1"] .vhit')).not.toBeNull();
  const encoding = atlas.outerHTML;
  app.map.select("summer-1");
  expect(svg.querySelector("[data-atlas=hollowmere-heat]")!.outerHTML).toBe(encoding);

  root.querySelector<HTMLButtonElement>("#mapEnter")!.click();
  await vi.waitFor(() => expect(app.map.village).toBe("conker"));
  expect(svg.querySelector("[data-atlas=hollowmere-heat], [data-water=hollowmere]")).toBeNull();
  expect(root.querySelector("#mapWheel [data-wheel-motif=summer-reed-sun]")).toBeNull();
});
