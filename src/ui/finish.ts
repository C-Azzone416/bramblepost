/** The end-of-route cards: Route complete (with the after-route hook) and the out-of-tea card. */
import { starsFor } from "../engine";
import type { Route } from "../levels";
import type { GameOptions, GameState } from "./game";
import { ding } from "./sound";
import { held, recordBest, refreshSave, withUnsaved, type SaveData, type SaveResult } from "./save";
import { $, icon, starRow } from "./svg";

const LOST = "It will be lost if you close or reload this page.";
const UNSAVED = {
  finish: `This result wasn’t saved. ${LOST}`,
  ending: `Your stars are saved, but opening the next village isn’t. ${LOST}`,
};

export interface FinishHost {
  /** The current game. Only called where a route is open. */
  g(): GameState;
  /** The current game, or null on the route list. */
  readonly G: GameState | null;
  readonly routes: Route[];
  readonly save: SaveData;
  /** The options startGame received; read live so a replaced afterRoute is honoured. */
  readonly opts: GameOptions;
  clearToast(): void;
  renderSide(): void;
  /** This round's finish is safely in the best stars, so there is nothing left to continue. */
  stored(s: GameState): void;
  openLevel(i: number): void;
  canPlay(i: number): boolean;
  restart(): void;
  undo(): void;
  backToRoutes(): void;
}

