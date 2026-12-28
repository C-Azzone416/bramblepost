import { resetProgress } from "./core";
import { progressTransaction } from "./lock";
import { dropUnsaved } from "./session";

export { progressTransaction };

export function resetPlayerProgress(): boolean | Promise<boolean> {
  dropUnsaved(); // even when storage is too blocked for the reset to run
  return progressTransaction((adapter) => resetProgress(adapter), false);
}
