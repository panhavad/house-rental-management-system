import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { getAuthSecret } from "@/lib/auth-secret";

/**
 * Symmetric encryption for secrets stored in the database (Google client secret,
 * TOTP seeds). AES-256-GCM with a key derived from the auth secret, so a leaked
 * database file alone does not reveal them.
 *
 * Format: `v1:<iv>:<tag>:<ciphertext>` (base64url parts).
 */
const PREFIX = "v1";

function key(): Buffer {
  return createHash("sha256").update(`rentalhrm:secret-box:${getAuthSecret()}`).digest();
}

export function sealSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(":");
}

/** Returns null when the value is missing, malformed, or was sealed with a different AUTH_SECRET. */
export function openSecret(sealed: string | null | undefined): string | null {
  if (!sealed) return null;
  const parts = sealed.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(parts[1], "base64url"));
    decipher.setAuthTag(Buffer.from(parts[2], "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(parts[3], "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
