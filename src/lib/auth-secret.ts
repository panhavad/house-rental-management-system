import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * The secret that signs sessions and derives the key for stored secrets.
 *
 * `AUTH_SECRET` from the environment wins. When it is missing (or still one of the
 * template placeholders), a strong random secret is generated once and kept in
 * `<DATA_DIR>/.auth-secret` — the persistent data volume in Docker — so a deployment
 * works without any configuration and sessions survive restarts and rebuilds.
 */
const PLACEHOLDERS = new Set([
  "replace-with-a-long-random-secret",
  "build-placeholder-not-used-at-runtime",
  "<generate a long random string>",
]);

let fileSecret: string | null = null;

export function isUsableSecret(value: string | undefined): value is string {
  return !!value && value.trim().length > 0 && !PLACEHOLDERS.has(value.trim());
}

export function authSecretFile(): string {
  const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(process.cwd(), "data");
  return path.join(dataDir, ".auth-secret");
}

function loadOrCreateFileSecret(): string {
  if (fileSecret) return fileSecret;

  // `next build` may evaluate this while collecting route data; never persist then.
  if (process.env.NEXT_PHASE === "phase-production-build") {
    fileSecret = randomBytes(48).toString("base64url");
    return fileSecret;
  }

  const file = authSecretFile();
  if (existsSync(file)) {
    const stored = readFileSync(file, "utf8").trim();
    if (isUsableSecret(stored)) {
      fileSecret = stored;
      return fileSecret;
    }
  }

  const generated = randomBytes(48).toString("base64url");
  mkdirSync(path.dirname(file), { recursive: true });
  // "wx" fails if another process created the file first; then read theirs.
  try {
    writeFileSync(file, `${generated}\n`, { encoding: "utf8", flag: "wx", mode: 0o600 });
    fileSecret = generated;
  } catch {
    fileSecret = readFileSync(file, "utf8").trim();
  }
  try {
    chmodSync(file, 0o600);
  } catch {
    // Not supported on every filesystem (e.g. Windows); the file is still private to the data dir.
  }
  return fileSecret;
}

export function getAuthSecret(): string {
  const fromEnv = process.env.AUTH_SECRET;
  if (isUsableSecret(fromEnv)) return fromEnv.trim();
  const secret = loadOrCreateFileSecret();
  // Keep anything else in the process that reads the variable directly consistent.
  process.env.AUTH_SECRET = secret;
  return secret;
}
