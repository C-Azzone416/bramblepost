import { drawOrchardBlossom } from "../ui/spring-board-art";
import { el, seeded } from "../ui/svg";
import type { MapPalette } from "./look";

/** The hand-drawn ground plate for Thistledown. Geography follows the existing post road, not progress state. */
export function drawSpringAtlas(svg: SVGSVGElement, palette: MapPalette): void {
  const g = el("g", { class: "vmeadow-details flower", "data-atlas": "thaw", "aria-hidden": "true", "pointer-events": "none" }, svg);
  const region = (key: string) => el("g", { "data-tract": key }, g);
  const paint = (parent: Element, d: string, fill: string, opacity = 1) => el("path", { d, fill, opacity }, parent);
  const line = (parent: Element, d: string, stroke: string, width: number, opacity = 1) =>
    el("path", { d, fill: "none", stroke, "stroke-width": width, opacity, "stroke-linecap": "round", "stroke-linejoin": "round" }, parent);
  const r = seeded(152);
  const hill = region("rainwashed-ridge");
  const north = "M0 0 H1000 V86 Q884 47 808 110 T623 139 Q567 157 531 187 Q467 191 411 208 Q324 227 224 196 Q101 160 0 223Z";
  paint(hill, north, "#628c6c", .73);
  paint(hill, "M0 0 H1000 V30 Q878 6 822 63 T654 92 Q591 68 508 119 T293 140 Q157 84 0 152Z", "#55775e", .47);
  paint(hill, "M0 198 Q106 143 224 180 T410 192 Q469 178 517 173 L530 190 Q468 191 411 208 Q324 227 224 196 Q101 160 0 223Z", palette.patches[0], .7).classList.add("vmeadow-patch");
  for (const d of [
    "M-30 121 Q72 56 161 99 T327 126 Q384 113 427 108",
    "M-10 177 Q84 116 177 142 T359 167 Q429 159 464 149",
    "M462 104 Q536 53 623 65 T775 63 Q843 16 940 32",
    "M534 126 Q590 98 637 112 T769 105 Q829 55 934 58",
  ]) line(hill, d, "#d9e6ad", 3, .65);

  const orchard = region("hedge-and-orchard");
  paint(orchard, "M0 256 Q118 205 176 225 Q211 237 263 218 T366 244 Q412 258 444 243 Q463 234 464 253 Q457 299 471 338 Q421 322 372 303 T270 308 Q199 369 102 350 T0 386Z", "#6f9e75", .68);
  paint(orchard, "M0 288 Q98 247 187 278 T305 250 Q359 229 413 266 L401 317 Q340 293 294 320 Q166 365 90 326 T0 350Z", palette.patches[1], .78).classList.add("vmeadow-patch");
  line(orchard, "M-6 338 Q77 311 144 323 T259 319 Q307 301 343 298", "#527959", 10, .55);
  line(orchard, "M15 413 Q63 374 143 383 Q227 390 273 364", "#d4dfaa", 5, .8);
  const orchardTrees = [[265,235,1],[317,245,1.05],[369,250,.84],[133,259,.93],[79,276,.8],[122,298,.75],[272,404,.8],[321,424,.75]];
  for (const [i, [x, y, s]] of orchardTrees.entries()) {
    const t = el("g", { "data-orchard-tree": "", transform: `translate(${x} ${y}) scale(${i % 2 ? -s : s} ${s})` }, orchard);
    el("ellipse", { cx: 6, cy: 9, rx: 20, ry: 7, fill: "#688b66", opacity: .68 }, t);
    paint(t, "M-19-13Q-24-24-14-27Q-12-36-2-31Q5-37 11-30Q21-31 22-21Q28-14 18-10Q11-5 5-9Q-2-5-9-10Q-16-7-19-13Z", "#577c58");
    paint(t, "M-18-19Q-19-25-12-26Q-9-34-3-28Q4-34 10-28Q17-29 20-22Q11-18 5-22Q-6-16-18-19Z", "#8eac72");
    line(t, "M0 12Q3-5 0-20M1-5Q-4-13-11-18M0-12Q8-16 12-23M6-16L6-24", "#785446", 2.7);
    paint(t, "M3-13Q11-15 14-12Q10-8 3-13Z", "#c5d796");
    drawOrchardBlossom(t, 6, -24, .7, 17);
    drawOrchardBlossom(t, 14, -22, 1, -10);
  }

  const fen = region("willow-flood-meadow");
  paint(fen, "M1000 164 Q870 99 754 177 Q696 222 660 249 Q643 274 577 302 Q544 328 565 409 Q616 476 718 492 Q880 519 1000 469Z", "#7ba59a", .8);
  paint(fen, "M1000 235 Q898 160 791 207 T653 300 Q597 316 605 373 T717 446 Q845 483 1000 412Z", "#9abea4", .76);
  line(fen, "M1017 194 Q895 125 802 180 T697 239", "#bcd5a6", 5, .77);
  line(fen, "M982 466 Q893 501 783 470 T637 432", "#c9d9b0", 5, .66);
  for (const [x, y, s] of [[861,266,1],[969,307,1.15],[803,399,.87],[669,395,.86],[952,446,.94],[710,263,.74],[622,318,.71]]) {
    const t = el("g", { transform: `translate(${x} ${y}) scale(${s})` }, fen);
    el("ellipse", { cx: 4, cy: 16, rx: 25, ry: 8, fill: "#6b9582" }, t);
    line(t, "M0 18Q7 3 -1 -20 M0 2Q-9-7-15-13", "#765a48", 5);
    paint(t, "M2-42 Q-20-43-28-26Q-34-17-29 0Q-26 4-23-5Q-22 8-17 1Q-13-2-11-15Q-12 5-7 7Q-3 6-2-8Q5 11 9 4Q11 0 10-14Q15 6 20 2Q23-3 22-13Q28-3 31-12Q33-24 25-34Q17-43 2-42Z", "#608958");
    line(t, "M-23 -15 Q-21-30-8-33 M-10 -7 Q-10-24 0-31 M11 -7 Q12-23 6-33 M21 -8 Q23-20 16-29", "#afd094", 3, .83);
  }

  const beds = region("primrose-allotments");
  paint(beds, "M0 479 Q137 422 244 445 Q303 461 347 502 Q423 503 468 539 Q437 597 504 640 H0Z", "#c9d5a0", .89);
  paint(beds, "M0 515 Q108 445 212 474 Q260 495 315 490 L353 521 Q305 521 280 566 Q199 559 163 596 H0Z", "#e1daac", .94);
  // Hedges and damp soil taper into well-spaced beds, leaving a pale clearing around the first stop.
  for (const [x, y, angle] of [[193,458,11],[246,469,14],[300,485,17],[121,632,-12],[194,623,-7],[266,622,5],[334,630,9]]) {
    const plot = el("g", { transform: `translate(${x} ${y}) rotate(${angle})` }, beds);
    el("rect", { x: -23, y: -11, width: 46, height: 22, rx: 7, fill: "#9a7858" }, plot);
    line(plot, "M-16-5H15M-17 1H16M-15 7H14", "#c6a77b", 2);
    for (let i = 0; i < 6; i++) {
      const fx = -19 + i * 7, fy = i % 2 ? -4 : 4;
      paint(plot, `M${fx} ${fy}q-6-6 0-4q5-4 5 0Z`, "#71965b");
      if (i % 3 === 0) el("circle", { cx: fx, cy: fy - 4, r: 1.9, fill: "#fff1b5" }, plot);
    }
  }
  for (const [x, y, w] of [[45,575,64],[180,515,46],[320,555,53],[396,480,43],[704,551,62],[871,605,62]]) {
    line(beds, `M${x-w/2} ${y}q${w/2}-8 ${w} 0`, "#708c66", 4, .55);
    for (let k = 0; k < 8; k++) {
      const fx = x - w / 2 + r() * w, fy = y + r() * 16 - 13;
      line(beds, `M${fx} ${fy+5}v-5`, "#718a63", 1.5, .75);
      el("circle", { cx: fx, cy: fy, r: 2 + r() * 1.8, fill: r() < .25 ? "#eed2c3" : "#fff1b5" }, beds);
    }
  }

  const hollow = region("wet-loam-hollow");
  paint(hollow, "M1000 502 Q962 471 893 484 Q815 470 725 508 Q687 525 666 594 Q666 632 615 640 H1000Z", "#9eaa7a", .79);
  paint(hollow, "M1000 541 Q928 508 865 519 Q793 510 730 554 Q703 581 696 640 H1000Z", "#beb890", .77);
  line(hollow, "M956 510 Q893 484 833 507 Q760 507 727 549", "#757d5f", 4, .62);
  line(hollow, "M1022 618 Q954 568 904 580 T841 618", "#e2d2ab", 5, .78);
  for (const [x, y] of [[761,595],[900,548],[946,625],[653,611],[977,558]]) {
    paint(hollow, `M${x-18} ${y}q8-10 24-6q17 3 10 9q-14 7-34-3Z`, "#91afaa", .88);
    line(hollow, `M${x-10} ${y-2}q11-3 19 0`, "#e1eddb", 1.7, .86);
  }

  const rim = region("rough-paper");
  for (let i = 0; i < 100; i++) {
    const x = Math.round(r() * 1000), y = Math.round(r() * 640);
    line(rim, `M${x} ${y}q3 -2 ${3 + r() * 9} 0`, i % 2 ? "#e2e4bb" : "#557761", 1.6, .28);
  }
}

