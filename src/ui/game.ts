/**
 * The playable page: route list, game state and moves. The board view is in board.ts, the satchel
 * panel in satchel.ts and the finish / out-of-tea cards in finish.ts.
 * All rules come from src/engine; the ui files only draw and handle input.
 */
import {
  applyUnchecked,
  gustMove,
  slide,
  step,
  SUN,
  deliverChain,
  LOW_TEA_WARNING,
  legal,
  orderProblem,
  outOfTea,
  parse,
  teapot,
  type Board,
  type Delivery,
  type Move,
} from "../engine";
import type { Route } from "../levels";
import { NEIGHBOURHOODS, type Neighbourhood } from "../village/data";

import { PARCELS } from "./cast";
import { LOG_SETTLE_MS, createBoard, type Anim } from "./board";
import { T } from "./draw";
import { createFinish } from "./finish";
import { loadSave, refreshSave, type SaveData } from "./save";
import { claimRound, clearFinished, clearRound, loadRound, newRound, saveRound, snapshot, type RoundOwner, type RoundState, type Snapshot } from "./round";
import { createSatchel, houseOf } from "./satchel";
import { reducedMotion } from "./motion";
import { armSound, kettle, pluck } from "./sound";
import { $, icon, starRow } from "./svg";

/** Label a route using its position in its village, or its position in the route list. */
export function routeLabel(id: string, index: number, villages: Neighbourhood[] = NEIGHBOURHOODS): string {
  const village = villages.find((v) => v.routes.includes(id));
  if (!village) return `Route ${index + 1}`;
  const season = village.season[0].toUpperCase() + village.season.slice(1);
  return `${season} · Route ${village.routes.indexOf(id) + 1}`;
}

export type Phase = "sort" | "play" | "done" | "dry";

export interface GameState extends RoundState {
  li: number;
  L: Route;
  P: Board;
  /** Current cell values (edges or BED). */
  v: number[];
  /** Which original tile sits in each cell, so artwork travels with a slide. */
  ids: number[];
  order: number[];
  /** Position in `order` of the next parcel to deliver. */
  next: number;
  /** Building Pip is standing at. */
  at: string;
  moves: number;
  /** Parcel index -> move number it was delivered on. */
  got: Record<number, number>;
  hist: Snapshot[];
  phase: Phase;
  /** Keyboard / last-tapped cell, -1 for none. */
  sel: number;
  /** True while resolving the move, including gusts and the entire delivery chain. */
  busy: boolean;
}

export interface GameApi {
  readonly G: GameState | null;
  /**
   * Direct jump for the campaign map and development tools; other player entry points gate before calling.
   * Carries on with this route's half-played save when there is one (#207).
   */
  openLevel(i: number, keepScroll?: boolean): void;
  showHelp(): void;
  tryMove(m: Move): void;
  undo(): void;
  restart(): void;
  readonly routes: Route[];
  /** Drop the in-memory bests after a reset, so the next finish does not write the old ones back. */
  forgetProgress(): void;
  /** Re-read the bests from storage (after a reset that only half worked), so memory matches what survived. */
  reloadProgress(): void;
  /** Synchronize a returning tab and cancel a round invalidated by reset. */
  syncProgress(cleared?: boolean): "reset" | "changed" | "unchanged";
  /** Permanently release this game and cancel its route, including any pending completion. */
  dispose(): void;
}

/** What a finished route came to, for anything that plays after it (the door scene). */
export interface RouteResult {
  route: Route;
  /** Position in the route list. */
  index: number;
  stars: number;
  moves: number;
  /** A timed parcel (the pie) arrived late. */
  coldPie: boolean;
  /** No finish was saved for this route before, so its stamp is new on the village map. */
  firstFinish: boolean;
}

/**
 * Runs when a route is finished, before the Route complete card. Call `onContinue` once to show
 * the card (with Next route, Play again and All routes). It may return a cancel function: the game
 * calls it if the player leaves or replays the route before then, so nothing is left open.
 */
export type AfterRoute = (result: RouteResult, onContinue: () => void) => void | (() => void);

export interface GameOptions {
  /** Called when the player leaves a route ("Routes" button, "All routes" on a card). Without it, the route list shows. */
  onLeave?: () => void;
  /** Campaign navigation guard for Help cards and Next route. */
  canPlay?(route: string, best: SaveData["best"]): boolean;
  /** Plays after a finished route, before the Route complete card (the door scene). */
  afterRoute?: AfterRoute;
}

