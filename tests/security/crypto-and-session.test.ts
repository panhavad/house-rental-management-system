import { afterEach, describe, expect, it } from "vitest";
import { openSecret, sealSecret } from "@/lib/secret-box";
import { signSessionUpdate, verifySessionUpdate } from "@/lib/session-update";
import { consumeRateLimit } from "@/lib/rate-limit";

const ORIGINAL_SECRET = process.env.AUTH_SECRET;
afterEach(() => {
  process.env.AUTH_SECRET = ORIGINAL_SECRET;
});

describe("stored-secret encryption", () => {
  it("round-trips and never stores the plaintext", () => {
    const sealed = sealSecret("GOCSPX-top-secret");
    expect(sealed.startsWith("v1:")).toBe(true);
    expect(sealed).not.toContain("GOCSPX");
    expect(openSecret(sealed)).toBe("GOCSPX-top-secret");
  });

  it("rejects tampered ciphertext and a different AUTH_SECRET", () => {
    const sealed = sealSecret("value");
    const parts = sealed.split(":");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(openSecret(parts.join(":"))).toBeNull();

    process.env.AUTH_SECRET = "another-secret";
    expect(openSecret(sealed)).toBeNull();
  });
});

describe("session update signing (privilege-escalation guard)", () => {
  const payload = { kind: "switch-workspace" as const, userId: "u1", workspaceId: "w1" };

  it("accepts a fresh server-signed payload", () => {
    expect(verifySessionUpdate(signSessionUpdate(payload))).toEqual(payload);
  });

  it("ignores what a browser can send to /api/auth/session", () => {
    expect(verifySessionUpdate(undefined)).toBeNull();
    expect(verifySessionUpdate({ user: { role: "SUPER_ADMIN" } })).toBeNull();
    expect(verifySessionUpdate({ payload, issuedAt: Date.now(), signature: "forged" })).toBeNull();
  });

  it("rejects a signed payload whose contents were changed", () => {
    const signed = signSessionUpdate(payload);
    expect(verifySessionUpdate({ ...signed, payload: { ...payload, workspaceId: "someone-else" } })).toBeNull();
  });

  it("rejects stale payloads", () => {
    const signed = signSessionUpdate(payload, Date.now() - 5 * 60_000);
    expect(verifySessionUpdate(signed)).toBeNull();
  });
});

describe("rate limiting", () => {
  it("blocks after the limit within a window and recovers afterwards", () => {
    const key = `test:${Math.random()}`;
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) expect(consumeRateLimit(key, 3, 60_000, t0).allowed).toBe(true);
    const blocked = consumeRateLimit(key, 3, 60_000, t0 + 1);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    expect(consumeRateLimit(key, 3, 60_000, t0 + 60_001).allowed).toBe(true);
  });
});
