import type { Page } from "@playwright/test";

export const REFERENCES = ["H", "BA", "WA", "D", "R"] as const;
export type ReadProof = {
  geometry: string;
  reads: Record<string, number[]>;
  dimensions: Record<string, [number, number]>;
};
export type HelpProof = {
  dom: Record<string, string>;
  captureGeometry: string;
  measurement?: ReadProof;
};

/** Internal only: never emit text, markup, styles or screenshots in assertion output. */
export async function helpDOM(page: Page): Promise<string> {
  return page.evaluate(() => {
    const root = document.querySelector("#gameView")!;
    const attributes = (e: Element) => [...e.attributes].map((a) => [a.name, a.value]).sort(([a], [b]) => a.localeCompare(b));
    const tree = (n: Node): unknown => n instanceof Element
      ? [n.tagName, attributes(n), [...n.childNodes].map(tree)] : [n.nodeType, n.nodeValue];
    const measured = new Set<Element>();
    for (const e of root.querySelectorAll(".keys li,.keys li *")) for (let p: Element | null = e; p; p = p.parentElement) measured.add(p);
    const layout = [...measured].map((e) => {
      const s = getComputedStyle(e), r = e.getBoundingClientRect();
      return [e.tagName, attributes(e), [r.x, r.y, r.width, r.height], e.scrollLeft, e.scrollTop,
        [...s].map((p) => [p, s.getPropertyValue(p)])];
    });
    return JSON.stringify({ tree: tree(root), layout, viewport: [innerWidth, innerHeight],
      scroll: [scrollX, scrollY, document.documentElement.scrollWidth, document.documentElement.scrollHeight], dpr: devicePixelRatio });
  });
}

type ProofCapture = { renders: Record<string, string>; help?: HelpProof };
type ReferenceMode = (typeof REFERENCES)[number];
type FaultMode = "H" | "BA" | "WA";
type ReferenceDifference = {
  mode: ReferenceMode;
  dimensions: number[][];
  sameDimensions: boolean;
  changed: number;
  inside: number;
  outside: number;
  bounds: number[] | null;
  insideBounds: number[] | null;
  outsideBounds: number[] | null;
  readPixels: number;
  encodedEqual: boolean;
};

/** Real captures always decode/diagnose every full reference, including when metadata already rejects them. */
export async function compareHelpReferences(page: Page, clean: ProofCapture, other: ProofCapture, diagnose = true) {
  return compareReferences(page, clean, other, diagnose);
}

/** Only this copy-producing wrapper can enable identical-byte reuse; real captures cannot opt into it. */
export async function compareReferenceFault(page: Page, original: ProofCapture, mode: FaultMode, outside: boolean) {
  return compareReferences(page, original, await corruptReference(page, original, mode, outside), false, mode);
}

