/** Emulated touch only. Inspect geometry before any action that could auto-scroll the board or its controls. */
import { expect, test, type Page } from "@playwright/test";
import { canRotate, parse } from "../../src/engine";
import { SPRING } from "../../src/levels/spring";

async function freshMap(page: Page) {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-pack", "standard");
  await page.locator("#titleNew").tap();
  await page.locator('#letterView [data-letter="skip"]').tap();
  await page.locator('#letterView [data-letter="next"]').tap();
  await page.locator("#letterView").waitFor({ state: "detached" });
  await page.locator("#villageSvg").waitFor();
}

test("free selection and both turns stay in reach through phone and tablet rotation", async ({ page }, info) => {
  // Run the size sequence once in each engine.
  test.skip(!info.project.name.endsWith("portrait"));
  await freshMap(page);
  await page.locator(".vchip").first().tap();
  await page.locator("#mapStart").tap();
  const board = parse(SPRING[0]);
  const i = board.init.findIndex((_, i) => canRotate(board, board.init, i));
  const cell = page.locator(`#board [data-cell="${i}"]`);
  await cell.waitFor();
  const left = page.locator("#ccwBtn");
  const right = page.locator("#cwBtn");
  for (const [width, height, enlarge] of [[320, 568], [844, 390], [768, 1024], [1024, 768], [820, 1180], [1024, 768, 1]]) {
    if (enlarge) await page.addStyleTag({ content: ".controls .btn { font-size: 22px } .hud .title h2 { font-size: 36px }" });
    await page.setViewportSize({ width, height });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const box = (await cell.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.locator("#moveCount")).toHaveText(/^0 moves/);
    for (const button of [left, right]) {
      await expect(button).toBeEnabled();
      const b = (await button.boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height, `turn fits at ${width} by ${height}`).toBeLessThanOrEqual(height);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(width);
      const svg = (await page.locator("#board").boundingBox())!;
      expect(svg.y).toBeGreaterThanOrEqual(0);
      expect(svg.y + svg.height).toBeLessThanOrEqual(height);
      expect(b.y >= svg.y + svg.height || b.x >= svg.x + svg.width).toBe(true);
    }
  }
  await right.tap();
  await expect(page.locator("#moveCount")).toHaveText(/^1 move/);
});

test("Help numbers and tags have at least 4.5 to 1 contrast on fresh and returning saves", async ({ page }, info) => {
  test.skip(!info.project.name.endsWith("portrait"));
  await freshMap(page);
  for (const returning of [false, true]) {
    if (returning) {
      await page.evaluate((ids) => {
        const best = Object.fromEntries(ids.map((id) => [id, { stars: 2, moves: 20 }]));
        localStorage.setItem("bramblepost-playtest-v1", JSON.stringify({ best }));
        localStorage.setItem("bramblepost-intro-v1", JSON.stringify({ seen: ["thistledown"] }));
        localStorage.setItem("bramblepost-ending-v1", JSON.stringify({ seen: true }));
      }, SPRING.map((r) => r.id));
      await page.reload();
      await page.locator("#titleContinue").tap();
    }
    await page.locator("#mapHowTo").tap();
    await page.locator("#routeList .num").first().waitFor();
    if (returning) await expect(page.locator("#routeList .sunday .tag").first()).toBeVisible();
    const ratios = await page.locator("#routeList .num, #routeList .tag").evaluateAll((labels) => {
      function luminance(color: string) {
        const [r, g, b] = color.match(/\d+/g)!.map((s) => {
          const c = Number(s) / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      return labels.flatMap((label) => {
        const style = getComputedStyle(label);
        const ink = luminance(style.color);
        const card = getComputedStyle(label.closest(".rcard")!);
        // Test both ends of the Sunday card's cream gradient, including the darker stop.
        const surfaces = label.matches(".tag") ? [style.backgroundColor] :
          card.backgroundImage.match(/rgb\([^)]+\)/g) ?? [card.backgroundColor];
        return surfaces.map((color) => {
          const paper = luminance(color);
          return (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05);
        });
      });
    });
    expect(ratios.length).toBeGreaterThan(0);
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
  }
});
