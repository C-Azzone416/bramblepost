/** Tile and Pip artwork for the board. Each function draws one tile into a group centred on (0,0). */
import type { Board, Edges } from "../engine";
import { el } from "./svg";

/** Tile size and board margins in SVG units (room for the slide arrows). */
export const T = 100;
export const MX = 62;
export const MY = 84;
export const MB = 66;

/**
 * The tilted tabletop: the tile layer is foreshortened vertically by TILT about the grid's top edge (y = MY), and the
 * board gets a visible front edge EDGE units deep. Things that stand up are not squashed; they are placed at the
 * projected position of their cell instead. Grid space is the flat layout the engine and input work in.
 */
export const TILT = 0.8;
export const EDGE = 22;

/** A flat grid-space y (a y in the old, untilted layout) as it lands on the tilted board. */
export function projY(y: number): number {
  return MY + (y - MY) * TILT;
}

/** The SVG transform that foreshortens the tile layer; its CTM is what maps pointers back to grid space. */
export const TILT_TRANSFORM = `translate(0 ${MY * (1 - TILT)}) scale(1 ${TILT})`;

/** Total viewBox height for a board h tiles tall: top margin, the tilted grid, the front edge, the bottom margin. */
export function boardHeight(h: number): number {
  return MY + h * T * TILT + EDGE + MB;
}

/** Top-left of a cell in grid space (flat layout). */
export function cellXY(P: Board, i: number): [number, number] {
  return [MX + (i % P.w) * T, MY + Math.floor(i / P.w) * T];
}

/** Top-left of a cell as drawn on the tilted board; the cell is T wide and T * TILT tall there. */
export function screenXY(P: Board, i: number): [number, number] {
  const [x, y] = cellXY(P, i);
  return [x, projY(y)];
}

export function drawPath(g: Element, e: Edges, lit: boolean): void {
  const outer = lit ? "#d99a2b" : "#b78a53";
  const inner = lit ? "#ffe6a0" : "#efd29c";
  for (const [w, col] of [
    [40, outer],
    [30, inner],
  ] as const) {
    if (e & 1) el("rect", { x: -w / 2, y: -50, width: w, height: 50, fill: col }, g);
    if (e & 4) el("rect", { x: -w / 2, y: 0, width: w, height: 50, fill: col }, g);
    if (e & 2) el("rect", { x: 0, y: -w / 2, width: 50, height: w, fill: col }, g);
    if (e & 8) el("rect", { x: -50, y: -w / 2, width: 50, height: w, fill: col }, g);
    el("circle", { r: w / 2, fill: col }, g);
  }
  if (!lit) {
    el("circle", { cx: -6, cy: 5, r: 2.6, fill: "#c99a5c" }, g);
    el("circle", { cx: 7, cy: -6, r: 2.1, fill: "#c99a5c" }, g);
  } else {
    el("circle", { r: 4, fill: "#fffbe6" }, g);
  }
}

export function drawGrass(g: Element, rooted: boolean, alt: boolean): void {
  el("rect", { x: -46, y: -42, width: 92, height: 92, rx: 14, fill: rooted ? "#3f5f2a" : "#56772f" }, g);
  el(
    "rect",
    { x: -46, y: -46, width: 92, height: 88, rx: 14, fill: rooted ? "url(#grassRoot)" : alt ? "url(#grassA)" : "url(#grassB)" },
    g,
  );
  el("path", { d: "M-32 -44.5 H32", stroke: "#d4ef9a", "stroke-width": 2.4, opacity: 0.6, "stroke-linecap": "round" }, g);
}

/** Little flowers in the grass, kept off the lane. */
export function drawFlecks(g: Element, rnd: () => number, e: Edges): void {
  const cols = ["#fffaf0", "#f6b9c4", "#ffd27a"];
  for (let i = 0; i < 4; i++) {
    const u = -36 + rnd() * 72;
    const v = -36 + rnd() * 70;
    const onLane =
      e &&
      ((Math.abs(u) < 24 && ((e & 1 && v < 0) || (e & 4 && v > 0) || Math.abs(v) < 24)) ||
        (Math.abs(v) < 24 && ((e & 2 && u > 0) || (e & 8 && u < 0))));
    if (onLane) continue;
    el("circle", { cx: u, cy: v, r: 2.4 + rnd() * 1.8, fill: cols[i % 3] }, g);
  }
}

