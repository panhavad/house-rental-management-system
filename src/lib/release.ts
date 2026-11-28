import { readFileSync } from "node:fs";
import path from "node:path";
import { APP_VERSION } from "@/lib/app-info";

let cached: string | null = null;

/**
 * Identifies the exact build being served: the app version plus Next's build id
 * (which changes on every `next build`). Clients compare it with the one they
 * loaded to detect that a new release went live (see VersionWatcher).
 */
export function getReleaseId(): string {
  if (cached) return cached;
  let buildId = "dev";
  try {
    buildId = readFileSync(path.join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim() || "dev";
  } catch {
    // `next dev` has no BUILD_ID file.
  }
  if (process.env.NODE_ENV !== "production") buildId = "dev";
  cached = `${APP_VERSION}+${buildId}`;
  return cached;
}
