# Bramblepost

## Version 0.5.0

Use the same site, browser and device to keep your completed routes and stars from 0.4.0. Version 0.5.0 also saves one unfinished route in browser storage. After a reload, choose **Continue** on the title screen, then **Continue route** on the map. Making a move on a different route replaces the unfinished one.

A cosy tile-sliding puzzle. The hedgerows moved overnight, and Pip the hedgehog postman needs the lanes fixed before he can do his rounds. Turn and slide garden tiles until Pip can walk from door to door, in the order his satchel says, before the teapot runs dry.

This is the spring playtest: five routes in Thistledown, with pars checked by a solver.

## Run it

You need Node >=22.22 or newer (`node -v` to check; there's an `.nvmrc` if you use nvm).

```sh
npm install
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173).

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Runs every test once (about 25 seconds) |
| `npm run test:watch` | Re-runs tests as you edit |
| `npm run typecheck` | TypeScript check only (leaves out the phone spec) |
| `npm run typecheck:phone` | Typecheck the phone smoke spec in `tests/phone` (needs `@playwright/test` installed) |
| `npm run build` | Typecheck, then build a static site into `dist/` |
| `npm run preview` | Serve the built `dist/` locally |
| `npm run phone-pass` | Real-browser phone pass in WebKit and Chromium device emulation (runs in CI as the `phone-pass` job; needs `npx playwright install webkit chromium` once locally; not part of `npm test`) |
| `npm run phone-pass -- cast-art.spec.ts` | Check that each figure fits its SVG frame and its head and limbs stay attached, even under scarves or sleeves. |
| `npm run solve -- <id>` | Solver report for a route: par for every satchel order and a par solution line |
| `npm run budget -- <id>` | Fewest moves for every order with the teapot limit applied |
| `npm run gen -- <layout> <par> <from> <to>` | Search random seeds for new boards with a given par |
| `npm run scramble -- <name> <k> <par> <from> <to>` | Scramble a solved board k moves and keep the ones with a given par |

Leave off the route id to run `solve` or `budget` on every route. Hollow Lane takes about a minute.

## Preview tools (dev only)

`npm run dev` adds a small **Preview** button in the bottom-left corner. It opens a panel that can:

- open any village's map (Thistledown, Hollowmere, Conker Corner, Snowberry End), with every season before it counted as finished
- open any route straight away
- tick **Open every village** to walk between all the maps, even past a season that has no routes yet

Jumps play on a scratch save, kept as one value under `bramblepost-preview:snapshot` and written in one step, so your real save is never written and a scratch save is never half-written. A **scratch save** badge shows while it's on, and **Back to my real save** returns to it. The choice lasts for the browser tab (a tab opened from it starts with the same choice), and every tab shares one scratch save. **Back to my real save** deletes the scratch save. If anything can't be stored (storage full or blocked), the preview drops back to your real save, deletes the scratch save and reloads; a scratch setting with no scratch save behind it starts on your real save. If neither the setting nor the scratch save can be cleared, it doesn't reload and the panel says to close the tab. The panel never appears in `npm run build` / `npm run preview`, or with the story pack (`npm run play`).

## Checks

Every pull request runs typecheck, tests and build in GitHub Actions (`.github/workflows/ci.yml`) on Node 22.22. A failing check marks the PR red.

## Rules in the build

- **Turn** a tile a quarter turn. On touch, tap to select for free, then tap **Turn left** or **Turn right**. Click to turn right with a mouse, or right-click to turn left. On the keyboard, arrows select and Q/R turn left/right. **Slide** a row or column one space with a swipe, the red arrows or Shift+arrow. The end tile wraps around.
- **Rooted tiles** never slide: houses, the post office, trees and water. Slides skip over them. **Footbridges** turn but never slide. Flowerbeds slide but have no lane.
- **Satchel order** is set before the first move and locks then. Pip sets off the moment the next stop connects. The cat always rides last. A signed letter's gate opens only after its key holder has had their post.
- **Tea:** each move pours a cup. The pot holds par + 4. If it runs dry with post still in the satchel, Pip heads home for a fresh pot (Restart, or Undo the last move). Warnings show at 2 cups and the last cup.
- **Village map:** the game opens on Thistledown. Each finished route stamps its lane with its best stars, and the next lane opens. Summer, autumn and winter wait under fog until their routes exist. "How to play" on the map opens a list of the current village's playable routes.
- **Stars:** 3 for par with a warm pie, 2 within par + 2 (a cold pie caps the route here), 1 for finishing before the pot runs dry. Best stars are saved in the browser's localStorage. If the browser can't save (storage blocked, full or failing), the finish card says so; the route still counts until the page is closed or reloaded, and the next successful save keeps it. A village's closing scene that can't be saved works the same way: the next village stays open for that visit, and the card says it isn't saved.
- **Half-played route:** every move is saved while the browser allows it, so a route left half way survives a reload, a closed page or a trip to the map. The map picks it out and its button reads **Continue route**; opening it brings back the board, tea, deliveries and every Undo step. One route is kept at a time: a move on another route replaces it. Finishing, **Restart**, New Game and Reset clear it. If a move can't be saved, the older saved position of that route is removed where possible, so it can't come back later. That happens without a reload too: opening the route again from the map then starts it fresh.

### How the half-played route is stored

`src/ui/round.ts` keeps one value under `bramblepost-round-v1`: `{ route, board, reset, order, moves }`. Only the satchel order and the moves are stored, and loading replays them through `src/engine`. The save is ignored, and the route starts fresh, when it is damaged, holds a move the rules don't allow, was made on a different board (`board` is the grid, parcels, wind and par), or dates from before a reset (`reset`). It never touches best stars.

## After a route: the door scene

Finishing a route (not each parcel) plays a short scene at one neighbour's home: Pip stays for tea, the neighbour says a few lines (typed out with gibberish blips for a voice), and you pick one of two kind replies. There is no wrong answer. The reply is saved as a flag that later scenes and letters can read. The scene also shows the route's stamp, which belongs to the village map: a route is stamped once it has a saved finish. Continue then shows the Route complete card, and leaving it goes back to the map.

- `src/door/scenes.ts`: the spring scenes (host, lines, replies, flag, stamp art). A line can have variants, e.g. for a cold pie or an earlier reply.
- `src/door/save.ts`: saves to localStorage key `bramblepost-door-v1` as `{ flags, voices }`. Other features can read it with `loadDoorSave()`.
- `src/door/view.ts`: the scene on screen, and `doorAfterRoute()`, the hook `src/main.ts` passes to the game as `afterRoute`.

## Project layout

```
index.html            page shell and fonts
src/
  main.ts             entry point: mounts the game into #app
  styles.css          all styling
  engine/             the rules, with no DOM: safe to use from node, tests and tools
    types.ts          Board, Move, Parcel, Puzzle
    board.ts          grid parsing, tile rotation, slides, Pip's pathfinding
    satchel.ts        delivery order rules and the delivery chain
    solver.ts         breadth-first solver for par
    scoring.ts        teapot size, star tiers, out-of-tea rule
  levels/             routes as data
    types.ts          the Route shape
    spring.ts         the five spring routes, each with par and a par solution
    index.ts          ROUTES: the list the game shows
  village/            the village map you walk between routes
    data.ts           neighbourhoods by season, lane and house positions on the map
    progress.ts       which lanes are stamped, open or locked (no DOM)
    save.ts           village save: stamps already shown (own localStorage key)
    map.ts            draws the map, lane list and side panel; starts a route
    village.css       map styling
  ui/                 everything on screen
    game.ts           game state, moves, route list and wiring (startGame, GameOptions, GameApi)
    board.ts          board view: SVG drawing, Pip's walk, tap / swipe / keyboard input
    satchel.ts        satchel panel, tea cups, move count and banner
    finish.ts         Route complete and out-of-tea cards
    draw.ts           tile and Pip artwork
    cast.ts           neighbours and parcel looks
    save.ts           saved stars
    round.ts          the half-played route: saved after each move, rebuilt by replaying it through the engine
    svg.ts            small DOM helpers
    mount.ts          puts sprites and layout on the page, starts the game
    layout.html       page markup
    sprites.svg       Pip, houses, icons and gradients as SVG symbols
tests/
  engine.test.ts      rules and solver unit tests
  levels.test.ts      every route: stored solution works, par is the true minimum
  touch.test.ts       free touch selection, both turn buttons, mouse clicks and swipes
  round.test.ts       the half-played route: save, continue, clear, damaged and old saves
  phone/              real-browser phone pass, including a reload part way through a route
  ui.test.ts          plays the real page in jsdom (finish card, cold pie, out of tea, undo, saves)
  village.test.ts     map data, lane unlocking and the village save
  map.test.ts         plays the village map in jsdom (locked lanes, stamps, reload)
tools/                level-design scripts (solve, budget, gen, scramble)
```

## Mobile wrapper notes

Nothing here builds an app. These are the points a Capacitor-style wrapper would need to handle:

- **Storage:** saves go through the storage adapter (#4). A wrapper swaps in a native-backed adapter (for example Capacitor Preferences) instead of `localStorage`, which a webview can clear.
- **Safe areas:** `index.html` sets `viewport-fit=cover`, and the page, village map and door scene pad with `env(safe-area-inset-*)`. Keep it that way if the wrapper draws edge to edge.
- **Audio unlock:** mobile webviews only start audio after a user gesture. Create or resume the audio context from the first pointer tap, not on load.
- **Touch controls** use one Pointer Events path in `src/ui/board.ts`. A tap selects without spending tea. A valid turn or swipe costs one move. Hover styles are cosmetic.
- **Touch targets** for the turn buttons are at least 44 CSS px high. Board arrows aim for 44 px, capped by the spacing between rows or columns to prevent overlap. The board uses `touch-action: none` so swipes stay on the board.

## Adding a route

1. Add an entry to `src/levels/spring.ts` (or a new season file, added to `ROUTES` in `src/levels/index.ts`), then give it a lane in `src/village/data.ts` (its id in a neighbourhood's `routes`, and a spot in `LANES`). Grid tokens are listed above `parse()` in `src/engine/board.ts`.
2. Run `npm run solve -- <id>` and copy the par and the `solution` line it prints into the route.
3. Run `npm test`. The level tests fail if the par or solution drift from what the solver finds.

A new tile type or parcel rule goes in `src/engine` first (with a test), then its artwork in `src/ui/draw.ts` and `src/ui/sprites.svg`.

## Story files (spoilers)

Spoiler-bearing story files exist outside this repository and are marked with a SPOILER WARNING. They are not needed to build, test or preview the game. Agents: see the story secrecy rule in `docs/story-secrecy.md` (also in `.claude/CLAUDE.md`).

Run the focused traversal tests with:

```sh
npm test -- tests/board-traversal.test.ts
```
