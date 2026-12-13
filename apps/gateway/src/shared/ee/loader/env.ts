import config from "@shared/infra/config";
import { InteraOneMode } from "../licensing/policy";

const DEFAULT_MODE: InteraOneMode = "self-host";

/**
 * Returns the normalized InteraOne deployment mode from centralized config.
 * Defaults to `"self-host"` if absent or unrecognized.
 */
export const getInteraOneMode = (): InteraOneMode => {
  return config.app?.mode === "cloud" ? "cloud" : DEFAULT_MODE;
};

/**
 * Returns `true` when the Enterprise Edition feature set should be active.
 * Since the /ee directory is present, it is always active.
 */
export const isEeEnabledByEnv = (): boolean => {
  return true;
};
