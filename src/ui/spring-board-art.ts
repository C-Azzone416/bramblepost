/** Thistledown as a set of painted wooden miniatures. Art only: all playable features
 * (paths, bridges, houses, selection and delivery badges) stay in the board renderer. */
import type { Board } from "../engine";
import { EDGE, MX, MY, T, TILT } from "./draw";
import { el } from "./svg";

type Mark = "primrose" | "reed" | "stone" | "fern" | "willow" | "pasture" | "hedge" | "brick" | "blossom" | "ridge";
interface SpringArt {
  mark: Mark;
  face: string;
  shade: string;
  dark: string;
  shore: string;
  water: string;
}
const ART: Readonly<Record<string, SpringArt>> = {
  primrose: { mark: "primrose", face: "#a3b978", shade: "#789359", dark: "#436546", shore: "#b3a375", water: "#648f99" },
  millpond: { mark: "reed", face: "#91ad86", shade: "#627e62", dark: "#3d6155", shore: "#a49c76", water: "#537d89" },
  footbridge: { mark: "stone", face: "#a8ba95", shade: "#788d72", dark: "#4a6555", shore: "#898d78", water: "#688e9c" },
  hollow: { mark: "fern", face: "#87a384", shade: "#55786a", dark: "#365949", shore: "#8d8766", water: "#436e78" },
  willow: { mark: "willow", face: "#98b68b", shade: "#669079", dark: "#41604c", shore: "#9a9777", water: "#507a83" },
  brook: { mark: "pasture", face: "#a5bd78", shade: "#779357", dark: "#49663b", shore: "#b1a479", water: "#5a8794" },
  latch: { mark: "hedge", face: "#94ae81", shade: "#60815e", dark: "#385943", shore: "#ae9c72", water: "#577d86" },
  pietin: { mark: "brick", face: "#b3b488", shade: "#888d60", dark: "#55583e", shore: "#a57f69", water: "#547984" },
  sealed: { mark: "blossom", face: "#abb987", shade: "#7f986f", dark: "#4b674f", shore: "#ac9876", water: "#5d8590" },
  lastround: { mark: "ridge", face: "#a7b994", shade: "#779486", dark: "#435f5c", shore: "#a69d80", water: "#526f83" },
};
export function springArtFor(id: string): SpringArt | undefined {
  return Object.hasOwn(ART, id) ? ART[id] : undefined;
}

