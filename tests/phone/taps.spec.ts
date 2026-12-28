/**
 * Real taps on the village map (#105): the way into Hollowmere and the map's lane markers must take a genuine touch tap on
 * every phone viewport. No DOM click and no `force`: Playwright's own hit-test fails the tap if anything else is on top of
 * the control at the touch point, or if it moves when pressed.
 */
import { expect, test, type Page } from "@playwright/test";
import { NEIGHBOURHOODS } from "../../src/village/data";

async function toMap(page: Page) {
  await page.goto("/");
  await expect(page.locator("html"), "the served build is the standard pack").toHaveAttribute("data-pack", "standard");
  await page.evaluate(() => localStorage.setItem("bramblepost-prefs-v1", JSON.stringify({ reduceMotion: true })));
  await page.reload();
  await page.locator("#titleNew").tap();
  await page.locator("#letterView").waitFor();
  await page.locator('#letterView [data-letter="skip"]').tap();
  await page.locator('#letterView [data-letter="next"]').tap();
  await page.locator("#letterView").waitFor({ state: "detached" });
  return page.locator("#mapLanes .vchip").evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.lane!));
}
const seed = (page: Page, best: Record<string, { stars: number; moves: number }>, ending: boolean) =>
  page.evaluate(
    ({ best, ending }) => {
      localStorage.setItem("bramblepost-playtest-v1", JSON.stringify({ best }));
      localStorage.setItem("bramblepost-intro-v1", JSON.stringify({ seen: ["thistledown", "hollowmere"] }));
      if (ending) localStorage.setItem("bramblepost-ending-v1", JSON.stringify({ seen: true }));
    },
    { best, ending },
  );

test("a real tap on 'Go to Hollowmere' enters the village", async ({ page }) => {
  const ids = await toMap(page);
  await seed(page, Object.fromEntries(ids.map((id) => [id, { stars: 2, moves: 99 }])), true);
  await page.reload();
  await page.locator("#titleContinue").tap();
  await expect(page.locator("#mapTitle")).toHaveText("Thistledown");
  await page.locator("#mapEnter").tap({ timeout: 8000 });
  await expect(page.locator("#mapTitle")).toHaveText("Hollowmere");
});

test("real taps select each open and finished lane marker on the map", async ({ page }) => {
  const ids = await toMap(page);
  await seed(page, { [ids[0]]: { stars: 3, moves: 1 }, [ids[1]]: { stars: 1, moves: 99 } }, false);
  await page.reload();
  await page.locator("#titleContinue").tap();
  await page.locator("#villageSvg .vnode.done").first().waitFor();
  const nodes = page.locator("#villageSvg .vnode.open, #villageSvg .vnode.done");
  const count = await nodes.count();
  expect(count).toBe(3); // two finished and the open one
  for (let i = 0; i < count; i++) {
    const node = nodes.nth(i);
    const lane = await node.getAttribute("data-lane");
    await node.tap({ timeout: 8000 });
    await expect(page.locator(`#mapLanes .vchip[data-lane="${lane}"]`)).toHaveAttribute("aria-pressed", "true");
  }
});

test("entering the map preserves the view and choosing a lane exposes its action", async ({ page }, info) => {
  if (info.project.name.endsWith("portrait")) await page.setViewportSize({ width: 320, height: 568 });
  const entry = async () => {
    await expect(page.locator("#mapTitle")).toBeFocused();
    await expect(page.locator("#villageSvg")).toBeInViewport();
    await expect(page.locator("#mapLanes [aria-pressed=true]")).toHaveCount(1);
  };
  const ids = await toMap(page);
  await entry();
  await seed(page, Object.fromEntries(ids.slice(0, 8).map((id) => [id, { stars: 2, moves: 99 }])), false);
  await page.reload();
  await page.locator("#titleContinue").tap();
  await entry();

  for (const input of ["tap", "Enter", "Space"]) {
    for (const state of ["done", "locked", "open"]) {
      const chip = page.locator(`#mapLanes .${state}`).first();
      if (input === "tap") await chip.tap();
      else await chip.press(input);
      await expect(chip).toHaveAttribute("aria-pressed", "true");
      // Measure before tapping Start. Playwright scrolls automatically on tap.
      await expect(page.locator("#mapStart")).toBeInViewport({ ratio: 1 });
      if (state === "locked") {
        await expect(page.locator("#mapStart")).toBeDisabled();
        await expect(page.locator("#mapPanel .vbest.locked")).toBeFocused();
        await expect(page.locator("#mapReason")).toBeInViewport({ ratio: 1 });
      } else {
        await expect(page.locator("#mapStart")).toBeEnabled();
        await expect(page.locator("#mapStart")).toBeFocused();
      }
    }
  }
  await page.keyboard.press("Enter");
  await page.locator("#toRoutes").tap();
  await entry();
});