async function compareReferences(page: Page, clean: ProofCapture, other: ProofCapture, diagnose: boolean, faultMode?: FaultMode) {
  const started = performance.now();
  if (!clean.help?.measurement || !other.help?.measurement) throw new Error("help read proof missing");
  const a = clean.help, b = other.help;
  const metadataDimensions = JSON.stringify(a.measurement!.dimensions) === JSON.stringify(b.measurement!.dimensions)
    && [a, b].every((p) => Object.values(p.measurement!.dimensions).every((d) => d[0] === p.measurement!.dimensions.V[0] && d[1] === p.measurement!.dimensions.V[1]));
  const geometry = a.captureGeometry === b.captureGeometry && a.measurement!.geometry === b.measurement!.geometry;
  const dom = JSON.stringify(a.dom) === JSON.stringify(b.dom);
  const reads = JSON.stringify(a.measurement!.reads) === JSON.stringify(b.measurement!.reads);
  const metadata = metadataDimensions && geometry && dom && reads;
  // This negative result cannot accept anything. In particular, diagnose=true never takes this branch.
  if (!diagnose && !metadata) return { accepted: false, dimensions: metadataDimensions, geometry, dom, reads, pixels: false,
    full: [] as ReferenceDifference[], work: { metadataRejected: true, decodedModes: [] as ReferenceMode[], identicalModes: [] as ReferenceMode[],
      decodedImages: 0, scannedPixels: 0, decodeMs: 0, scanMs: 0, elapsedMs: performance.now() - started } };

  if (faultMode && (diagnose || a !== b || clean.renders[faultMode] === other.renders[faultMode]
    || REFERENCES.some((m) => m !== faultMode && clean.renders[m] !== other.renders[m]))) {
    throw new Error("synthetic reference fault must change exactly its declared mode and retain the original analyser proof");
  }
  // Strings are immutable. A copy's untouched, byte-identical PNG has exactly the dimensions/values already decoded
  // by the original analyser. No decode or transfer is needed there. The mutated mode is NEVER eligible for reuse.
  // There is no cache, and compareHelpReferences never supplies faultMode, even if real PNG encodings match.
  const identicalModes = faultMode ? REFERENCES.filter((m) => m !== faultMode) : [];
  const pairs = REFERENCES.filter((m) => !identicalModes.includes(m)).map((mode) => ({ mode,
    clean: clean.renders[mode], other: other.renders[mode], reads: a.measurement!.reads[mode], otherReads: b.measurement!.reads[mode] }));
  const result = await page.evaluate(async ({ pairs }) => {
    let decodeMs = 0, scanMs = 0, decodedImages = 0, scannedPixels = 0;
    const decode = async (b64: string) => {
      const started = performance.now();
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const canvas = new OffscreenCanvas(img.width, img.height), g = canvas.getContext("2d")!;
      g.drawImage(img, 0, 0);
      const decoded = { w: img.width, h: img.height, d: g.getImageData(0, 0, img.width, img.height).data };
      decodeMs += performance.now() - started; decodedImages++;
      return decoded;
    };
    const rows: ReferenceDifference[] = [];
    for (const { mode, clean, other, reads, otherReads } of pairs) {
      const A = await decode(clean), B = await decode(other);
      const sameDimensions = A.w === B.w && A.h === B.h;
      const footprint = new Set([...(reads ?? []), ...(otherReads ?? [])]);
      let count = 0, inside = 0;
      const bounds = [A.w, A.h, -1, -1], inBounds = [...bounds], outBounds = [...bounds];
      const extend = (box: number[], x: number, y: number) => { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); };
      const scanStart = performance.now();
      if (sameDimensions) scannedPixels += A.w * A.h;
      if (sameDimensions) for (let i = 0; i < A.w * A.h; i++) {
        const o = i * 4;
        if (A.d[o] === B.d[o] && A.d[o + 1] === B.d[o + 1] && A.d[o + 2] === B.d[o + 2] && A.d[o + 3] === B.d[o + 3]) continue;
        const x = i % A.w, y = Math.floor(i / A.w), inRead = footprint.has(i);
        count++; if (inRead) inside++;
        extend(bounds, x, y); extend(inRead ? inBounds : outBounds, x, y);
      }
      scanMs += performance.now() - scanStart;
      rows.push({ mode, dimensions: [[A.w, A.h], [B.w, B.h]], sameDimensions, changed: count, inside, outside: count - inside,
        bounds: count ? bounds : null, insideBounds: inside ? inBounds : null, outsideBounds: count - inside ? outBounds : null,
        readPixels: footprint.size, encodedEqual: clean === other });
    }
    return { rows, decodeMs, scanMs, decodedImages, scannedPixels };
  }, { pairs });
  const full = REFERENCES.map((mode): ReferenceDifference => {
    const decoded = result.rows.find((r) => r.mode === mode);
    if (decoded) return decoded;
    if (!identicalModes.includes(mode)) throw new Error("reference mode was neither decoded nor proven byte-identical");
    const d = a.measurement!.dimensions[mode];
    return { mode, dimensions: [d, d], sameDimensions: true, changed: 0, inside: 0, outside: 0,
      bounds: null, insideBounds: null, outsideBounds: null, readPixels: a.measurement!.reads[mode].length, encodedEqual: true };
  });
  // Bounded, failure-only, structural/numeric diagnostics. In CI these locate the Linux differences for the first time.
  if (diagnose) for (const r of full) if (!r.sameDimensions || !r.encodedEqual) console.log("HELP_REFERENCE_DIFF " + JSON.stringify(r));
  const dimensions = full.every((r) => r.sameDimensions) && metadataDimensions;
  // No hashes, tolerances, altered images or exclusions within the read set: every RGBA channel must equal exactly.
  // All image accesses in analyse go through px. Identical values for its complete read trace imply identical branches
  // and subsequent reads, inductively; changing an unread byte cannot influence any detector decision.
  const pixels = full.every((r) => r.sameDimensions && r.inside === 0);
  const accepted = dimensions && geometry && dom && reads && pixels;
  if (diagnose && !accepted) {
    // Report only structural offsets, never markup, text, attribute values, or pixel data.
    const firstDifference = (left: unknown, right: unknown, trail = ""): string | undefined => {
      if (left === right) return undefined;
      if (Array.isArray(left) && Array.isArray(right)) {
        if (left.length !== right.length) return trail + ".length";
        for (let i = 0; i < left.length; i++) {
          const diff = firstDifference(left[i], right[i], trail + "." + i);
          if (diff) return diff;
        }
        return undefined;
      }
      return trail || ".value";
    };
    const domOffsets = !dom ? REFERENCES.flatMap((mode) => {
      if (a.dom[mode] === b.dom[mode]) return [];
      const left = JSON.parse(a.dom[mode]), right = JSON.parse(b.dom[mode]);
      return [{ mode, offsets: ["tree", "layout", "viewport", "scroll", "dpr"].flatMap((key) => {
        const diff = firstDifference(left[key], right[key]);
        return diff === undefined ? [] : [key + diff];
      }) }];
    }) : [];
    console.log("HELP_REFERENCE_CONTRACT " + JSON.stringify({ dimensions, geometry, dom, reads, pixels, domOffsets }));
  }
  return { accepted, dimensions, geometry, dom, reads, pixels, full,
    work: { metadataRejected: false, decodedModes: result.rows.map((r) => r.mode), identicalModes,
      decodedImages: result.decodedImages, scannedPixels: result.scannedPixels, decodeMs: result.decodeMs, scanMs: result.scanMs,
      elapsedMs: performance.now() - started } };
}

