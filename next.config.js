/** @type {import('next').NextConfig} */

/**
 * Public URL: links and redirects must use the domain the browser requested, never
 * localhost or the container's address. Auth.js prefers AUTH_URL / NEXTAUTH_URL over
 * the request headers, so an empty or loopback value (e.g. an old
 * NEXTAUTH_URL=http://localhost:3000) is blanked here. Env changes made in this file
 * are kept by Next.js when it later rebuilds process.env (a runtime delete would be
 * undone and refilled from .env). Mirrors normalizePublicUrlEnv in src/lib/public-url.ts.
 */
function normalizePublicUrlEnv() {
  const keys = ["AUTH_URL", "NEXTAUTH_URL"];
  const usable = (value) => {
    if (!value || !value.trim()) return false;
    try {
      const host = new URL(value.includes("://") ? value.trim() : `http://${value.trim()}`).hostname.toLowerCase();
      return !(
        ["localhost", "0.0.0.0", "[::1]", "::1"].includes(host) ||
        host.startsWith("127.") ||
        host.endsWith(".localhost")
      );
    } catch {
      return false;
    }
  };
  const real = (keys.map((key) => process.env[key]).find(usable) || "").trim();
  for (const key of keys) {
    if (process.env[key] !== undefined && !usable(process.env[key])) process.env[key] = real;
  }
}
normalizePublicUrlEnv();

/**
 * Hostnames allowed to invoke Server Actions.
 *
 * Next.js rejects a Server Action when the request's `Origin` doesn't match the
 * `Host`/`X-Forwarded-Host` it sees. Behind a reverse proxy that terminates TLS on
 * a public domain but forwards to the container over plain HTTP — a Cloudflare
 * Tunnel, for example — the browser sends `Origin: https://app.example.com` while
 * the container may see a rewritten host, and every form submit (including file
 * uploads) fails with "does not match `origin` header ... Aborting the action".
 *
 * The public URL is already configured as `NEXTAUTH_URL`, so it is trusted
 * automatically; `ALLOWED_ORIGINS` (comma-separated) covers any extra domain the
 * deployment is reachable at. Entries may be full URLs or bare hostnames, and
 * `next.config.js` is re-read when the server boots, so these can be changed
 * through the environment without rebuilding the image.
 */
function serverActionOrigins() {
  const entries = [process.env.NEXTAUTH_URL, ...(process.env.ALLOWED_ORIGINS || "").split(",")];
  const hosts = new Set();

  for (const entry of entries) {
    const value = (entry || "").trim();
    if (!value) continue;
    try {
      hosts.add(new URL(value.includes("://") ? value : `https://${value}`).host);
    } catch {
      // Ignore malformed entries instead of taking the whole server down.
    }
  }

  return [...hosts];
}

/**
 * Response headers applied to every route.
 * - Security hardening (no MIME sniffing, no framing by other sites, limited
 *   referrer, camera only for the in-app QR scanner).
 * - `sw.js` and the manifest are always revalidated so a deployment's new
 *   service worker replaces the old one immediately instead of being served
 *   from the HTTP cache. HTML/RSC responses are already `no-store` (dynamic) and
 *   `/_next/static` assets are content-hashed, so nothing stale survives an update.
 */
async function headers() {
  const security = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
    // 'self' (not 'none'): contract/invoice PDFs are previewed in same-origin blob: iframes.
    { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'" },
  ];
  const revalidate = [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }];

  return [
    { source: "/:path*", headers: security },
    { source: "/sw.js", headers: revalidate },
    { source: "/manifest.webmanifest", headers: revalidate },
  ];
}

const nextConfig = {
  poweredByHeader: false,
  headers,
  experimental: {
    serverActions: {
      // Allows contract document uploads (PDF/image) up to 10MB.
      bodySizeLimit: "10mb",
      allowedOrigins: serverActionOrigins(),
    },
  },
};

module.exports = nextConfig;
