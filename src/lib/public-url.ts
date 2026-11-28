/**
 * The app is reached through a tunnel / reverse proxy on a real domain, while the
 * server itself listens on an internal address (http://0.0.0.0:80 in Docker). Every
 * absolute URL handed to the browser must use the domain the browser actually
 * requested, never the internal or a localhost address.
 */

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]", "::1"]);

function isLoopbackUrl(value: string): boolean {
  try {
    const host = new URL(value.includes("://") ? value : `http://${value}`).hostname.toLowerCase();
    return LOOPBACK_HOSTS.has(host) || host.endsWith(".localhost") || host.startsWith("127.");
  } catch {
    return true;
  }
}

/**
 * Auth.js rewrites every request to `AUTH_URL` / `NEXTAUTH_URL` when either is set,
 * so a leftover `http://localhost:3000` (the old template default) sent every
 * sign-in and redirect to localhost. An empty or loopback value can never be the
 * public address, so it is blanked and Auth.js derives the URL from the request's
 * `X-Forwarded-Host` / `Host` and `X-Forwarded-Proto` headers instead.
 *
 * Blanked to "" rather than deleted: Next.js periodically rebuilds `process.env`
 * from its start-up snapshot plus `.env`, and only fills in keys that are absent.
 * The same logic runs in next.config.js, whose env changes Next keeps in that snapshot.
 */
export function normalizePublicUrlEnv(env: NodeJS.ProcessEnv = process.env): void {
  const keys = ["AUTH_URL", "NEXTAUTH_URL"] as const;
  const usable = (value: string | undefined) => !!value && !!value.trim() && !isLoopbackUrl(value.trim());
  const real = keys.map((key) => env[key]).find(usable)?.trim() ?? "";
  for (const key of keys) {
    if (env[key] !== undefined && !usable(env[key])) env[key] = real;
  }
}

function firstHeaderValue(value: string | null): string | null {
  const first = value?.split(",")[0]?.trim();
  return first ? first : null;
}

/** `https://hrm.example.com` — the origin the browser used for this request. */
export function publicOrigin(headers: Headers, fallback?: URL): string {
  const configured = process.env.AUTH_URL || process.env.NEXTAUTH_URL;
  if (configured && !isLoopbackUrl(configured)) return new URL(configured).origin;

  const host = firstHeaderValue(headers.get("x-forwarded-host")) ?? firstHeaderValue(headers.get("host")) ?? fallback?.host;
  const proto =
    firstHeaderValue(headers.get("x-forwarded-proto")) ?? fallback?.protocol.replace(/:$/, "") ?? "http";
  return `${proto}://${host ?? "localhost"}`;
}

/** Absolute URL on the browser's own domain for an in-app path such as `/login?x=1`. */
export function publicUrl(headers: Headers, pathWithQuery: string, fallback?: URL): URL {
  return new URL(pathWithQuery, publicOrigin(headers, fallback));
}

normalizePublicUrlEnv();
