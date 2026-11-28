import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Auth.js lets *any* signed-in browser POST `/api/auth/session` with arbitrary
 * `data`, which reaches the `jwt` callback as `trigger === "update"`. Trusting
 * that data would let a user rewrite their own role or workspace. Server code
 * therefore signs every legitimate update with an HMAC keyed from AUTH_SECRET,
 * and the `jwt` callback ignores anything unsigned, tampered with, or stale.
 */

const MAX_AGE_MS = 60_000;

export type SessionUpdatePayload =
  | { kind: "switch-workspace"; userId: string; workspaceId: string }
  | { kind: "add-workspace"; userId: string }
  | { kind: "two-factor-verified"; userId: string };

export type SignedSessionUpdate = { payload: SessionUpdatePayload; issuedAt: number; signature: string };

function sign(body: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set.");
  return createHmac("sha256", `rentalhrm:session-update:${secret}`).update(body).digest("base64url");
}

export function signSessionUpdate(payload: SessionUpdatePayload, now: number = Date.now()): SignedSessionUpdate {
  const issuedAt = now;
  return { payload, issuedAt, signature: sign(JSON.stringify({ payload, issuedAt })) };
}

export function verifySessionUpdate(candidate: unknown, now: number = Date.now()): SessionUpdatePayload | null {
  if (!candidate || typeof candidate !== "object") return null;
  const { payload, issuedAt, signature } = candidate as Partial<SignedSessionUpdate>;
  if (!payload || typeof issuedAt !== "number" || typeof signature !== "string") return null;
  if (now - issuedAt > MAX_AGE_MS || issuedAt - now > 5_000) return null;

  const expected = Buffer.from(sign(JSON.stringify({ payload, issuedAt })));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return payload;
}
