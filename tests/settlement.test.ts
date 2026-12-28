// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deliverChain, parse, step, teapot } from "../src/engine";
import { ROUTES, type Route } from "../src/levels";
import { mountApp, type App } from "../src/ui/mount";
import { saveReduceMotion } from "../src/ui/motion";
import { createSatchel } from "../src/ui/satchel";

let app: App;
const status = () => document.querySelector("#plist li:last-child em")!.textContent;
const banner = () => document.getElementById("bannerText")!.textContent;

beforeEach(() => {
  window.scrollTo = () => {};
  localStorage.clear();
});
afterEach(() => {
  app.dispose();
  document.body.replaceChildren();
});

function start(level: Route, reduced: boolean) {
  saveReduceMotion(reduced);
  const root = document.body.appendChild(document.createElement("div"));
  app = mountApp(root, [level]);
  app.openLevel(0);
  return app.G!;
}

// Select a campaign round with multiple deliveries on its last move.
function endsWithChain(L: Route) {
  if (L.wind) return false;
  const P = parse(L);
  let v = P.init;
  let n = 0, next = 0, count = 0;
  for (const m of L.solution.moves) {
    v = step(P, v, m, ++n);
    count = deliverChain(P, v, L.solution.order, next).length;
    next += count;
  }
  return count > 1;
}

it.each([false, true])("a chained last-cup win at the deadline stays pending until credited (reduced %s)", async (reduced) => {
  const L = ROUTES.find(endsWithChain)!;
  const { order, moves } = L.solution;
  const pot = teapot(L.par);
  const s = start({
    ...L,
    parcels: L.parcels.map(({ to }) => ({ to, kind: "pie", limit: pot })),
  }, reduced);
  s.order = [...order];
  s.moves = pot - moves.length;
  const idle = () => vi.waitFor(() => expect(s.busy).toBe(false), { timeout: 8000 });
  for (const m of moves.slice(0, -1)) {
    app.tryMove(m);
    await idle();
  }
  expect(status()).toBe("Warm for 1 more move");
  expect(banner()).toContain("Last cup");
  app.tryMove(moves.at(-1)!);
  expect(s.busy).toBe(true);
  expect(status()).toBe("Checking delivery…");
  expect(banner()).toBe("Last cup used. Checking deliveries…");
  expect(document.getElementById("cups")!.getAttribute("aria-label")).toContain("0 of");
  await idle();
  expect(status()).toBe("Arrived warm");
  expect(s.phase).toBe("done");
  expect(banner()).toContain("Round finished");
}, 15000);

it.each([false, true])("a deadline still resolves after a gust (reduced %s)", async (reduced) => {
  const L = ROUTES.find((r) => r.wind && r.par % r.wind.every === 0)!;
  const { moves, order } = L.solution;
  const s = start({
    ...L,
    parcels: L.parcels.map(({ to }) => ({ to, kind: "pie", limit: moves.length })),
  }, reduced);
  s.order = [...order];
  for (const m of moves.slice(0, -1)) {
    app.tryMove(m);
    await vi.waitFor(() => expect(s.busy).toBe(false), { timeout: 8000 });
  }
  app.tryMove(moves.at(-1)!);
  expect(s.busy).toBe(true);
  expect(status()).toBe("Checking delivery…");
  await vi.waitFor(() => expect(s.phase).toBe("done"), { timeout: 5000 });
  expect(status()).toBe("Arrived warm");
}, 20000);

it("uncredited at settlement and late delivery are cold, a dry round has no cups left", () => {
  const L = ROUTES[0];
  const s = start({
    ...L,
    parcels: L.parcels.map(({ to }) => ({ to, kind: "pie", limit: 2 })),
  }, true);
  const { renderSide } = createSatchel({ g: () => s, render: () => {} });
  s.phase = "play";
  s.moves = 2;
  renderSide();
  expect(status()).toBe("Gone cold");
  s.busy = true;
  s.moves++;
  renderSide();
  expect(status()).toBe("Gone cold");
  s.got[s.order.at(-1)!] = s.moves;
  renderSide();
  expect(status()).toBe("Arrived cold");
  s.got = {};
  s.moves = teapot(s.L.par);
  s.busy = false;
  s.phase = "dry";
  renderSide();
  expect(banner()).toContain("teapot is empty");
  expect(banner()).not.toContain("cups left");
});
