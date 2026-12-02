import pack from "virtual:content-pack";
import "./styles.css";
import { doorAfterRoute } from "./door/view";
import { withEnding } from "./door/endingView";
import { withLetters } from "./letters/view";
import { ROUTES } from "./levels";
import { introsForPack, villageIntro } from "./village/intro";
import { mountApp, type AppOptions } from "./ui/mount";

const root = document.getElementById("app")!;
const opts: AppOptions = { afterRoute: withEnding(withLetters(doorAfterRoute())), onEnterVillage: villageIntro({ intros: introsForPack(pack) }) };

// The owner-only hosted preview uses an explicit build mode and includes only campaign routes.
if (import.meta.env.MODE === "private-playtest" && pack.mode === "standard")
  void import("./preview")
    .then((p) => p.bootPreview(root, ROUTES, opts, { hosted: true }))
    .catch(() => mountApp(root, ROUTES, opts));
// Normal builds drop both entry points. Local dev still includes the mechanic demos.
else if (import.meta.env.DEV && pack.mode !== "story")
  void Promise.all([import("./preview"), import("./preview/twists")])
    .then(([p, t]) => p.bootPreview(root, [...ROUTES, ...t.TWIST_PREVIEW], opts))
    .catch(() => mountApp(root, ROUTES, opts));
else mountApp(root, ROUTES, opts);

// The active content pack's mode, so a test can confirm which pack the served build is.
document.documentElement.dataset.pack = pack.mode;

if (import.meta.env.DEV && import.meta.env.MODE === "framebriar-local" && pack.mode === "stand-in" &&
    window.location.origin === "http://localhost:8080") {
  void import("./preview/feedback").then(({ mountLocalFeedback }) => mountLocalFeedback(document.body));
}