export function drawBed(g: Element, rnd: () => number): void {
  el("ellipse", { cx: 0, cy: 4, rx: 34, ry: 28, fill: "#6b4a2b" }, g);
  el("ellipse", { cx: 0, cy: 1, rx: 31, ry: 25, fill: "#8a5f38" }, g);
  const cols = ["#e1595a", "#f6b9c4", "#ffd27a", "#fffaf0", "#c4a6e8"];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rnd();
    const r = i === 0 ? 0 : 15 + rnd() * 5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r * 0.8 - 2;
    el("circle", { cx: x + 3, cy: y + 4, r: 7, fill: "#4f7a35" }, g);
    const c = cols[Math.floor(rnd() * cols.length)];
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * Math.PI * 2;
      el("circle", { cx: x + Math.cos(b) * 4.6, cy: y + Math.sin(b) * 4.6, r: 3.6, fill: c }, g);
    }
    el("circle", { cx: x, cy: y, r: 2.6, fill: "#e3a43a" }, g);
  }
}

export function drawWater(g: Element, P: Board, i: number): void {
  // no lily pads in the log's lane: under a log or its hint they read as a smudge
  const lily = (i * 7) % 3 === 0 && i % P.w !== P.level.log?.col;
  el("rect", { x: -50, y: -50, width: 100, height: 100, fill: "url(#waterG)" }, g);
  const x = i % P.w;
  // banks where the neighbour isn't water
  const wet = (k: string) => k === "water" || k === "bridge" || k === "ice";
  const left = x > 0 && wet(P.kind[i - 1]);
  const right = x < P.w - 1 && wet(P.kind[i + 1]);
  if (!left) el("rect", { x: -50, y: -50, width: 7, height: 100, fill: "#c9b07a" }, g);
  if (!right) el("rect", { x: 43, y: -50, width: 7, height: 100, fill: "#c9b07a" }, g);
  el(
    "path",
    { d: "M-26 -24 q8 -6 16 0 t16 0 M-10 18 q8 -6 16 0 t16 0", stroke: "#e6f6fa", "stroke-width": 3, fill: "none", "stroke-linecap": "round", opacity: 0.75 },
    g,
  );
  if (lily) {
    el("ellipse", { cx: 18, cy: -6, rx: 11, ry: 8, fill: "#5f8d3e" }, g);
    el("path", { d: "M18 -6 L28 -10", stroke: "#4c9fb8", "stroke-width": 2 }, g);
  }
}

/**
 * A frozen stream cell (#126): pale ice with a few slanted highlight streaks and a glassy corner shine. No waves and no
 * regular marks, so it never reads as a road or as open water. `lit` is a completed crossing Pip can slide over right now:
 * a soft golden sheen along the crossing(s) (`axes`: "h", "v" or both), never a solid lane.
 */
export function drawIce(parent: Element, P: Board, i: number, rnd: () => number, lit: { h: boolean; v: boolean } | null): void {
  const g = el("g", { class: "ice" }, parent);
  const x = i % P.w;
  const icy = (k: string) => k === "water" || k === "bridge" || k === "ice";
  el("rect", { x: -50, y: -50, width: 100, height: 100, fill: "url(#iceG)" }, g);
  if (!(x > 0 && icy(P.kind[i - 1]))) el("rect", { x: -50, y: -50, width: 7, height: 100, fill: "#c9b07a" }, g);
  if (!(x < P.w - 1 && icy(P.kind[i + 1]))) el("rect", { x: 43, y: -50, width: 7, height: 100, fill: "#c9b07a" }, g);
  // frosty rim on the cell's top edge, like the grass tiles' catch-light
  el("path", { d: "M-36 -46 H36", stroke: "#ffffff", "stroke-width": 2.4, opacity: 0.7, "stroke-linecap": "round" }, g);
  // a few streaks: each one a different length, slant and place, so there is never a pattern
  const n = 3 + Math.floor(rnd() * 2);
  for (let k = 0; k < n; k++) {
    const sx = -34 + rnd() * 52;
    const sy = -34 + rnd() * 60;
    const len = 12 + rnd() * 22;
    const slant = 0.35 + rnd() * 0.5;
    el("path", { d: `M${sx.toFixed(1)} ${sy.toFixed(1)} l${len.toFixed(1)} ${(-len * slant).toFixed(1)}`, stroke: "#ffffff", "stroke-width": (1.8 + rnd() * 1.8).toFixed(1), "stroke-linecap": "round", opacity: (0.55 + rnd() * 0.3).toFixed(2) }, g);
  }
  el("path", { d: "M-30 30 q4 -10 14 -12", stroke: "#8fc3d6", "stroke-width": 1.8, fill: "none", "stroke-linecap": "round", opacity: 0.7 }, g);
  if (lit) {
    const sheen = el("g", { class: "icelit" }, g);
    if (lit.h) {
      el("rect", { x: -50, y: -21, width: 100, height: 42, rx: 21, fill: "#ffd66e", opacity: 0.4 }, sheen);
      el("path", { d: "M-40 -6 H34 M-30 8 H42", stroke: "#e3a43a", "stroke-width": 3, "stroke-linecap": "round", opacity: 0.85 }, sheen);
    }
    if (lit.v) {
      el("rect", { x: -21, y: -50, width: 42, height: 100, rx: 21, fill: "#ffd66e", opacity: 0.4 }, sheen);
      el("path", { d: "M-6 -40 V34 M8 -30 V42", stroke: "#e3a43a", "stroke-width": 3, "stroke-linecap": "round", opacity: 0.85 }, sheen);
    }
  }
}

