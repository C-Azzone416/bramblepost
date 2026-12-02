import { expect, test } from "@playwright/test";
import { SPRING } from "../../src/levels";

test("private Playtest can tour the Spring atlas and all ten boards", async ({ page }) => {
  test.skip(process.env.BRAMBLEPOST_TEST_PLAYTEST !== "1", "dedicated private playtest build");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-pack", "standard");

  await page.locator("#pvToggle").tap();
  await page.locator('#pvVillages [data-hood="thistledown"]').tap();
  await expect(page.locator("#mapTitle")).toHaveText("Thistledown");
  await expect(page.locator("#villageSvg")).toBeVisible();
  await expect(page.locator("#mapLanes .vchip")).toHaveCount(10);
  const viewport = page.viewportSize()!;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);

  for (const route of SPRING) {
    await test.step(route.name, async () => {
      await page.locator("#pvToggle").tap();
      await page.getByRole("combobox", { name: "Route" }).selectOption(route.id);
      await page.locator("#pvOpen").tap();
      await expect(page.locator("#routeName")).toHaveText(route.name);
      await expect(page.locator("#board")).toBeVisible();
      const cells = route.grid.length * route.grid[0].trim().split(/\s+/).length;
      await expect(page.locator("#board [data-cell]")).toHaveCount(cells);
      const board = (await page.locator("#board").boundingBox())!;
      expect(board.x).toBeGreaterThanOrEqual(0);
      expect(board.x + board.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });
  }

  await page.locator("#pvToggle").tap();
  await page.getByRole("button", { name: "Back to regular game" }).tap();
  await expect(page.locator("#pvBadge")).toBeHidden();
  expect(errors).toEqual([]);
});
