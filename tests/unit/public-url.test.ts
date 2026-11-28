import { afterEach, describe, expect, it } from "vitest";
import { normalizePublicUrlEnv, publicOrigin, publicUrl } from "@/lib/public-url";

const ORIGINAL = { auth: process.env.AUTH_URL, next: process.env.NEXTAUTH_URL };
afterEach(() => {
  for (const [key, value] of [["AUTH_URL", ORIGINAL.auth], ["NEXTAUTH_URL", ORIGINAL.next]] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const tunnelHeaders = new Headers({
  host: "app:80",
  "x-forwarded-host": "hrm.example.com",
  "x-forwarded-proto": "https",
});

describe("public URL (deployments behind a tunnel)", () => {
  it("blanks empty and localhost NEXTAUTH_URL / AUTH_URL values (so .env cannot refill them)", () => {
    for (const value of ["", "  ", "http://localhost", "http://localhost:3000", "http://127.0.0.1:3000", "http://0.0.0.0"]) {
      const env = { NEXTAUTH_URL: value, AUTH_URL: value } as unknown as NodeJS.ProcessEnv;
      normalizePublicUrlEnv(env);
      expect(env.NEXTAUTH_URL).toBe("");
      expect(env.AUTH_URL).toBe("");
    }
  });

  it("replaces a localhost AUTH_URL with the real NEXTAUTH_URL instead of shadowing it", () => {
    const env = { AUTH_URL: "http://localhost:3000", NEXTAUTH_URL: "https://hrm.example.com" } as unknown as NodeJS.ProcessEnv;
    normalizePublicUrlEnv(env);
    expect(env.AUTH_URL).toBe("https://hrm.example.com");
  });

  it("keeps a real public NEXTAUTH_URL", () => {
    const env = { NEXTAUTH_URL: "https://hrm.example.com" } as unknown as NodeJS.ProcessEnv;
    normalizePublicUrlEnv(env);
    expect(env.NEXTAUTH_URL).toBe("https://hrm.example.com");
  });

  it("uses the domain the browser requested, not the container address", () => {
    delete process.env.NEXTAUTH_URL;
    delete process.env.AUTH_URL;
    const internal = new URL("http://0.0.0.0:80/payments");
    expect(publicOrigin(tunnelHeaders, internal)).toBe("https://hrm.example.com");
    expect(publicUrl(tunnelHeaders, "/login?callbackUrl=%2Fpayments", internal).toString()).toBe(
      "https://hrm.example.com/login?callbackUrl=%2Fpayments"
    );
  });

  it("falls back to the Host header, and to the first value of chained proxy headers", () => {
    delete process.env.NEXTAUTH_URL;
    delete process.env.AUTH_URL;
    expect(publicOrigin(new Headers({ host: "rent.example.org", "x-forwarded-proto": "https" }))).toBe(
      "https://rent.example.org"
    );
    expect(
      publicOrigin(new Headers({ "x-forwarded-host": "a.example.com, b.internal", "x-forwarded-proto": "https, http" }))
    ).toBe("https://a.example.com");
  });

  it("prefers an explicitly configured public URL", () => {
    process.env.NEXTAUTH_URL = "https://canonical.example.com";
    expect(publicOrigin(tunnelHeaders)).toBe("https://canonical.example.com");
  });
});