export function createFinish(host: FinishHost) {
  const g = () => host.g();
  let cancelAfter: (() => void) | null = null;
  let afterRun = 0;
  let closeCard: (() => void) | null = null;

  /** Close whatever the after-route hook has open (a door scene, a letter): the player left or replayed. */
  function cancelAfterRoute() {
    afterRun++;
    closeCard?.();
    closeCard = null;
    const c = cancelAfter;
    cancelAfter = null;
    c?.();
  }

  function finish() {
    const s = g();
    const L = s.L;
    const cold = L.parcels.filter((p, k) => p.limit && s.got[k] > p.limit);
    const n = starsFor(s.moves, L.par, cold.length > 0);
    s.phase = "done";
    ding();
    const run = ++afterRun;
    // Its stamp may already be on the map from a finish this session couldn't save.
    const done = !!withUnsaved(host.save.best)[L.id];
    record(s, n, run, (result) => present(s, n, cold.length > 0, !done && result !== "replay", result === "failed"));
  }

  /** Store the finish, then hand the result to `show` if the player is still on this round. */
  function record(s: GameState, n: number, run: number, show: (result: SaveResult) => void) {
    const complete = (result: SaveResult) => {
      // Even if the player has left meanwhile.
      if ((result === "first" || result === "replay") && s.phase === "done") host.stored(s);
      if (run !== afterRun || host.G !== s || s.phase !== "done") return;
      if (result === "reset") {
        // The storage event may never arrive. Retire this round synchronously
        // with the refresh so undo/restart cannot reuse the new generation.
        refreshSave(host.save);
        host.backToRoutes();
        const news = document.getElementById("mapNews");
        if (news) {
          news.textContent = "Progress was reset. This round wasn’t saved.";
          news.hidden = false;
        }
        return;
      }
      show(result);
    };
    const result = recordBest(host.save, s.L.id, n, s.moves);
    if (result instanceof Promise) void result.then(complete);
    else complete(result);
  }

  /** Try again from the card, without replaying the after-route step. */
  function retry(s: GameState, n: number, button: HTMLButtonElement) {
    const status = $("saveStatus");
    button.disabled = true;
    status.textContent = "Saving…";
    record(s, n, afterRun, (result) => {
      button.disabled = false;
      const kind = result === "failed" ? "finish" : held();
      if (kind) {
        status.textContent = `Still not saved. ${UNSAVED[kind]}`;
        button.focus();
        return;
      }
      status.textContent = "Saved.";
      const next = button.parentElement!.querySelector<HTMLButtonElement>("button")!;
      button.hidden = true;
      next.focus();
    });
  }

  function present(s: GameState, n: number, coldPie: boolean, firstFinish: boolean, unsaved: boolean) {
    const L = s.L;
    let line = s.moves + (s.moves === 1 ? " move" : " moves") + " · par " + L.par;
    if (L.parcels.some((p) => p.limit)) line += coldPie ? " · pie arrived cold" : " · pie arrived warm";
    const why =
      n === 3
        ? "A perfect round. Clementine is putting the kettle on."
        : coldPie
          ? "Everything arrived, but the pie went cold. A cold parcel caps the route at two stars."
          : n === 2
            ? `Tidy work, just a couple over par. Par is ${L.par} moves for three stars.`
            : `Delivered before the pot ran dry. Par is ${L.par} moves, so a different order or a cleverer slide could save some tea.`;
    const canGoNext = host.canPlay(s.li + 1);
    const back = host.opts.onLeave ? "Village map" : "All routes";
    const d = $("done");
    // Built when it is shown: the closing scene, saved or not, plays first.
    const show = () => {
      const kind = unsaved ? "finish" : held();
      d.innerHTML =
        `<div class="dcard" role="dialog" aria-labelledby="doneTitle"${kind ? ' aria-describedby="saveStatus"' : ""}><small>Route complete</small><h3 id="doneTitle">${L.name}</h3>` +
        `<div class="big" aria-label="${n} of 3 stars">${starRow(n)}</div><p><b style="color:#fffaf0">${line}</b></p><p style="margin-top:6px">${why}</p>` +
        (kind ? `<p id="saveStatus" role="alert" style="margin-top:6px">${UNSAVED[kind]}</p>` : "") +
        '<div class="acts">' +
        (canGoNext
          ? '<button class="btn red" type="button" data-act="next">Next route</button>'
          : `<button class="btn red" type="button" data-act="routes">${back}</button>`) +
        `<button class="btn ghost" type="button" data-act="replay">${n < 3 ? "Try for three stars" : "Play again"}</button>` +
        (canGoNext ? `<button class="btn ghost" type="button" data-act="routes">${back}</button>` : "") +
        (kind ? '<button class="btn ghost" type="button" data-act="retry">Try saving again</button>' : "") +
        "</div></div>";
      showCard(d, s, n);
    };
    host.clearToast();
    // The card stays hidden while an after-route scene plays, then shows on Continue.
    if (host.opts.afterRoute) {
      host.renderSide();
      const result = { route: L, index: s.li, stars: n, moves: s.moves, coldPie, firstFinish };
      cancelAfterRoute();
      const run = ++afterRun;
      const cancel = host.opts.afterRoute(result, () => {
        if (run !== afterRun) return; // stale: the player already left or replayed
        cancelAfter = null;
        if (host.G === s && s.phase === "done") show();
      });
      if (run === afterRun && typeof cancel === "function") cancelAfter = cancel;
    } else show();
  }

  function showCard(d: HTMLElement, s: GameState, n = 0) {
    d.hidden = false;
    d.querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        const a = b.getAttribute("data-act");
        if (a === "retry") return retry(s, n, b);
        if (a === "next") {
          const next = g().li + 1;
          if (host.canPlay(next)) host.openLevel(next);
          else host.backToRoutes();
        }
        else if (a === "replay") host.restart();
        else if (a === "undo") host.undo();
        else host.backToRoutes();
      }),
    );
    // Only the board is covered. Keep the card's keyboard loop local and leave
    // visible controls outside the overlay available to pointer users.
    const board = $("board");
    const actions = [...d.querySelectorAll("button")];
    d.onkeydown = (e) => {
      if (e.key !== "Tab" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      e.preventDefault();
      const current = actions.indexOf(d.ownerDocument.activeElement as HTMLButtonElement);
      const step = e.shiftKey ? -1 : 1;
      const shown = actions.filter((b) => !b.hidden);
      const at = shown.indexOf(actions[current]);
      shown[(at + step + shown.length) % shown.length].focus();
    };
    actions[0].focus();
    board.setAttribute("tabindex", "-1");
    board.setAttribute("inert", "");
    board.setAttribute("aria-hidden", "true");
    closeCard = () => {
      d.onkeydown = null;
      d.hidden = true;
      board.setAttribute("tabindex", "0");
      board.removeAttribute("inert");
      board.removeAttribute("aria-hidden");
    };
    host.renderSide();
  }

  function showOutOfTea() {
    const s = g();
    const left = s.order.length - s.next;
    s.phase = "dry";
    host.clearToast();
    const d = $("done");
    const cup = icon("icoCup", "0 0 36 30");
    d.innerHTML =
      '<div class="dcard dry" role="dialog" aria-labelledby="doneTitle"><small>The teapot is empty</small><h3 id="doneTitle">Pip ran out of tea!</h3>' +
      `<div class="big pot" aria-hidden="true">${cup}${cup}${cup}</div>` +
      `<p><b style="color:#fffaf0">${s.moves} cups poured · ${left}${left === 1 ? " parcel" : " parcels"} still in the satchel</b></p>` +
      `<p style="margin-top:6px">Nobody can sort post on an empty pot. Pip is popping home to brew a fresh one, and then he will start the ${s.L.name} round again from the post office.</p>` +
      '<div class="acts"><button class="btn red" type="button" data-act="replay">Restart route</button>' +
      '<button class="btn ghost" type="button" data-act="undo">Undo last move</button>' +
      `<button class="btn ghost" type="button" data-act="routes">${host.opts.onLeave ? "Village map" : "All routes"}</button></div></div>`;
    showCard(d, s);
  }

  return { finish, showOutOfTea, cancelAfterRoute };
}
