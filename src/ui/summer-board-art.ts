/** Hollowmere's toasted wood, cut reeds and full canopies. Decoration never
 * provides a route socket, an interaction target, or a sunflower lookalike. */
import type { Board } from "../engine";
import { EDGE, MX, MY, T, TILT } from "./draw";
import { el } from "./svg";

const profiles = {
  "summer-1":  ["gate",       "#b9a064", "#9f874f", "#527368"],
  "summer-2":  ["reedwalk",   "#ac975e", "#8d8050", "#4c756a"],
  "summer-3":  ["twofields",  "#bea063", "#939054", "#557569"],
  "summer-4":  ["bakery",     "#b49868", "#a1835b", "#49746e"],
  "summer-5":  ["footbridge", "#a99b64", "#8d855a", "#3d706a"],
  "summer-6":  ["shutter",    "#b4a26c", "#928659", "#4e776d"],
  "summer-7":  ["orchard",    "#ae9a61", "#8a8c55", "#51756a"],
  "summer-8":  ["fieldloop",  "#b69d65", "#a08a58", "#48746c"],
  "summer-9":  ["reedbridge", "#aa995f", "#8c8053", "#35685f"],
  "summer-10": ["meresend",   "#ab956b", "#928263", "#345f60"],
} as const;
type Art = (typeof profiles)[keyof typeof profiles];
type Mark = Art[0];
const INK = "#53462e";
export const SUMMER_SHORE = "#bda874";

export function summerArtFor(id: string): Art | undefined {
  return Object.hasOwn(profiles, id) ? profiles[id as keyof typeof profiles] : undefined;
}