/** Deterministic proof mutations operate on copies after measurement, never on detector inputs or production paint. */
async function corruptReference(page: Page, capture: ProofCapture, mode: FaultMode, outside: boolean) {
  const read = capture.help!.measurement!.reads[mode];
  if (!read.length) throw new Error("fault requires an actually read pixel");
  const png = await page.evaluate(async ({ b64, read, hiddenRead, black, white, outside }) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const canvas = document.createElement("canvas"); canvas.width = img.width; canvas.height = img.height;
    const g = canvas.getContext("2d")!; g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, img.width, img.height), footprint = new Set(read);
    let faultPixel = -1;
    if (!outside) {
      const decode = async (b64: string) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = new OffscreenCanvas(image.width, image.height), context = c.getContext("2d")!;
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height).data;
      };
      const B = await decode(black), W = await decode(white), hReads = new Set(hiddenRead);
      // Choose actual covered ink inside both this mode's read set and H's measured neighborhood, never crop padding.
      faultPixel = read.find((i) => hReads.has(i) && W[i * 4] - B[i * 4] + W[i * 4 + 1] - B[i * 4 + 1] + W[i * 4 + 2] - B[i * 4 + 2] >= 3 * 255 * 0.1) ?? -1;
      if (faultPixel < 0) throw new Error("no covered in-region fault pixel");
    }
    let changed = 0;
    for (let i = 0; i < img.width * img.height; i++) {
      // Flip one read pixel, or EVERY unread pixel. Alpha stays opaque so canvas round trips are exact.
      if (outside ? footprint.has(i) : i !== faultPixel) continue;
      for (let c = 0; c < 3; c++) data.data[i * 4 + c] ^= 255;
      changed++;
    }
    if (!changed) throw new Error("empty fault");
    g.putImageData(data, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  }, { b64: capture.renders[mode], read, hiddenRead: capture.help!.measurement!.reads.H,
    black: capture.renders.BA, white: capture.renders.WA, outside });
  return { ...capture, renders: { ...capture.renders, [mode]: png } };
}
