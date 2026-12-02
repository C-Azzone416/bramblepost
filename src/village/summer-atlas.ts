import { el, seeded } from "../ui/svg";
import type { Mere } from "./data";

const decor = { "aria-hidden": "true", "pointer-events": "none" } as const;

function paint(parent: Element, d: string, fill: string, opacity = 1) {
  return el("path", { d, fill, opacity }, parent);
}

function ink(parent: Element, d: string, stroke: string, width: number, opacity = 1) {
  return el("path", { d, fill: "none", stroke, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round", opacity }, parent);
}

/** A mature, broad summer canopy with closed shade and a visible fork, not the spring orchard in a new hue. */
export function drawSummerCanopy(parent: Element, x: number, y: number, scale: number, index: number) {
  const g = el("g", { class: "vtree", "data-summer-canopy": "", transform: `translate(${x} ${y}) scale(${index % 2 ? -scale : scale} ${scale})`, ...decor }, parent);
  el("ellipse", { cx: 16, cy: 32, rx: 61, ry: 13, fill: "#555634", opacity: .32 }, g);
  paint(g, "M-8 34Q-3 20-5 8L-16-8-9-12 2 4Q7-2 12-13L18-12 7 10Q4 20 8 33Z", "#6d5039");
  ink(g, "M0 29Q-1 20 2 14", "#b18757", 2);
  paint(g, "M-49 0Q-56-11-45-20Q-45-32-29-35Q-19-48 0-42Q17-47 27-35Q46-34 50-21Q66-14 57-2Q54 8 42 9Q36 19 21 13Q10 21-3 15Q-14 19-26 12Q-41 16-49 0Z", "#465f3a");
  paint(g, "M-48-6Q-52-17-42-22Q-40-33-26-34Q-15-45 0-39Q16-44 27-32Q43-33 46-22Q61-16 56-7Q46-8 40-3Q33-11 19-5Q8-13-5-5Q-17-12-28-3Q-38-9-48-6Z", index % 3 === 0 ? "#76894a" : "#6f844a");
  paint(g, "M-35-25Q-23-35-11-31Q1-41 14-35Q25-35 28-30Q16-30 13-24Q1-27-8-21Q-22-29-35-25Z", "#a5a65b", .9);
  ink(g, "M-35-14Q-22-22-12-15M8-24Q19-29 29-22M28-12Q39-18 48-13", "#c6bd77", 2.3, .64);
  ink(g, "M-28 5Q-19 1-11 6M17 6Q27 1 35 5", "#35482e", 2, .7);
}

function drawField(parent: Element, x: number, y: number, angle: number, s: number, shade = false) {
  const g = el("g", { "data-stubble-field": "", transform: `translate(${x} ${y}) rotate(${angle}) scale(${s})` }, parent);
  paint(g, "M-93-3Q-71-65 28-61Q64-60 99-30Q108-12 90 13Q65 43 7 52Q-68 63-93-3Z", shade ? "#ad925a" : "#bd9656");
  paint(g, "M-85-8Q-60-62 30-56Q62-55 94-28Q99-8 81 12Q58 34 5 45Q-59 55-85-8Z", shade ? "#c9b36e" : "#e0bf7d");
  for (const d of [
    "M-64-22Q1-44 69-32", "M-75-8Q1-33 84-22", "M-70 5Q5-22 87-10",
    "M-62 17Q9-7 78 4", "M-46 27Q10 8 62 18", "M-25 35Q6 26 39 28",
  ]) ink(g, d, shade ? "#867242" : "#a27547", 2.3, .58);
}

function drawCottage(parent: Element, x: number, y: number, s: number, roof: string) {
  const g = el("g", { "data-shutter-cottage": "", transform: `translate(${x} ${y}) scale(${s})` }, parent);
  el("ellipse", { cx: 3, cy: 3, rx: 40, ry: 9, fill: "#67543d", opacity: .32 }, g);
  paint(g, "M-30-36L0-53 32-38 30 0H-28Z", "#dfc18b");
  paint(g, "M-28-46L0-63 36-45 38-31 0-49-35-30-35-41Z", roof);
  ink(g, "M-30-43L0-59 31-43M-24-35 0-47 25-35", "#e5b982", 2, .86);
  paint(g, "M-5 0V-17Q-5-24 2-25Q9-23 9-17V0Z", "#6d4e37");
  el("rect", { x: 14, y: -27, width: 12, height: 13, rx: 1, fill: "#6a7858" }, g);
  el("rect", { x: -23, y: -27, width: 12, height: 13, rx: 1, fill: "#6a7858" }, g);
  ink(g, "M-21-24h8M-21-20h8M16-24h8M16-20h8", "#d2c293", 1.2);
  ink(g, "M-31 0H32", "#8a6d45", 2.2);
}

function seedHeads(parent: Element, x: number, y: number, s: number, side: 1 | -1) {
  const g = el("g", { transform: `translate(${x} ${y}) scale(${side * s} ${s})`, "data-sunflower-stem": "" }, parent);
  // Side-on flower and a drooping rear petal; no circular tile/arrow silhouette.
  ink(g, "M0 1Q-3-17 2-31", "#596942", 3);
  paint(g, "M-1-9Q-11-17-11-11Q-10-7-1-7ZM0-17Q9-24 11-18Q10-14 0-15Z", "#708548");
  paint(g, "M1-30Q-2-37 4-36L10-40 9-35 16-37 12-32 16-30 8-29Q6-25 1-30Z", "#dfab49");
  ink(g, "M2-30Q6-27 9-30", "#875b35", 2.4);
}

/** Land is composed as a real circuit around the unchanged mere and postal lanes. */
export function drawSummerAtlas(svg: SVGSVGElement) {
  const g = el("g", { class: "vmeadow-details", "data-atlas": "hollowmere-heat", ...decor }, svg);
  const tract = (name: string) => el("g", { "data-tract": name }, g);

  const ridge = tract("north-straw-ridge");
  paint(ridge, "M0 0H1000V120Q903 154 808 108Q683 84 564 121T316 132Q191 111 94 157L0 172Z", "#c6a362");
  paint(ridge, "M0 0H1000V73Q916 105 816 74Q693 36 568 88Q465 129 357 93Q198 59 89 126L0 137Z", "#dcb87b");
  ink(ridge, "M-9 122Q120 38 279 76T488 89M588 68Q704 26 817 58T1001 62", "#efd398", 5, .87);
  drawField(ridge, 265, 58, -7, 1.16);
  drawField(ridge, 680, 114, 13, .7, true);

  const west = tract("west-orchard");
  paint(west, "M0 170Q70 109 134 142Q222 167 250 228Q200 252 172 299Q145 350 171 424Q126 453 75 431Q39 413 0 424Z", "#8c9658");
  paint(west, "M0 192Q66 137 128 168Q190 184 213 229Q166 265 138 310Q126 355 141 390Q70 417 0 388Z", "#a6a365");
  ink(west, "M-7 184Q64 132 120 150M-6 409Q65 386 110 404M163 181Q190 194 207 220", "#d5c981", 4, .75);
  for (const [i, [x, y, s]] of [[29,181,.59],[94,199,.61],[43,334,.68],[98,382,.54],[40,408,.56],[180,163,.51]].entries()) {
    drawSummerCanopy(west, x, y, s, i);
  }

  const east = tract("east-cut-fields");
  paint(east, "M640 182Q708 146 778 154Q858 151 903 208Q943 229 1000 213V539Q933 517 863 469Q796 456 752 413Q712 381 655 388Q610 312 640 182Z", "#b5ab67");
  paint(east, "M740 187Q829 159 879 204Q910 246 1000 232V319Q924 340 859 289Q791 261 732 277Z", "#c4b273", .9);
  drawField(east, 791, 350, 18, 1.32);
  drawField(east, 687, 429, -18, .82, true);
  drawField(east, 908, 431, 13, .62);
  for (const [x, y, s, side] of [[715,382,.76,1],[732,380,.63,-1],[754,385,.72,1],[914,468,.67,-1],[928,468,.8,1]] as const) {
    seedHeads(east, x, y, s, side);
  }
  drawCottage(east, 790, 422, .75, "#a2664b");
  drawCottage(east, 831, 447, .63, "#a18049");

  const south = tract("south-jetty-verge");
  paint(south, "M0 463Q116 411 203 456Q256 470 286 499Q336 515 390 499Q475 475 526 494Q610 523 694 480Q802 454 871 514Q930 558 1000 540V640H0Z", "#ccae73");
  paint(south, "M0 543Q87 533 143 492Q188 472 227 478Q290 508 318 547Q334 568 363 585Q238 620 160 605Q66 576 0 625Z", "#b5a56c");
  paint(south, "M591 608Q673 582 731 552Q813 523 864 550Q930 591 1000 563V640H577Z", "#d8b875");
  ink(south, "M0 596Q95 548 160 577M635 615Q730 567 794 563M897 588Q951 620 1001 593", "#f0cf91", 4, .82);
  drawCottage(south, 515, 619, .67, "#9f6347");
  drawCottage(south, 559, 632, .51, "#9c794a");

  const grain = tract("straw-paper-grain");
  const r = seeded(491);
  // Low-contrast ink hatching; no loose colored dots like pollen.
  for (let i = 0; i < 73; i++) {
    const x = (r() * 1000).toFixed(1), y = (r() * 640).toFixed(1);
    ink(grain, `M${x} ${y}q4-2 ${(4 + 10 * r()).toFixed(1)} 0`, i % 2 ? "#f9e6b3" : "#796641", 1.45, .3);
  }
}

function drawReedShelf(parent: Element, x: number, y: number, s: number) {
  const g = el("g", { "data-mere-reeds": "", transform: `translate(${x} ${y}) scale(${s})` }, parent);
  el("ellipse", { cx: 0, cy: 0, rx: 22, ry: 6, fill: "#6f7747", opacity: .72 }, g);
  paint(g, "M-15 3Q-18-20-30-37Q-11-25-9-5Q-10-39-21-52Q-2-44-1-10Q3-33 15-42Q7-23 9-6Q16-20 26-24Q19-8 18 1Z", "#636e40");
  paint(g, "M-8 1Q-15-16-24-23Q-9-21-6-8Q-3-20-3-32Q2-26 2-6Q8-16 13-18L8 0Z", "#a1a65c");
  ink(g, "M4 0Q4-23 7-42M12 0Q13-17 20-31", "#6c6039", 2);
  el("rect", { x: 5.1, y: -47, width: 4.3, height: 10, rx: 2.1, fill: "#745134" }, g);
  el("rect", { x: 17.8, y: -35, width: 4.3, height: 8, rx: 2.1, fill: "#745134", transform: "rotate(13 20 -31)" }, g);
}

/** Exact pond, jetty and boat positions come from the original map; only the painted surfaces change. */
export function drawSummerMere(svg: SVGSVGElement, m: Mere) {
  const g = el("g", { class: "vmere", "data-water": "hollowmere", ...decor }, svg);
  el("ellipse", { ...m.shore, fill: "#cabb76", stroke: "#9a9c64", "stroke-width": 3 }, g);
  el("ellipse", { ...m.deep, fill: "#83a083" }, g);
  el("ellipse", { ...m.water, fill: "#548883", "data-mere-water": "" }, g);
  paint(g, "M223 338Q258 408 350 423Q465 447 540 370Q539 404 493 431Q451 462 389 456Q315 456 273 434Q228 405 223 338Z", "#42756f", .84);
  paint(g, "M259 311Q313 261 405 269Q492 275 533 317Q478 283 401 284Q322 282 259 311Z", "#7eaaa0", .85);
  for (const [x, y, w] of m.ripples) {
    ink(g, `M${x} ${y}q${w / 2}-6 ${w} 0m12 4q6-1 13 0m-8 12q${w / 2}-3 ${w} 0`, "#c1d7b6", 2.1, .84);
  }
  for (const d of ["M239 369q18-4 35 1","M296 420q20 4 49 5","M456 324q24-6 51-6","M350 293q20-5 42-3","M494 407q20-4 31-13"]) {
    ink(g, d, "#c9dfc2", 1.65, .56);
  }
  for (const [i, [x, y]] of m.lilies.entries()) {
    paint(g, `M${x} ${y}l10-6q-14-6-23 3q-5 8 8 11q13 3 19-5Z`, i % 2 ? "#83955b" : "#6c8554").setAttribute("data-lily-pad", "");
  }
  const { x, y, w, h } = m.jetty;
  const jetty = el("g", { "data-mere-jetty": "", transform: `translate(${x} ${y})` }, g);
  el("rect", { x: 3, y: 3, width: w, height: h, rx: 3, fill: "#355850", opacity: .56 }, jetty);
  el("rect", { x: 0, y: 0, width: w, height: h, rx: 3, fill: "#d1a876", stroke: "#856443", "stroke-width": 2 }, jetty);
  for (let i = 8; i < h; i += 8) ink(jetty, `M1 ${i}h${w - 2}`, "#95704b", 1.4);
  ink(jetty, `M4 0v${h}M${w-4} 0v${h}`, "#edcd96", 2, .78);
  for (const [px, py] of [[1, 3], [w-1, 3], [1, h-5], [w-1, h-5]]) {
    el("rect", { x: px-2.6, y: py-4, width: 5.2, height: 8, rx: 1.2, fill: "#78563c" }, jetty);
  }
  const boat = el("g", { transform: `translate(${m.boat[0]} ${m.boat[1]}) rotate(-9)` }, g);
  paint(boat, "M-24 6Q-4 16 21 5L27-2-20-4Z", "#315c58", .57);
  paint(boat, "M-24 1Q-12-11 11-7L25-4Q16 8-6 10Q-20 10-24 1Z", "#ad5e4a");
  paint(boat, "M-19 0Q-11-8 11-5L19-3Q11 4-5 5Q-15 5-19 0Z", "#eece97");
  ink(boat, "M-9-4l2 8M4-5l2 8M-14 7l26-17", "#916a4a", 1.6);
  for (const [rx, ry, s] of [...m.reeds, [231,376,.63], [282,451,.75], [324,471,.76], [396,479,.72], [499,464,.64], [574,384,.81], [529,292,.68], [455,263,.62]]) {
    drawReedShelf(g, rx, ry, s);
  }
}

export function drawSummerSunflower(parent: Element, x: number, y: number, s: number, i: number) {
  seedHeads(parent, x, y, s, i % 2 ? -1 : 1);
}
