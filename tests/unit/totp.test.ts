import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, generateTotp, generateTotpSecret, totpUri, verifyTotp } from "@/lib/totp";

// RFC 6238 Appendix B test secret ("12345678901234567890", SHA-1).
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("TOTP (authenticator-app 2FA)", () => {
  it("matches the RFC 6238 reference vectors (last 6 digits)", () => {
    expect(generateTotp(RFC_SECRET, 59_000)).toBe("287082");
    expect(generateTotp(RFC_SECRET, 1_111_111_109_000)).toBe("081804");
    expect(generateTotp(RFC_SECRET, 2_000_000_000_000)).toBe("279037");
  });

  it("round-trips base32 and creates 160-bit secrets", () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(secret)).toHaveLength(20);
    expect(base32Decode(base32Encode(Buffer.from("hello")))).toEqual(Buffer.from("hello"));
  });

  it("accepts the current code and one step of clock drift, but not two", () => {
    const now = 1_800_000_000_000;
    const secret = generateTotpSecret();
    expect(verifyTotp(secret, generateTotp(secret, now), now)).toBe(true);
    expect(verifyTotp(secret, generateTotp(secret, now - 30_000), now)).toBe(true);
    expect(verifyTotp(secret, generateTotp(secret, now + 30_000), now)).toBe(true);
    expect(verifyTotp(secret, generateTotp(secret, now - 90_000), now)).toBe(false);
  });

  it("rejects malformed codes", () => {
    const secret = generateTotpSecret();
    for (const bad of ["", "12345", "1234567", "abcdef", "12 34 5"]) {
      expect(verifyTotp(secret, bad)).toBe(false);
    }
  });

  it("builds an otpauth URI that authenticator apps understand", () => {
    const uri = totpUri("JBSWY3DPEHPK3PXP", "a@b.com");
    expect(uri.startsWith("otpauth://totp/RentalHRM%3Aa%40b.com?")).toBe(true);
    expect(uri).toContain("secret=JBSWY3DPEHPK3PXP");
    expect(uri).toContain("issuer=RentalHRM");
  });
});