export function drawBridge(g: Element, e: Edges, lit: boolean): void {
  const vert = e & 1 || e & 4;
  const inner = el("g", { transform: vert ? "" : "rotate(90)" }, g);
  el("rect", { x: -22, y: -50, width: 44, height: 100, fill: lit ? "#d99a2b" : "#7a4d2a" }, inner);
  for (let k = 0; k < 7; k++) {
    el("rect", { x: -20, y: -48 + k * 14, width: 40, height: 11, rx: 2, fill: lit ? "#ffe6a0" : k % 2 ? "#b88454" : "#c79563" }, inner);
  }
  el("rect", { x: -27, y: -46, width: 6, height: 92, rx: 3, fill: "#5c3a1f" }, inner);
  el("rect", { x: 21, y: -46, width: 6, height: 92, rx: 3, fill: "#5c3a1f" }, inner);
}

/**
 * A log floating east-west, bank to bank. Unlike the footbridge it is round: grain runs along it, with a cut end at each side
 * and no planks or rails. `lit` is a log Pip can reach, in the lit bridge's golds. Its own group, so it can drift on its own.
 */
export function drawLog(parent: Element, lit: boolean): SVGGElement {
  const g = el("g", { class: lit ? "log lit" : "log" }, parent) as SVGGElement;
  const edge = lit ? "#8c5f14" : "#3f2613";
  const grain = lit ? "#a8701a" : "#5c3a1f";
  el("ellipse", { cx: 0, cy: 16, rx: 48, ry: 9, fill: "#1f5a70", opacity: 0.35 }, g);
  el("rect", { x: -49, y: -20, width: 98, height: 40, rx: 14, fill: lit ? "#d99a2b" : "#84573a", stroke: edge, "stroke-width": 3 }, g);
  el("path", { d: "M-34 -11 H32", stroke: lit ? "#ffe6a0" : "#b98a60", "stroke-width": 7, "stroke-linecap": "round" }, g);
  el("path", { d: "M-32 1 H-6 M6 3 H30 M-22 11 H18", stroke: grain, "stroke-width": 2.6, "stroke-linecap": "round", fill: "none" }, g);
  el("ellipse", { cx: -10, cy: -3, rx: 5, ry: 3.4, fill: grain }, g);
  for (const cx of [-41, 41]) {
    el("ellipse", { cx, cy: 0, rx: 8, ry: 19, fill: lit ? "#ffe6a0" : "#dcb67e", stroke: edge, "stroke-width": 2.4 }, g);
    el("ellipse", { cx, cy: 0, rx: 3.6, ry: 10, fill: "none", stroke: grain, "stroke-width": 1.8 }, g);
  }
  return g;
}

/**
 * Where a log drifts to next: a faint dashed outline of a log with a small down arrow. When another log still lies in the
 * cell (`occupied`), only the arrow is drawn, on the clear water above that log.
 */
