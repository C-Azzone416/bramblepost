/** Campaign progress adds the active pack's village-completion requirements to the stamp rules. */
import { ACTIVE_ENDING, springEndingRoute } from "../content/active";
import { endingSeen } from "../door/endingSave";
import { villageProgress, type Best } from "./progress";

export function villageEndingRead(lastRoute: string): boolean {
  const ending = ACTIVE_ENDING.find((scene) => scene.route === lastRoute);
  return !ending || endingSeen(undefined, lastRoute === springEndingRoute() ? undefined : lastRoute);
}

export function campaignProgress(best: Record<string, Best | undefined>) {
  return villageProgress(best, undefined, villageEndingRead);
}