export function startGame(routes: Route[], opts: GameOptions = {}): GameApi {
  let G: GameState | null = null;
  let disposed = false;
  const save: SaveData = loadSave();

  /** The current game. Only called where a route is open. */
  const g = (): GameState => G!;

  /* ---------- route select ---------- */
  function canPlay(i: number): boolean {
    const route = routes[i];
    return !!route && (opts.canPlay?.(route.id, save.best) ?? true);
  }

  function renderRoutes() {
    const list = $("routeList");
    list.innerHTML = "";
    routes.forEach((L, i) => {
      if (!canPlay(i)) return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "rcard" + (L.sunday ? " sunday" : "");
      const best = save.best[L.id];
      const P = parse(L);
      const icons = L.parcels
        .map((p) => {
          const k = PARCELS[p.kind];
          return "<span>" + icon(k.ico, k.vb) + "</span>";
        })
        .join("");
      const n = best ? best.stars : 0;
      b.innerHTML =
        `<span class="num">${routeLabel(L.id, i)}</span>` +
        (L.tag ? `<span class="tag${L.sunday ? " red" : ""}">${L.tag}</span>` : "") +
        `<h3>${L.name}</h3><p>${L.blurb}</p><div class="icons">${icons}</div>` +
        `<div class="foot"><span>${P.w} × ${P.h} · par ${L.par}</span><span class="srow" aria-label="${n} of 3 stars">${starRow(n)}</span></div>`;
      b.addEventListener("click", () => {
        if (canPlay(i)) openLevel(i);
      });
      list.appendChild(b);
    });
  }

  function showHelp() {
    renderRoutes();
    $("routesView").hidden = false;
    scrollTop();
    $("routesTitle").focus();
  }

  /* ---------- game state ---------- */
  /** The save this round belongs to, claimed when it opens, so a reset or a swapped save is never written into. */
  let owner: RoundOwner | null = null;

  /** Bumped whenever the game a walk belongs to goes away (leave, restart, open another route); stale delivery callbacks check it. */
  let run = 0;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  let cancelRouteFocus: (() => void) | undefined;
  function endRun() {
    run++;
    cancelRouteFocus?.();
    clearTimeout(settleTimer);
    board.endRun();
  }

  function openLevel(i: number, keepScroll = false) {
    open(i, keepScroll, loadRound(routes[i]));
  }

  /** Show route `i`, carrying on from `saved` or, without it, from the start. */
  function open(i: number, keepScroll: boolean, saved: RoundState | null) {
    if (disposed) return;
    finishFlow.cancelAfterRoute();
    endRun();
    const L = routes[i];
    clearToast();
    owner = claimRound();
    G = { ...(saved ?? newRound(L)), li: i, L, phase: saved ? "play" : "sort", sel: -1, busy: false };
    $("routesView").hidden = true;
    $("gameView").hidden = false;
    $("routeNum").textContent = routeLabel(L.id, i) + (L.sunday ? " · Sunday puzzle" : "");
    $("routeName").textContent = L.name;
    $("done").hidden = true;
    board.build();
    if (saved) board.resetPip(saved.at);
    render();
    if (!keepScroll) scrollTop();
    // Let the view paint, but never take focus back after the player moves it,
    // the route is replaced, or this game is disposed.
    const target = $("board");
    const doc = target.ownerDocument;
    let pending = true;
    const cancel = () => {
      if (!pending) return;
      pending = false;
      clearTimeout(timer);
      doc.removeEventListener("focusin", cancel);
      if (cancelRouteFocus === cancel) cancelRouteFocus = undefined;
    };
    const timer = setTimeout(() => {
      // A callback already queued by the browser must not take focus or clear
      // a newer route's cleanup after its own focus operation was cancelled.
      if (!pending) return;
      cancel();
      if (!target.isConnected) return;
      try {
        target.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }, 30);
    cancelRouteFocus = cancel;
    doc.addEventListener("focusin", cancel);
    if (saved) resume(G);
  }

  /** Say that the route is being continued, or bring back the card the player left on. */
  function resume(s: GameState) {
    // Every parcel was home, but the page closed before the finish was stored: store it now.
    if (s.next >= s.order.length) finishFlow.finish();
    else if (outOfTea(s.moves, s.L.par, s.next, s.order.length)) finishFlow.showOutOfTea();
    else toast(`Carrying on from ${s.moves} ${s.moves === 1 ? "move" : "moves"}.`, 4000);
  }

  function scrollTop() {
    try {
      window.scrollTo(0, 0);
    } catch {
      /* jsdom */
    }
  }

  function backToRoutes() {
    if (disposed) return;
    finishFlow.cancelAfterRoute();
    endRun();
    G = null;
    $("gameView").hidden = true;
    if (opts.onLeave) opts.onLeave();
    else showHelp();
    scrollTop();
  }

  /* ---------- moves ---------- */
  function tryMove(m: Move) {
    if (!G || G.busy || G.phase === "done" || G.phase === "dry") return;
    const s = G;
    const why = orderProblem(s.L, s.order);
    if (why) {
      toast(why + " Fix the satchel order first.");
      return;
    }
    if (!legal(s.P, s.v, m)) {
      if (m.t === "r") {
        const k = s.P.kind[m.i];
        if (k === "m" && s.v[m.i] & SUN) {
          board.nudge(m.i);
          toast("Sunflowers turn by themselves, after every move.");
          return;
        }
        if (k === "water" && s.P.level.log && m.i % s.P.w === s.P.level.log.col && s.v[m.i]) {
          toast("The log drifts by itself after every move.");
          return;
        }
        toast(
          k === "b"
            ? "Houses and the post office never move."
            : k === "tree"
              ? "The old oak stays put."
              : k === "water"
                ? "That's the stream. Bridges turn, water doesn't."
                : "A flowerbed has no lane to turn.",
        );
      }
      return;
    }
    s.hist.push(snapshot(s, m));
    const P = s.P;
    const anim: Anim = {};
    if (m.t === "r") anim.rot = { i: m.i, d: m.d };
    else {
      anim.slide = slideAnim(P, m);
      s.ids = slide(P, s.ids, m);
    }
    // The move is the player's, then the sunflowers turn, then (on the wind's move) the gust slides its line. step() does all three
    // for the values; the ids follow every slide with slide(), so each tile keeps its artwork. Delivery is checked after the gust.
    const n = s.moves + 1;
    const gust = gustMove(P, n);
    const after = step(P, s.v, m, n, true);
    s.v = gust ? applyUnchecked(P, s.v, m) : after; // with a gust, the board first shows the player's move, then the wind's
    // every sunflower has just turned a quarter by itself: the board swings it round
    const sun = s.v.map((x, i) => (P.kind[i] === "m" && x & SUN ? i : -1)).filter((i) => i >= 0);
    if (sun.length) anim.sun = sun;
    if (P.level.log && !P.level.log.frozen) anim.drift = true;
    s.moves = n;
    if (s.phase === "sort") s.phase = "play";
    saveRound(owner, s.L, s); // before any animation, so closing the page now loses nothing
    if (!gust) {
      settle(anim);
      return;
    }
    const blowIn = () => {
      s.v = after;
      s.ids = slide(P, s.ids, gust);
    };
    if (reducedMotion()) {
      blowIn();
      settle(anim);
      return;
    }
    s.busy = true;
    board.render(anim);
    const mine = run;
    settleTimer = setTimeout(() => {
      if (run !== mine || G !== s) return;
      blowIn();
      board.render({ slide: slideAnim(P, gust) });
      board.blow();
      settleTimer = setTimeout(() => {
        if (run === mine && G === s) settle();
      }, 240);
    }, 260);
  }

  /** The slide animation for a row or column move: each tile glides from where it was; the end tile wraps. */
  function slideAnim(P: Board, m: Extract<Move, { t: "row" | "col" }>): Anim["slide"] {
    const line = m.t === "row" ? P.rowsM[m.y] : P.colsM[m.x];
    const n = line.length;
    return line.map((from, j) => {
      const to = line[(j + m.d + n) % n];
      const a = board.xy(from);
      const b = board.xy(to);
      const wrap = (m.d > 0 && j === n - 1) || (m.d < 0 && j === 0);
      if (wrap) {
        const horiz = m.t === "row";
        return { to, dx: horiz ? -m.d * T : 0, dy: horiz ? 0 : -m.d * T, wrap: true };
      }
      return { to, dx: a[0] - b[0], dy: a[1] - b[1] };
    });
  }

  /** After the move and any gust: Pip delivers whatever the board now connects, or the tea is checked. */
  function settle(anim?: Anim) {
    const s = g();
    const chain = deliverChain(s.P, s.v, s.order, s.next);
    // Board paint refreshes the satchel too. Mark pending deliveries before that paint
    // without briefly disabling (and blurring) the focused button on ordinary moves.
    s.busy = chain.length > 0;
    if (anim) board.render(anim);
    else if (!s.busy) satchel.renderSide(); // The animated gust already painted the board.
    if (chain.length) {
      const mine = run;
      settleTimer = setTimeout(() => run === mine && runDeliveries(chain, 0), reducedMotion() ? 0 : s.P.level.log ? LOG_SETTLE_MS : 230);
    } else {
      checkTea();
    }
  }

  function checkTea() {
    const s = g();
    if (s.phase === "play" && outOfTea(s.moves, s.L.par, s.next, s.order.length)) finishFlow.showOutOfTea();
    else if (s.phase === "play" && teapot(s.L.par) - s.moves === LOW_TEA_WARNING) kettle();
  }

  function runDeliveries(chain: Delivery[], j: number) {
    const s = g();
    if (j >= chain.length) {
      s.busy = false;
      render();
      if (s.next >= s.order.length) finishFlow.finish();
      else checkTea();
      return;
    }
    const d = chain[j];
    const mine = run;
    board.walk(d.path, () => {
      if (run !== mine || G !== s) return;
      const p = s.L.parcels[d.k];
      s.got[d.k] = s.moves;
      s.next++;
      s.at = p.to;
      pluck(s.next);
      const late = p.limit && s.moves > p.limit;
      toast(PARCELS[p.kind].label + " delivered to " + houseOf(s, p.to).who + (p.limit ? (late ? ", a little cold." : ", still warm.") : "."));
      render();
      runDeliveries(chain, j + 1);
    });
  }

  function undo() {
    if (!G || G.busy || !G.hist.length) return;
    const s = G;
    const fromCard = !$("done").hidden;
    finishFlow.cancelAfterRoute();
    const h = s.hist.pop()!;
    s.v = h.v;
    s.ids = h.ids;
    s.moves = h.moves;
    s.next = h.next;
    s.at = h.at;
    s.got = h.got;
    s.phase = s.moves === 0 ? "sort" : "play";
    saveRound(owner, s.L, s);
    $("done").hidden = true;
    board.resetPip(s.at);
    render();
    if (fromCard) $("board").focus();
  }

  function restart() {
    if (!G || G.busy) return;
    const keepOrder = G.order;
    const sel = G.sel;
    clearRound(owner, G.L.id);
    open(G.li, true, null);
    g().order = keepOrder;
    g().sel = sel;
    render();
  }

  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function toast(msg: string, ms = 2200) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  }
  function clearToast() {
    clearTimeout(toastTimer);
    $("toast").classList.remove("show");
  }

  /* ---------- wiring ---------- */
  const board = createBoard({
    g,
    get G() {
      return G;
    },
    get reduce() {
      return reducedMotion();
    },
    tryMove,
    undo,
    toast,
    renderSide: () => satchel.renderSide(),
  });
  const satchel = createSatchel({ g, render });
  const finishFlow = createFinish({
    g,
    get G() {
      return G;
    },
    routes,
    save,
    opts,
    clearToast,
    renderSide: () => satchel.renderSide(),
    stored: (s) => clearFinished(owner, s.L, s),
    openLevel,
    canPlay,
    restart,
    undo,
    backToRoutes,
  });

  /** Redraw the board, which also refreshes the satchel and HUD. */
  function render(anim?: Anim) {
    board.render(anim);
  }

  for (const [id, d] of [["ccwBtn", -1], ["cwBtn", 1]] as const) {
    $(id).addEventListener("click", () => {
      if (G && G.sel >= 0) tryMove({ t: "r", i: G.sel, d });
    });
  }
  $("undoBtn").addEventListener("click", undo);
  $("restartBtn").addEventListener("click", restart);
  $("toRoutes").addEventListener("click", backToRoutes);

  armSound();

  if (!opts.canPlay) renderRoutes();

  return {
    get G() {
      return G;
    },
    openLevel,
    showHelp,
    tryMove,
    undo,
    restart,
    routes,
    forgetProgress() {
      save.best = {};
      refreshSave(save);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      G = null;
      clearTimeout(toastTimer);
      endRun();
      finishFlow.cancelAfterRoute();
      board.dispose();
    },
    reloadProgress() {
      refreshSave(save);
    },
    syncProgress(cleared) {
      const change = refreshSave(save, cleared);
      if (change === "reset" && G) backToRoutes();
      else if (change !== "unchanged") renderRoutes();
      return change;
    },
  };
}