function stroke(g: Element, d: string, colour: string, width: number, opacity = 1) {
  el("path", { d, fill: "none", stroke: colour, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round", opacity }, g);
}

/** Broad brushwork under the separate movable tiles, with reflecting shoreline seams. */
export function drawSpringBoardBase(svg: Element, board: Board, art: SpringArt) {
  const defs = svg.querySelector("defs")!;
  const w = board.w * T;
  const h = board.h * T * TILT;
  const x = MX - 12;
  const y = MY - 12;
  const base = el("g", { "data-spring-landscape": art.mark, "pointer-events": "none", "aria-hidden": "true" }, svg);
  const wash = el("linearGradient", { id: "springGround", x2: "20%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": art.face }, wash);
  el("stop", { offset: "100%", "stop-color": art.shade }, wash);
  el("rect", { x, y: y + EDGE, width: w + 24, height: h + 22, rx: 24, fill: "#584834" }, base);
  el("rect", { x, y: y + EDGE * .48, width: w + 24, height: h + 22, rx: 24, fill: art.dark }, base);
  el("rect", { x, y, width: w + 24, height: h + 22, rx: 24, fill: "url(#springGround)", stroke: art.dark, "stroke-width": 1.6 }, base);
  stroke(base, `M${x + 25} ${y + 4} h${w - 26} M${x + 25} ${y + h + 29} q${w / 2} 2 ${w - 26} 0`, art.face, 2, .65);
  const water = el("linearGradient", { id: "springWater", x2: "75%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#a2c2bd" }, water);
  el("stop", { offset: "100%", "stop-color": art.water }, water);
  const trees = el("linearGradient", { id: "springCanopy", x2: "10%", y2: "100%" }, defs);
  el("stop", { offset: "0%", "stop-color": art.face }, trees);
  el("stop", { offset: "100%", "stop-color": art.dark }, trees);
}

export function drawSpringGround(g: Element, art: SpringArt, fixed: boolean, alt: boolean) {
  el("rect", { x: -47, y: -44, width: 94, height: 94, rx: 12, fill: art.dark }, g);
  el("rect", { x: -47, y: -46, width: 94, height: 91, rx: 12, fill: alt ? art.shade : "url(#springGround)", stroke: art.dark, "stroke-width": fixed ? 1 : 2 }, g);
  // Highlights are short and broken rather than a second route edge.
  stroke(g, "M-40 -35 Q-39 -42 -30 -42 H-15 M21 -42 H35", "#edeac4", 2, .55);
  el("path", { d: "M-43 27 Q-17 20 7 31 T44 26 L44 36 Q42 44 34 44 H-35 Q-44 43 -44 36Z", fill: art.shade, opacity: .56 }, g);
}

/** Ground motifs live entirely outside the full-width path sockets. Nothing pale joins grid edges. */
export function drawSpringVerge(g: Element, art: SpringArt, seed: number, fixed: boolean) {
  const x = seed % 2 ? 31 : -31;
  const y = seed % 3 ? 31 : -31;
  const patch = el("g", { transform: `translate(${x} ${y})`, opacity: fixed ? 1 : .82 }, g);
  const d = art.dark;
  const line = (path: string, color = d, width = 2.2) => stroke(patch, path, color, width);
  const dot = (cx: number, cy: number, r: number, fill: string) => el("circle", { cx, cy, r, fill }, patch);
  if (art.mark === "primrose" || art.mark === "blossom") {
    // A few rooted verge plants, not repeated bright flecks under every tree.
    if (seed % 5 !== 0) return;
    line("M-4 9Q-2 1-6-4M2 9Q1 1 6-6", "#526f47", 2.1);
    el("path", { d: "M-4 6Q-13 5-11 0Q-6 0-4 6ZM1 5Q9 1 10 6Q5 9 1 5Z", fill: "#94aa68" }, patch);
    if (art.mark === "primrose") {
      drawOrchardBlossom(patch, -6, -4, .62, 14, true);
      drawOrchardBlossom(patch, 6, -6, .82, -10, true);
    }
  } else if (art.mark === "reed" || art.mark === "willow") {
    line("M-8 9 Q-6 -6 -12 -8 M0 10 Q4 -6 4 -12 M6 8 Q8 0 12 -7");
    line("M-13 -8 l-1 -4 M4 -12 l1 -3 M12 -7 l1 -3", "#8c684c", 3.6);
  } else if (art.mark === "fern") {
    line("M-3 11 Q-3 -3 5 -12 M-3 3 l-8 -5 M-3 3 l10 -3 M0 -3 l-6 -5 M0 -3 l9 -3", "#2f6149", 2.4);
  } else if (art.mark === "hedge") {
    for (const [cx, cy, r] of [[-8, 3, 5], [-2, -3, 6], [6, 2, 6], [11, -3, 4]]) dot(cx, cy, r, "#456d55");
    dot(-3, -4, 1.6, "#d4ded0"); dot(10, -4, 1.5, "#d4ded0");
  } else if (art.mark === "pasture" || art.mark === "ridge") {
    line("M-12 -2 q9 -5 19 -2 M-9 4 q10 -3 21 0 M-8 9 q6 -2 12 0", art.mark === "ridge" ? "#547773" : "#668044", 2.5);
  } else if (art.mark === "brick") {
    for (const [a, b] of [[-11, -5], [0, -5], [-6, 1], [5, 1]]) el("rect", { x: a, y: b, width: 10, height: 5, rx: 1.4, fill: "#9d7056", stroke: "#755744", "stroke-width": .7 }, patch);
  } else {
    el("path", { d: "M-12 3 -8 -4 0 -3 2 3 -2 7 -11 7Z M2 0 9 -3 13 0 12 5 5 6Z", fill: "#d4ccad", stroke: d, "stroke-width": 1.4 }, patch);
  }
}

/** Reed banks only where the engine says the water meets land. No bank ever masquerades as a crossing. */
export function drawSpringWater(g: Element, board: Board, i: number, art: SpringArt) {
  el("rect", { x: -50, y: -50, width: 100, height: 100, fill: "url(#springWater)" }, g);
  const x = i % board.w;
  const wet = (j: number) => ["water", "bridge", "ice"].some((k) => board.kind[j] === k);
  const banks = [x === 0 || !wet(i - 1), x === board.w - 1 || !wet(i + 1), i < board.w || !wet(i - board.w), i >= board.w * (board.h - 1) || !wet(i + board.w)];
  const pos = [-90, 90, 0, 180];
  banks.forEach((edge, j) => {
    if (!edge) return;
    const bank = el("g", { transform: `rotate(${pos[j]})` }, g);
    el("path", { d: "M-50 -50H50V-39Q30 -34 10 -40T-30 -39L-50 -36Z", fill: art.shore }, bank);
    stroke(bank, "M-40 -44 Q-17 -40 0 -44 T38 -43", art.dark, 2, .72);
  });
  stroke(g, "M-30 -18 q8 -4 16 0 t16 0 M-6 15 q8 -4 16 0 t16 0 M-22 29 q5 -3 10 0", "#e4f0e9", 2.6, .86);
  if (board.kind[i] !== "bridge" && (i % 3 === 0 || art.mark === "reed")) {
    el("ellipse", { cx: 29, cy: -18, rx: 9, ry: 6, fill: "#507950" }, g);
    stroke(g, "M29 -18 l7 -3", "#9fb899", 1.4);
  }
}

/** One inked five-petal bloom, with a warm center that holds at small map scales. */
export function drawOrchardBlossom(parent: Element, x: number, y: number, size: number, rotation: number, primrose = false) {
  const flower = el("g", { [primrose ? "data-verge-primrose" : "data-orchard-blossom"]: "", transform: `translate(${x} ${y}) rotate(${rotation}) scale(${size})` }, parent);
  el("path", {
    d: "M0 -2.8C-3 -8 3 -8 2.7 -2C8 -4 9 2 3.4 2.5C6 7 0 9 -1 3.5C-5 7 -9 2 -3.5 0.6C-8 -3 -4 -7 0 -2.8Z",
    fill: primrose ? "#f7e4a0" : "#f3d1c6", stroke: primrose ? "#896b43" : "#9e6563", "stroke-width": 1, "stroke-linejoin": "round",
  }, flower);
  el("circle", { cx: 0, cy: .2, r: 1.75, fill: "#d7a264" }, flower);
}

/** Sparse fresh leafing, not the generic high-summer oak. All branches terminate inside
 * the rooted tile, below the house/badge layers and clear of neighboring sockets. */
export function drawSpringTree(g: Element, x: number, y: number, art: SpringArt, i: number) {
  const t = el("g", { transform: `translate(${x} ${y})`, "pointer-events": "none" }, g);
  el("ellipse", { cx: 4, cy: -1, rx: 26, ry: 7, fill: art.dark, opacity: .3 }, t);
  if (art.mark === "hedge") {
    el("path", { d: "M-30 0V-15q3 -13 14 -10q6 -15 16 -7q11 -9 19 4q11 -1 13 13V0Z", fill: "url(#springCanopy)", stroke: art.dark, "stroke-width": 2 }, t);
    stroke(t, "M-22 -16q9 -10 15 -7m11 -4q11 -6 17 6", art.face, 2, .85);
    return;
  }
  const willow = art.mark === "willow";
  const bloom = art.mark === "blossom";
  const low = art.mark === "ridge" || art.mark === "pasture";
  const rise = low ? 43 : 56;
  const lean = i % 2 ? 1 : -1;
  const crown = el("g", { transform: `scale(${lean} 1)` }, t);
  stroke(crown, `M0 1 Q4 -19 -2 -${rise} M2 -18 Q-13 -30 -22 -34 M0 -27 Q12 -34 23 -42`, "#68523d", 5);
  stroke(crown, "M-2 -4 Q-2 -15 -1 -23", "#a88a67", 1.5);
  if (willow) {
    for (const [x0, h] of [[-20, 39], [-8, 48], [7, 50], [20, 41]]) {
      stroke(crown, `M-2 -48 Q${x0} -${h + 19} ${x0} -17`, "#678d65", 6.5, .85);
      stroke(crown, `M-3 -48 Q${x0 + 2} -${h + 14} ${x0 + 2} -23`, "#bdd0a4", 2, .8);
    }
    return;
  }
  const clusters = low ? [[-14, -34, 15], [2, -42, 18], [16, -36, 12]] : [[-19, -39, 15], [-5, -54, 16], [11, -50, 15], [21, -42, 12]];
  for (const [cx, cy, r] of clusters) {
    el("ellipse", { cx, cy, rx: r, ry: r * .71, fill: "url(#springCanopy)", stroke: art.dark, "stroke-width": 1.4 }, crown);
    stroke(crown, `M${cx - r * .55} ${cy} q${r * .5} -${r * .65} ${r * 1.1} -${r * .3}`, art.face, 2.3, .85);
  }
  if ((bloom || art.mark === "primrose") && i % 5 !== 1) {
    // A single flowering twig per tree. The twig ends below each bloom.
    const sprays = [
      { d: "M-4 -31Q-10 -38 -16 -46M-14 -43L-22 -44", big: [-16, -47], small: [-23, -44], leaf: "M-9-38Q-17-40-16-34Q-12-34-9-38Z" },
      { d: "M1 -31Q5 -42 14 -47M8 -43L5 -51", big: [15, -48], small: [5, -52], leaf: "M6-39Q16-41 15-35Q10-34 6-39Z" },
    ];
    const { d, big, small, leaf } = sprays[Math.floor(i / 2) % sprays.length];
    stroke(crown, d, "#785644", 2);
    el("path", { d: leaf, fill: "#cfdaa1", stroke: art.dark, "stroke-width": 1 }, crown);
    drawOrchardBlossom(crown, small[0], small[1], .68, -19);
    drawOrchardBlossom(crown, big[0], big[1], 1.09, 13);
  }
}

/** A route's landmark is keyed to a fixed cell, never painted over an interactive tile.
 * The guard prevents a future puzzle edit from accidentally putting art on a path. */
export function drawSpringLandmark(g: Element, art: SpringArt, i: number, w: number) {
  if (i % w !== 0 && i % w !== w - 1 && i >= w) return;
  const anchor = el("g", { transform: i % 2 ? "translate(29 -25)" : "translate(-29 -25)" }, g);
  const { mark, dark } = art;
  if (mark === "reed" || mark === "pasture") {
    el("ellipse", { cx: 0, cy: -1, rx: 14, ry: 10, fill: "#678f93", stroke: dark, "stroke-width": 1.6 }, anchor);
    stroke(anchor, "M-7 -3 Q-1 -7 6 -3 M-1 2 Q5 -2 10 1", "#d9e8d6", 2.2);
  } else if (mark === "stone" || mark === "ridge" || mark === "brick") {
    for (const [x, top] of [[-11, -6], [0, -9], [11, -6]]) {
      el("path", { d: `M${x - 5} 4 v${top - 4} l5 -3 l5 3 v${4 - top}z`, fill: mark === "brick" ? "#b3866a" : "#a4aa96", stroke: dark, "stroke-width": 1.4 }, anchor);
      stroke(anchor, `M${x - 2} ${top}h4`, "#e4d6ab", 1.2, .9);
    }
  } else if (mark === "fern" || mark === "willow") {
    el("path", { d: "M-15 4Q-7 -14 0 -7Q10 -18 14 4Q1 10 -15 4Z", fill: dark, opacity: .72 }, anchor);
    stroke(anchor, "M-11 0q6 -9 11 -4m3 2q4 -7 7 -4", "#bcc7a3", 1.8);
  } else {
    stroke(anchor, "M-13 -4h26M-13 3h26M-12 -8v14M0 -8v14M12 -8v14", mark === "hedge" ? "#7d6049" : "#ddcaa4", 2.4);
  }
}