test("the map heading focus ring leaves the season label clear", async ({ page }) => {
  const ids = await toMap(page);
  await seed(page, { [ids[0]]: { stars: 2, moves: 99 } }, false);
  await page.reload();
  await page.locator("#titleContinue").press("Enter");
  const title = page.locator("#mapTitle");
  await expect(title).toBeFocused();
  const { width, clearance } = await title.evaluate(async (el) => {
    await document.fonts.ready;
    const style = getComputedStyle(el);
    const width = parseFloat(style.outlineWidth);
    const top = el.getBoundingClientRect().top - width - parseFloat(style.outlineOffset);
    return { width, clearance: top - document.getElementById("mapSeason")!.getBoundingClientRect().bottom };
  });
  expect(width).toBeGreaterThan(0);
  expect(clearance).toBeGreaterThanOrEqual(0);
});

test("every travel action and its enlarged label fit before focus, with no marker overlap", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-pack", "standard");
  const villages = NEIGHBOURHOODS.map(({ id, name, routes }) => ({ id, name, routes }));
  await page.evaluate((data) => {
    const seen = data.map(({ id }) => id);
    const completed = data.slice(0, -1);
    const best = Object.fromEntries(completed.flatMap(({ routes }) => routes.map((id) => [id, { stars: 2, moves: 99 }])));
    localStorage.setItem("bramblepost-prefs-v1", JSON.stringify({ reduceMotion: true }));
    localStorage.setItem("bramblepost-playtest-v1", JSON.stringify({ best }));
    localStorage.setItem("bramblepost-intro-v1", JSON.stringify({ seen }));
    localStorage.setItem("bramblepost-current-village-v1", JSON.stringify({ id: seen[0], visited: seen }));
    localStorage.setItem("bramblepost-ending-v1", JSON.stringify({ seen: true, routes: completed.map(({ routes }) => routes.at(-1)) }));
  }, villages);
  await page.reload();
  await page.locator("#titleContinue").tap();
  const enter = page.locator("#mapEnter");
  for (const next of villages.slice(1)) {
    await expect(enter).toHaveAttribute("data-hood", next.id);
    for (const width of [768, 412, 390, 320]) {
      await page.setViewportSize({ width, height: 568 });
      const fits = await enter.evaluate(async (el) => {
        await document.fonts.ready;
        const button = el as HTMLElement;
        button.style.fontSize = "";
        const initial = parseFloat(getComputedStyle(button).fontSize);
        return [1, 2].every((scale) => {
          button.style.fontSize = initial * scale + "px";
          const range = document.createRange();
          range.selectNodeContents(button);
          const stage = button.closest(".vstage")!.getBoundingClientRect();
          const map = document.getElementById("villageSvg")!.getBoundingClientRect();
          const box = button.getBoundingClientRect();
          const text = range.getBoundingClientRect();
          return stage.left >= 0 && stage.right <= innerWidth + 1 && box.width >= 44 && box.height >= 44 &&
            box.left >= stage.left && box.right <= stage.right && box.top >= map.bottom && box.bottom <= stage.bottom &&
            text.left >= box.left && text.right <= box.right && text.top >= box.top && text.bottom <= box.bottom;
        });
      });
      expect(fits, `travel action at ${width}px`).toBe(true);
    }
    const box = (await enter.boundingBox())!;
    await enter.tap(info.project.name.endsWith("portrait") ? { position: { x: box.width - 8, y: box.height / 2 } } : {});
    await expect(page.locator("#mapTitle")).toBeFocused();
    await expect(page.locator("#mapTitle")).toHaveText(next.name);
  }
});
