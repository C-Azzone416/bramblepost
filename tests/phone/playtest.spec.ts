import { test, expect } from "@playwright/test";

// Run against a built owner-preview artifact, never the ordinary release build.
test("playtest can jump to any route without changing regular progress", async ({ page }) => {
  test.skip(process.env.BRAMBLEPOST_TEST_PLAYTEST !== "1", "dedicated private playtest build");
  const saveKey = "bramblepost-playtest-v1";
  const scratchKey = "bramblepost-preview:snapshot";
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-pack", "standard");
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ best: { primrose: { stars: 1, moves: 9 } } })), saveKey);
  await page.reload();
  await page.locator("#titleContinue").tap();
  await expect(page.locator("#mapLanes .vchip.done")).toHaveCount(1);
  const regular = (key: string) => page.evaluate((k) => localStorage.getItem(k), key);
  const before = await regular(saveKey);

  const toggle = page.locator("#pvToggle");
  await expect(toggle).toHaveAccessibleName("Playtest");
  expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await toggle.tap();
  await expect(page.getByRole("heading", { name: "Playtest mode" })).toBeVisible();
  const picker = page.getByRole("combobox", { name: "Route" });
  await expect(picker.locator("option")).toHaveCount(40);
  const last = picker.locator("option").last();
  const lastName = (await last.textContent())!.replace(/^\d+\. /, "");
  await picker.selectOption((await last.getAttribute("value"))!);
  await page.locator("#pvOpen").tap();
  await expect(page.locator("#routeName")).toHaveText(lastName);
  await expect(page.locator("#pvPanel")).toBeHidden();
  await expect(page.locator("#pvBadge")).toBeVisible();
  expect(await regular(saveKey)).toBe(before);

  await toggle.tap();
  await picker.selectOption("primrose");
  await page.locator("#pvOpen").tap();
  for (const cell of [5, 9]) {
    await page.locator(`#board [data-cell="${cell}"]`).tap();
    await page.getByRole("button", { name: "Turn right", exact: true }).tap();
    await expect(page.locator("#plist li.got")).toHaveCount(cell === 5 ? 1 : 2);
  }
  await expect.poll(async () => {
    const snapshot = JSON.parse((await regular(scratchKey)) ?? "{}");
    return JSON.parse(snapshot[saveKey] ?? "{}").best?.primrose?.stars;
  }).toBe(3);
  expect(await regular(saveKey)).toBe(before);

  await page.reload();
  await expect(page.locator("#pvBadge")).toBeVisible();
  await toggle.tap();
  await page.getByRole("button", { name: "Back to regular game" }).tap();
  await expect(page.locator("#titleContinue")).toBeVisible();
  await expect(page.locator("#pvBadge")).toBeHidden();
  expect(await regular(scratchKey)).toBeNull();
  expect(await regular(saveKey)).toBe(before);
  await page.locator("#titleContinue").tap();
  await page.locator("#mapHowTo").tap();
  await expect(page.locator("#routeList .rcard")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});
