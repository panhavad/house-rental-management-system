import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGINAL = { secret: process.env.AUTH_SECRET, dataDir: process.env.DATA_DIR };
let dataDir: string;

async function freshModule() {
  vi.resetModules();
  return import("@/lib/auth-secret");
}

beforeEach(() => {
  dataDir = mkdtempSync(path.join(tmpdir(), "hrm-secret-"));
  process.env.DATA_DIR = dataDir;
});

afterEach(() => {
  process.env.AUTH_SECRET = ORIGINAL.secret;
  if (ORIGINAL.dataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = ORIGINAL.dataDir;
  rmSync(dataDir, { recursive: true, force: true });
});

describe("AUTH_SECRET resolution", () => {
  it("uses AUTH_SECRET from the environment when set", async () => {
    process.env.AUTH_SECRET = "configured-secret";
    const { getAuthSecret } = await freshModule();
    expect(getAuthSecret()).toBe("configured-secret");
    expect(existsSync(path.join(dataDir, ".auth-secret"))).toBe(false);
  });

  it("generates and persists a secret when AUTH_SECRET is missing", async () => {
    delete process.env.AUTH_SECRET;
    const first = (await freshModule()).getAuthSecret();
    expect(first.length).toBeGreaterThanOrEqual(64);
    expect(readFileSync(path.join(dataDir, ".auth-secret"), "utf8").trim()).toBe(first);

    // A restart (new process, still no AUTH_SECRET) reuses the stored secret.
    delete process.env.AUTH_SECRET;
    expect((await freshModule()).getAuthSecret()).toBe(first);
  });

  it("treats the template placeholders as not set", async () => {
    for (const placeholder of ["", "   ", "replace-with-a-long-random-secret", "build-placeholder-not-used-at-runtime"]) {
      process.env.AUTH_SECRET = placeholder;
      const secret = (await freshModule()).getAuthSecret();
      expect(secret).not.toBe(placeholder);
      expect(secret.length).toBeGreaterThanOrEqual(64);
    }
  });
});