export function drawLogHint(parent: Element, occupied: boolean): void {
  const g = el("g", { class: "loghint" }, parent);
  if (!occupied)
    el("rect", { x: -40, y: -19, width: 80, height: 38, rx: 14, fill: "#fffaf0", "fill-opacity": 0.16, stroke: "#173f50", "stroke-width": 3, "stroke-dasharray": "9 7", opacity: 0.7 }, g);
  el(
    "path",
    {
      d: "M-5 -11 H5 V-1 H12 L0 11 L-12 -1 H-5 Z",
      transform: occupied ? "translate(0 -35) scale(.8)" : "",
      fill: "#fffaf0",
      stroke: "#173f50",
      "stroke-width": 2.6,
      "stroke-linejoin": "round",
    },
    g,
  );
}

/** Pip's spines: same seeded recipe as the proposal art, drawn once into #pipSpines. */
export function drawPipSpines(): void {
  const g = document.getElementById("pipSpines");
  if (!g) return;
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const cx = 170;
  const cy = 208;
  const rx = 112;
  const ry = 104;
  function layer(a0d: number, a1d: number, n: number, lmin: number, lmax: number, inset: number, fill: string, stroke: string, edge: string) {
    const a0 = (a0d * Math.PI) / 180;
    const a1 = (a1d * Math.PI) / 180;
    const pts: [number, number][] = [];
    for (let k = 0; k <= n; k++) {
      const a = a0 + ((a1 - a0) * k) / n;
      pts.push([cx + Math.cos(a) * (rx - inset), cy + Math.sin(a) * (ry - inset)]);
      if (k < n) {
        const am = a + ((a1 - a0) / n) * (0.5 + (rnd() - 0.5) * 0.3);
        const t = k / n;
        const taper = Math.sin(Math.PI * Math.min(1, Math.max(0, t * 1.1)));
        const L = lmin + (lmax - lmin) * taper * (0.8 + rnd() * 0.3);
        pts.push([cx + Math.cos(am) * (rx - inset + L), cy + Math.sin(am) * (ry - inset + L)]);
      }
    }
    el(
      "path",
      { d: "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L") + edge, fill, stroke, "stroke-width": 7, "stroke-linejoin": "round" },
      g!,
    );
  }
  layer(146, 340, 24, 16, 44, 0, "#4a2c19", "#4a2c19", " C 240 170, 196 186, 178 226 C 160 262, 118 280, 64 262 Z");
  layer(156, 330, 20, 12, 34, 10, "url(#spineGrad)", "#6e4628", " C 230 176, 194 192, 176 228 C 160 260, 122 274, 80 262 Z");
  layer(176, 318, 14, 8, 22, 30, "#9a6a41", "#9a6a41", " C 220 186, 190 200, 176 232 C 164 256, 132 266, 104 258 Z");
  el("path", { d: "M104 150 C 130 116, 170 104, 204 108", stroke: "#d6a06a", "stroke-width": 8, fill: "none", "stroke-linecap": "round", opacity: 0.45 }, g);
}

/** Autumn leaf colours for the wind marks (outlined in dark brown, so they read on grass, path and the pale wind band). */
export const LEAF_COLOURS = ["#c8642a", "#e0a030", "#a8452a"] as const;

/** One blown leaf, pointing up, about 22 units long, drawn at (x, y) turned `rot` degrees. Flat-shaded and softly outlined. */
export function drawLeaf(g: Element, x: number, y: number, rot: number, colour: string, scale = 1): void {
  const l = el("g", { transform: `translate(${x} ${y}) rotate(${rot}) scale(${scale})` }, g);
  el("path", { d: "M0 -11 C 8 -8 9 4 0 11 C -9 4 -8 -8 0 -11 Z", fill: colour, stroke: "#4a2c10", "stroke-width": 1.6, "stroke-linejoin": "round" }, l);
  el("path", { d: "M0 -7 V 9", stroke: "#4a2c10", "stroke-width": 1.2, "stroke-linecap": "round", opacity: 0.8 }, l);
}

/** The wind's direction arrow: a block arrow, white with a dark outline, centred at (x, y), pointing `rot` degrees clockwise from east. */
export function drawWindArrow(g: Element, x: number, y: number, rot: number): void {
  el(
    "path",
    {
      d: "M-22 -7 H 4 V -15 L 24 0 L 4 15 V 7 H -22 Z",
      transform: `translate(${x} ${y}) rotate(${rot})`,
      fill: "#fffaf0",
      stroke: "#2a2b1f",
      "stroke-width": 2.6,
      "stroke-linejoin": "round",
    },
    g,
  );
}
