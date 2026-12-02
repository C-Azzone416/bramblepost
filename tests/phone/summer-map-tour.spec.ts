import { expect, test } from "@playwright/test";
import { SUMMER } from "../../src/levels";

test("private Playtest tours Hollowmere and all ten summer boards without changing the regular save", async ({ page }) => {
  test.skip(process.env.BRAMBLEPOST_TEST_PLAYTEST !== "1", "dedicated private playtest build");
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-pack", "standard");

  const regularSave = "bramblepost-playtest-v1";
  const initial = JSON.stringify({ best: { primrose: { stars: 1, moves: 9 } } });
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [regularSave, initial]);
  await page.reload();
  await page.locator("#pvToggle").tap();
  await page.locator('#pvVillages [data-hood="hollowmere"]').tap();
  await expect(page.locator("#mapTitle")).toHaveText("Hollowmere");
  const atlas = page.locator("#villageSvg");
  await expect(atlas).toBeVisible();
  await expect(atlas.locator('[data-atlas="hollowmere-heat"]')).toHaveAttribute("pointer-events", "none");
  await expect(atlas.locator("[data-summer-turn-hint]")).toHaveCount(2);
  await expect(page.locator("#mapLanes .vchip")).toHaveCount(10);
  const viewport = page.viewportSize()!;
  const assertNoHorizontalOverflow = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  await assertNoHorizontalOverflow();

  for (const route of SUMMER) {
    await test.step(route.id, async () => {
      await page.locator("#pvToggle").tap();
      await page.getByRole("combobox", { name: "Route" }).selectOption(route.id);
      await page.locator("#pvOpen").tap();
      await expect(page.locator("#routeName")).toHaveText(route.name);
      const board = page.locator("#board");
      await expect(board).toBeVisible();
      const grid = route.grid.flatMap((row) => row.trim().split(/\s+/));
      await expect(board.locator("[data-cell]")).toHaveCount(grid.length);
      await expect(board.locator("[data-summer-landscape]")).toHaveAttribute("pointer-events", "none");
      const wet = grid.filter((symbol) => symbol === "~" || symbol.startsWith("="));
      await expect(board.locator("[data-summer-water]")).toHaveCount(wet.length);
      const sun = grid.flatMap((symbol, i) => symbol.startsWith("@") ? [i] : []);
      await expect(board.locator('use[href="#sunflower"]')).toHaveCount(sun.length);
      const bounds = (await board.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width + 1);
      await assertNoHorizontalOverflow();

      // Rotate the ordinary path on route 3, then the real bridge on route 5.
      // A tap first only selects, and the real sun faces remain within their cells
      // while both of their path shapes change on a committed quarter turn.
      const rotate = route.id === "summer-3" ? 8 : route.id === "summer-5" ? 14 : null;
      if (rotate !== null) {
        const cell = (i: number) => board.locator(`[data-cell="${i}"]`);
        const paths = (i: number) => cell(i).locator(".tl > rect, .tl > g[transform]").evaluateAll((nodes) =>
          nodes.map((node) => ["x", "y", "width", "height", "transform"].map((attr) => node.getAttribute(attr))));
        const indexes = [rotate, ...sun];
        const before = await Promise.all(indexes.map(paths));
        await cell(rotate).tap();
        const turn = page.getByRole("button", { name: "Turn right", exact: true });
        await expect(turn).toBeEnabled();
        expect(await Promise.all(indexes.map(paths))).toEqual(before);
        await turn.tap();
        const after = await Promise.all(indexes.map(paths));
        for (const [i, shape] of after.entries()) expect(shape).not.toEqual(before[i]);
        for (const i of sun) await expect(cell(i).locator('use[href="#sunflower"]')).toHaveCount(1);
      }
    });
  }

  await page.locator("#pvToggle").tap();
  await page.getByRole("button", { name: "Back to regular game" }).tap();
  await expect(page.locator("#pvBadge")).toBeHidden();
  expect(await page.evaluate((key) => localStorage.getItem(key), regularSave)).toBe(initial);
  expect(errors).toEqual([]);
});
