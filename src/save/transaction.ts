import { resetProgress } from "./core";
import { progressTransaction } from "./lock";

export { progressTransaction };

export function resetPlayerProgress(): boolean | Promise<boolean> {
  return progressTransaction((adapter) => resetProgress(adapter), false);
}