function stroke(g: Element, d: string, color: string, width = 2, opacity = 1) {
  el("path", { d, fill: "none", stroke: color, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round", opacity }, g);
}

export function drawSummerBoardBase(svg: Element, board: Board, [mark, straw, shade, water]: Art) {
  const defs = svg.querySelector("defs")!;
  function gradient(id: string, top: string, bottom: string) {
    const g = el("linearGradient", { id, x2: "18%", y2: "100%" }, defs);
    el("stop", { offset: "0%", "stop-color": top }, g);
    el("stop", { offset: "100%", "stop-color": bottom }, g);
  }
  gradient("summerStraw", straw, shade);
  gradient("summerMere", water, "#274e4e");
  gradient("summerOak", "#8a9050", "#3e573c");
  gradient("summerOakShade", "#6d7943", "#354f3a");
  const art = el("g", { "data-summer-landscape": mark, "aria-hidden": "true", "pointer-events": "none" }, svg);
  const x = MX - 12, y = MY - 12;
  const w = board.w * T + 24, h = board.h * T * TILT + 22;
  el("rect", { x, y: y + EDGE, width: w, height: h, rx: 24, fill: "#503d2b" }, art);
  el("rect", { x, y: y + EDGE * .48, width: w, height: h, rx: 24, fill: "#896344" }, art);
  el("rect", { x, y, width: w, height: h, rx: 24, fill: "url(#summerStraw)", stroke: INK, "stroke-width": 2 }, art);
  stroke(art, `M${x+32} ${y+h+5}q${w/2-32} 5 ${w-64} 0 M${x+47} ${y+h+11}q${w/2-47} 4 ${w-94} 0`, "#d3b777", 2, .64);
}

export function drawSummerGround(g: Element, [mark, straw, shade]: Art, seed: number, fixed: boolean, alt: boolean) {
  const root = el("g", { "data-summer-ground": mark, "aria-hidden": "true", "pointer-events": "none" }, g);
  el("rect", { x: -47, y: -44, width: 94, height: 94, rx: 12, fill: INK }, root);
  el("rect", { x: -47, y: -46, width: 94, height: 91, rx: 12, fill: alt ? shade : "url(#summerStraw)", stroke: INK, "stroke-width": fixed ? 1 : 2 }, root);
  stroke(root, "M-41 -32Q-40 -41 -30 -42H-14 M21 -42h13", "#ecd096", 2, .66);
  // Broad field edges plus occasional rooted stubble, all tucked clear of route sockets.
  el("path", { d: "M-43 30Q-21 18-23 41L-30 44H-37Q-43 42-43 36Z M24-40H35Q43-40 43-34V-22Q28-25 24-40Z", fill: alt ? straw : shade, opacity: .65 }, root);
  if (seed % 3 !== 1 || fixed) {
    const patch = el("g", { transform: `translate(${seed % 2 ? -33 : 33} ${seed % 4 < 2 ? 34 : -30})` }, root);
    stroke(patch, "M-5 5Q-5-1-9-5M0 6Q2-2 1-7M5 5Q7 1 10-2", "#6c623a", 1.8);
  }
}

/** A planted bed stays a bed, not a second turner or a path socket. */
export function drawSummerBed(g: Element) {
  const bed = el("g", { "data-summer-bed": "", "aria-hidden": "true", "pointer-events": "none" }, g);
  el("rect", { x: -32, y: -27, width: 64, height: 54, rx: 10, fill: "#735438", stroke: INK, "stroke-width": 2 }, bed);
  el("rect", { x: -27, y: -22, width: 54, height: 44, rx: 7, fill: "#926b44", stroke: "#d0ad73", "stroke-width": 2 }, bed);
  for (const x of [-18, -6, 6, 18]) {
    for (const y of [-10, 8]) {
      const plant = el("g", { transform: `translate(${x} ${y})` }, bed);
      el("path", { d: "M0 6Q-9 1-5-5Q-1-4 0 1Q3-8 7-6Q8 0 0 6Z", fill: "#889353", stroke: "#4e593a", "stroke-width": 1.2 }, plant);
      stroke(plant, "M0 5l2-6", "#bdba72", 1.2);
    }
  }
}

function reeds(g: Element, color = "#56683d") {
  stroke(g, "M-13 4Q-16-3-20-10M-7 4Q-6-6-10-15M0 4Q2-8 0-20M6 4Q9-5 12-13M12 5Q13-3 18-7", color, 2.4);
  stroke(g, "M-10-16l-1-4M0-21v-5M12-14l2-4", "#7e5439", 3.5);
  stroke(g, "M-18 6q18 3 34 0", "#786343", 1.8, .85);
}

export function drawSummerWater(g: Element, board: Board, i: number, [mark]: Art) {
  const root = el("g", { "data-summer-water": mark, "aria-hidden": "true", "pointer-events": "none" }, g);
  el("rect", { x: -50, y: -50, width: 100, height: 100, fill: "url(#summerMere)" }, root);
  const x = i % board.w;
  const wet = (j: number) => ["water", "bridge", "ice"].includes(board.kind[j]);
  const edges = [
    [x === 0 || !wet(i - 1), -90],
    [x === board.w - 1 || !wet(i + 1), 90],
    [i < board.w || !wet(i - board.w), 0],
    [i >= board.w * (board.h - 1) || !wet(i + board.w), 180],
  ] as const;
  edges.forEach(([exposed, angle], j) => {
    if (!exposed) return;
    const bank = el("g", { transform: `rotate(${angle})` }, root);
    el("path", { d: "M-50-50H50V-40Q30-31 9-39T-27-38L-50-42Z", fill: "#998864" }, bank);
    stroke(bank, "M-41-41Q-26-35-11-40T17-38T40-42", "#d4b982", 2.5);
    // Keep bridge hardware, crossing approach and gold path signal entirely unobstructed.
    if (board.kind[i] !== "bridge" && ((i + j) % 2 === 0 || mark === "reedbridge")) {
      const r = el("g", { transform: `translate(${i % 2 ? 24 : -24} -39) rotate(180) scale(${mark === "reedbridge" ? .97 : .72})` }, bank);
      reeds(r, "#879568");
    }
  });
  stroke(root, "M-27-17q9-3 17 0m13 1q7-3 17-1M-17 19q11-4 23-1m8-2 10-1", "#c4d8bc", 2.1, .75);
}

function motif(g: Element, mark: Mark) {
  const path = (d: string, fill: string) => el("path", { d, fill, stroke: INK, "stroke-linejoin": "round", "stroke-width": 1.5 }, g);
  switch (mark) {
    case "gate":
      stroke(g, "M-17-11v16m34-16v16M-16-7h32m-32 7h32m-29-7 24 7", "#765037", 3.4);
      break;
    case "reedwalk": reeds(g); break;
    case "twofields":
      for (const k of [-16, -9, 6, 13, 19]) stroke(g, `M${k} 5q2-4-1-${k < 0 ? 12 : 17}`, k < 0 ? "#77623a" : "#59623c", 2.5);
      break;
    case "bakery":
      path("M-16-12h32l5 9H-21Z", "#ac7051");
      stroke(g, "M-10-11l-2 7m13-7v7m9-7 3 7", "#e5c38b", 2.7);
      path("M-12 0h9q2 9-4.5 9Q-14 8-12 0Zm15 0h12q3 9-6 10Q1 9 3 0Z", "#aa7853");
      break;
    case "footbridge":
      // A close-cut reed bank and two weathered piles; never span the board's water.
      path("M-13 7l2-16 6 1 1 15Zm14 0 1-18 7 1 1 17Z", "#976f4d");
      stroke(g, "M-17 8q9 4 30 1m-23-12 2 2m12-4 2 3", "#d0b382", 1.9);
      break;
    case "shutter":
      path("M-16-13h32v21h-32Z", "#997157");
      path("M-13-10h10v15h-10ZM3-10h10v15H3Z", "#7b8454");
      stroke(g, "M-11-6h6m-6 5h6m10-5h6m-6 5h6", "#ccaf85", 1.7);
      break;
    case "orchard":
      path("M-19 6Q-19-3-13-4Q-15-11-6-10Q-3-18 4-12Q12-13 13-5Q21-4 21 6Z", "#566944");
      stroke(g, "M-14 3q3-6 8-4m1-4q5-3 10 0m3 5q5-3 9 2", "#adb074", 1.9);
      break;
    case "fieldloop":
      path("M-21 6l4-9 10-2 7 3 9-4 10 4 2 8Z", "#9d8d68");
      stroke(g, "M-11-2l-2 8M1-1l2 7m7-9 2 9", "#6f6349", 1.6);
      break;
    case "reedbridge":
      reeds(g, "#465f3e");
      stroke(g, "M-18 10q14-3 35 0", "#d6bf89", 2.4);
      break;
    case "meresend":
      path("M-18-3l8-5 26 0 3 9h-37ZM-13 6l2-5m23 0 2 5", "#856143");
      stroke(g, "M-10-4h23m-26 2h28m-31 1h32 M-18 10q7-3 15 0m9-1q6-3 12 0", "#c5bb92", 1.65);
      break;
  }
}

export function drawSummerTree(g: Element, x: number, y: number, [mark]: Art, i: number, w: number, h: number) {
  const tree = el("g", { transform: `translate(${x} ${y})`, "data-summer-tree": mark, "aria-hidden": "true", "pointer-events": "none" }, g);
  const edge = i % w === 0 || i % w === w - 1 || i < w || i >= (h - 1) * w;
  const variant = (i * 37 + mark.length * 5) % 11;
  const coast = mark === "reedwalk" || mark === "reedbridge" || mark === "footbridge" || mark === "meresend";
  el("ellipse", { cx: 0, cy: 0, rx: 26, ry: 7, fill: "#584e31", opacity: .38 }, tree);
  if (variant <= 3 && edge) {
    const prop = el("g", { "data-summer-motif": mark, transform: "translate(0 -7) scale(1.6)" }, tree);
    motif(prop, mark);
    return;
  }
  if (coast && (variant <= 4 || (variant === 8 && edge))) {
    const r = el("g", { transform: "translate(0 -4) scale(1.38)" }, tree);
    reeds(r);
    return;
  }
  // Low interior crowns cannot hang into sockets above. Border canopies
  // stay narrowly inside their own columns, under delivery badges.
  const shape = el("g", { transform: `scale(${(variant % 2 ? -1 : 1) * (.83 + (variant % 4) * .057)} ${edge ? .86 + (variant % 3) * .05 : .73})` }, tree);
  stroke(shape, "M0 0Q-3-18 0-39m-1 19 14-12m-15 10-12-12", "#725536", 7.5);
  stroke(shape, "M2-4Q0-18 3-31", "#b38c60", 1.8, .8);
  el("path", { d: "M-29-30C-38-38-31-49-24-50C-24-58-14-64-7-59C-1-68 13-66 18-59C27-60 34-51 32-45C39-37 30-28 22-29C18-22 7-22 2-26C-8-22-16-23-19-27C-24-26-27-27-29-30Z", fill: variant % 3 ? "url(#summerOak)" : "url(#summerOakShade)", stroke: "#405338", "stroke-width": 2 }, shape);
  stroke(shape, "M-26-43q4-8 12-7m1-3q8-8 17-4m6-1q8 0 13 7M-16-33q7-6 15-3m8-1q9-5 16 0", "#b0ad6c", 2.35, .70);
}
