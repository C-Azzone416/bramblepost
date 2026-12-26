/**
 * A half-played route survives a reload (#207): play part way with real taps, reload, carry on from the map and
 * finish. Runs in every project of the phone pass, so in both Chromium and WebKit.
 */
import { expect, test, type Page } from "@playwright/test";

const best = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("bramblepost-playtest-v1") ?? '{"best":{}}').best as Record<string, { stars: number; moves: number }>);
const round = (page: Page) => page.evaluate(() => localStorage.getItem("bramblepost-round-v1"));

test("route 1: play part way, reload, continue and finish with three stars", async ({ page }) => {
  await page.goto("/");
  await page.locator("#titleNew").tap();
  await page.locator('#letterView [data-letter="skip"]').tap();
  await page.locator('#letterView [data-letter="next"]').tap();
  await page.locator("#letterView").waitFor({ state: "detached" });
  await page.locator(".vchip").first().tap();
  await page.locator("#mapStart").tap();

  const board = page.locator("#board");
  const moves = page.locator("#moveCount");
  const centre = async (i: number) => {
    const b = (await board.locator(`[data-cell="${i}"]`).boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  await board.locator("[data-cell]").first().waitFor();
  await board.scrollIntoViewIfNeeded();
  const t = await centre(16);
  await page.touchscreen.tap(t.x, t.y);
  await page.locator("#cwBtn").tap();
  await expect(moves).toContainText("1 move ");
  expect(await best(page)).toEqual({});

  // What the player sees of the round: the satchel, its lock, the tea and the next stop.
  const seen = async () => ({
    satchel: await page.locator("#plist").innerText(),
    lock: await page.locator("#satchelState").innerText(),
    tea: await page.locator("#cups").getAttribute("aria-label"),
    banner: await page.locator("#bannerText").innerText(),
  });
  const before = await seen();
  await page.reload();
  await page.locator("#titleContinue").tap();
  await expect(page.locator("#mapStart")).toHaveText("Continue route");
  await page.locator("#mapStart").tap();
  await expect(moves).toContainText("1 move ");
  await expect(page.locator("#toast")).toContainText("Carrying on from 1 move.");
  await expect(page.locator("#toast")).toHaveClass(/show/);
  // Name what differs, never its text: this output reaches the CI log.
  const after = await seen();
  expect(Object.keys(before).filter((k) => after[k as keyof typeof after] !== before[k as keyof typeof before])).toEqual([]);
  await expect(page.locator("#undoBtn")).toBeEnabled();

  // Undo reaches back past the reload, then the same turn again.
  await page.locator("#undoBtn").tap();
  await expect(moves).toContainText("0 moves");
  await board.scrollIntoViewIfNeeded();
  const again = await centre(16);
  await page.touchscreen.tap(again.x, again.y);
  await page.locator("#cwBtn").tap();
  await expect(moves).toContainText("1 move ");
  await page.reload();
  await page.locator("#titleContinue").tap();
  await page.locator("#mapStart").tap();
  await expect(moves).toContainText("1 move ");

  // The last move: slide row 3 left, from tile 17.
  await board.scrollIntoViewIfNeeded();
  const s = await centre(17);
  await page.evaluate(async ({ x, y }: { x: number; y: number }) => {
    const fire = (type: string, cx: number) =>
      (document.elementFromPoint(cx, y) ?? document.body).dispatchEvent(
        new PointerEvent(type, { pointerId: 9, pointerType: "touch", isPrimary: true, clientX: cx, clientY: y, button: 0, buttons: type === "pointerup" ? 0 : 1, bubbles: true, cancelable: true }),
      );
    fire("pointerdown", x);
    for (let i = 1; i <= 8; i++) {
      fire("pointermove", x - i * 10);
      await new Promise((r) => setTimeout(r, 16));
    }
    fire("pointerup", x - 80);
  }, s);
  await expect(moves).toContainText("2 moves");
  await expect.poll(async () => Object.values(await best(page)), { timeout: 10_000 }).toEqual([{ stars: 3, moves: 2 }]);
  await expect.poll(() => round(page)).toBeNull();
});