/** Spring creeks have their own banks and water surfaces, separate from the interactive postal road. */
export function drawSpringWaters(svg: SVGSVGElement): void {
  const g = el("g", { "data-water": "spring-thaw", "aria-hidden": "true", "pointer-events": "none" }, svg);
  const pond = "M402 535Q377 510 392 489Q409 465 445 474Q472 483 483 506Q492 521 480 535Q470 553 440 555Q416 555 402 535Z";
  const millrace = "M466 515 Q490 535 520 529";
  const rill = "M1007 178Q945 170 920 208T884 271Q856 297 806 291Q758 288 743 315Q728 353 678 364Q627 371 595 347Q552 312 518 310";
  for (const d of [millrace, rill]) {
    el("path", { d, fill: "none", stroke: "#648d7c", "stroke-width": 17, "stroke-linecap": "round" }, g);
    el("path", { d, fill: "none", stroke: "#8cbabc", "stroke-width": 11, "stroke-linecap": "round" }, g);
  }
  el("path", { d: pond, fill: "url(#vWater)", stroke: "#668f82", "stroke-width": 7 }, g);
  for (const d of ["M402 504q11-5 23-2", "M421 527q14-5 26-2", "M444 494q8-4 16-1", "M464 533q6-3 14-1", "M953 193q6 1 10-2", "M874 276q6-4 10-8", "M774 292q7-2 14 0", "M687 357q7-2 14-5", "M617 356q5 3 11 3"]) {
    el("path", { d, fill: "none", stroke: "#e4f3ef", "stroke-width": 2.1, "stroke-linecap": "round", opacity: .85 }, g);
  }
  // A wheel and sluice make the mill pond identifiable without text or an added stop.
  const mill = el("g", { transform: "translate(399 467)" }, g);
  el("path", { d: "M-23 29V6L-9-4 8 4V27Z", fill: "#e6cea5", stroke: "#806c53", "stroke-width": 2 }, mill);
  el("path", { d: "M-27 7 -9-9 13 4 10 9 -9-2 -25 12Z", fill: "#8c6259" }, mill);
  el("circle", { cx: 11, cy: 23, r: 12, fill: "#bb946a", stroke: "#755849", "stroke-width": 3 }, mill);
  el("path", { d: "M0 23h22M11 12v22M3 15l16 16M19 15 3 31", fill: "none", stroke: "#755849", "stroke-width": 2 }, mill);
  for (const [x, y] of [[405,528],[446,477],[477,511],[951,192],[793,297],[697,355],[631,361]]) {
    el("path", { d: `M${x-5} ${y}q0-5-3-10m9 10q0-7 1-13m3 12q0-4 4-8`, stroke: "#607956", "stroke-width": 2.2, fill: "none", "stroke-linecap": "round" }, g);
  }
}

/** Carry the postal trail over the two intersections with the east rill, without becoming a hit target. */
export function drawSpringFootbridges(svg: SVGSVGElement): void {
  const g = el("g", { "data-structures": "spring-rill-footbridges", "aria-hidden": "true", "pointer-events": "none" }, svg);
  // The bridge centers/angles follow the quadratic trail between slots 6 and 7.
  for (const [x, y, angle] of [[733, 333, -1], [612, 357, -20]]) {
    const b = el("g", { transform: `translate(${x} ${y}) rotate(${angle})` }, g);
    el("rect", { x: -17, y: -9, width: 34, height: 18, rx: 3, fill: "#dbb987", stroke: "#6f5440", "stroke-width": 2 }, b);
    el("path", { d: "M-10 -8v16m7 -16v16m7 -16v16m7 -16v16", fill: "none", stroke: "#a7805e", "stroke-width": 1.6 }, b);
    el("path", { d: "M-18-9H18M-18 9H18", fill: "none", stroke: "#6f5440", "stroke-width": 2.4, "stroke-linecap": "round" }, b);
  }
}
