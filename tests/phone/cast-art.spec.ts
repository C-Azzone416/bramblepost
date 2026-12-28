import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Only geometry crosses the browser boundary. Resolve paint to opaque masks
// before isolating parts from gradients, neighbours, collars and accessories.
function sheet(path: string) {
  return readFileSync(path, "utf8")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s(?:id|class|style|in2?|result)="[^"]*"/g, "")
    .replace(/url\(#[^)]+\)/g, "#000");
}

const counts = { body: 18, head: 18, arm: 11, paw: 4, foot: 6, tail: 5, ear: 19, pad: 2, claw: 6 };
type Part = keyof typeof counts;

// A collar and a stroke conceal the head gap. The paw just touches the arm.
// Only the arm's rounded cap crosses the frame, after the group translation.
const control = `<symbol viewBox="0 0 30 46"><g transform="translate(2 0)">
  <rect data-part="body" x="8" y="20" width="18" height="26" stroke="#000" stroke-width="2"/>
  <circle data-part="head" cx="12" cy="15" r="4" stroke="#000" stroke-width="4"/>
  <rect x="10" y="16" width="4" height="10"/>
  <path data-part="arm" d="M24 30H27" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round"/>
  <circle data-part="paw" cx="21" cy="30" r="1"/>
</g></symbol>`;

test("cast anatomy joins directly and fits each frame", async ({ page }) => {
  const art = sheet("src/door/portraits.svg") + sheet("src/ui/sprites.svg");
  const report = await page.evaluate(async ({ art, control }) => {
    const ns = "http://www.w3.org/2000/svg";
    const doc = new DOMParser().parseFromString(`<svg xmlns="${ns}">${control}${art}</svg>`, "image/svg+xml");
    if (doc.querySelector("parsererror")) throw new Error("Invalid cast artwork");
    // A single path can draw two ears or feet. Check each contour separately.
    for (const path of doc.querySelectorAll("path[data-part]")) {
      const contours = (path.getAttribute("d") ?? "").split(/(?=M)/);
      if (contours.length === 1) continue;
      for (const d of contours) {
        const contour = path.cloneNode(false) as Element;
        contour.setAttribute("d", d);
        path.before(contour);
      }
      path.remove();
    }
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const totals: Record<string, number> = {};
    const symbols = Array.from(doc.querySelectorAll("symbol")).filter((s) => s.querySelector("[data-part]"));
    const errors: string[][] = [];
    for (const [index, symbol] of symbols.entries()) {
      const issues: string[] = [];
      errors.push(issues);
      const [x, y, w, h] = (symbol.getAttribute("viewBox") ?? "").split(/[ ,]+/).map(Number);
      if (x !== 0 || y !== 0 || !w || !h) throw new Error("Invalid cast frame");
      // Miniature figures are 30 units wide. Supersample their narrow joins.
      const scale = w === 30 ? 8 : 1;
      const pad = 8, edge = pad * scale;
      const width = canvas.width = (w + pad * 2) * scale;
      const height = canvas.height = (h + pad * 2) * scale;
      const bottom = (height - edge) * width;

      // A symbol clips at its own boundary. Copy the chain of transforms
      // into a larger viewport so a cap outside that boundary is observable.
      async function mask(shape: Element, outline: boolean) {
        let copy = shape.cloneNode(false) as Element;
        if (!outline) copy.setAttribute("stroke", "none");
        for (let p = shape.parentElement; p && !p.isSameNode(symbol); p = p.parentElement) {
          const group = p.cloneNode(false) as Element;
          group.append(copy);
          copy = group;
        }
        const viewBox = [-pad, -pad, w + pad * 2, h + pad * 2].join(" ");
        const svg = `<svg xmlns="${ns}" width="${width}" height="${height}" viewBox="${viewBox}">${copy.outerHTML}</svg>`;
        const image = new Image();
        image.src = "data:image/svg+xml," + encodeURIComponent(svg);
        await image.decode();
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(image, 0, 0);
        const rgba = ctx.getImageData(0, 0, width, height).data;
        const alpha = new Uint8Array(width * height);
        for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[4 * i + 3];
        return alpha;
      }

      const actors = Array.from(symbol.querySelectorAll("[data-actor]"));
      if (!actors.length) actors.push(symbol);
      for (const [actorIndex, actor] of actors.entries()) {
        const joints: { part: Part; alpha: Uint8Array }[] = [];
        const prefix = index ? `${index}.${actorIndex + 1} ` : "";
        for (const shape of actor.querySelectorAll("[data-part]")) {
          const part = shape.getAttribute("data-part") as Part;
          if (index) totals[part] = (totals[part] ?? 0) + 1;
          const fill = await mask(shape, false);
          const ink = shape.closest("[stroke]") ? await mask(shape, true) : fill;
          // Only the hem of a bust and its tail may bleed an outline at the baseline.
          const hem = (part === "body" || part === "tail") && fill.subarray(bottom - width, bottom).some((a) => a >= 32);
          if (ink.some((a, i) => a >= 32 && (i < edge * width || i % width < edge || i % width >= width - edge ||
              (i >= bottom && (!hem || fill[i] >= 32))))) issues.push(prefix + part + " clipped");
          const line = (part === "arm" || part === "claw" || part === "foot") && shape.getAttribute("fill") === "none";
          joints.push({ part, alpha: line ? ink : fill });
        }
        for (const required of ["head", "body"]) {
          if (joints.filter((j) => j.part === required).length !== 1) issues.push(prefix + required + " count");
        }
        // In the continuous silhouette the muzzle and ear both join the same core.
        const links: Partial<Record<Part, Part>> = { paw: "arm", pad: "paw", claw: "pad", ear: w === 360 ? "body" : "head" };
        for (const { part, alpha } of joints) {
          if (part === "body") continue;
          const target = links[part] ?? "body";
          if (!joints.some((j) => j.part === target && alpha.some((a, i) => a >= 240 && j.alpha[i] >= 240))) {
            issues.push(prefix + part + " detached");
          }
        }
      }
    }
    return { totals, errors };
  }, { art, control });
  const [probe, ...figures] = report.errors;
  expect(probe).toEqual(["arm clipped", "head detached", "paw detached"]);
  expect(figures).toHaveLength(16);
  expect(report.totals).toEqual(counts);
  expect(figures.flat()).toEqual([]);
});
