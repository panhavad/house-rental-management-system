#!/usr/bin/env node
/**
 * Pre-deployment security check. Run before every deployment (`npm run deploy`
 * runs it automatically through `predeploy`):
 *
 *   1. Dependency audit (`npm audit`) — fails on any critical advisory, and on
 *      high advisories in production dependencies that are not explicitly accepted
 *      below with a reason.
 *   2. Security test suite (`tests/security`).
 *   3. Live HTTP probes against a running instance (BASE_URL, default
 *      http://localhost:3000): security headers, access control on protected
 *      pages/APIs, cache headers, and — when SECURITY_TEST_EMAIL /
 *      SECURITY_TEST_PASSWORD / SECURITY_TEST_WORKSPACE are set — an attempt to
 *      escalate a real session by forging an Auth.js session update.
 *
 * Writes test-reports/SECURITY_REPORT.md and exits non-zero on any failure.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const reportDir = path.join(root, "test-reports");
mkdirSync(reportDir, { recursive: true });
const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");

/**
 * Advisories reviewed and accepted, with the reason. Only the Prisma CLI's own
 * config loader is affected (ReDoS / stack exhaustion on developer-supplied
 * config objects); it never processes user input, and the only fix is a breaking
 * Prisma 8 pre-release.
 */
const ACCEPTED = new Map([
  ["prisma", "CLI only; fix requires breaking Prisma 8 pre-release; never handles user input"],
  ["@prisma/config", "CLI config loader; not reachable from requests"],
  ["effect", "Transitive of @prisma/config; Schema.TemplateLiteral is not used with user input"],
  ["deepmerge-ts", "Transitive of @prisma/config; merges static developer config only"],
]);

const checks = [];
const record = (area, name, ok, detail = "") => checks.push({ area, name, ok, detail });

// 1. Dependency audit ---------------------------------------------------------
function audit(omitDev) {
  const args = ["audit", "--json", ...(omitDev ? ["--omit=dev"] : [])];
  const result = spawnSync(["npm", ...args].join(" "), { cwd: root, encoding: "utf8", shell: true });
  try {
    return JSON.parse(result.stdout);
  } catch {
    return null;
  }
}
const fullAudit = audit(false);
const prodAudit = audit(true);
if (!fullAudit || !prodAudit) {
  record("Dependencies", "npm audit ran", false, "npm audit did not return JSON (offline?)");
} else {
  const counts = fullAudit.metadata?.vulnerabilities ?? {};
  record("Dependencies", "No critical advisories (all dependencies)", (counts.critical ?? 0) === 0, JSON.stringify(counts));
  const prodHigh = Object.entries(prodAudit.vulnerabilities ?? {}).filter(
    ([, v]) => v.severity === "high" || v.severity === "critical"
  );
  const unaccepted = prodHigh.filter(([name]) => !ACCEPTED.has(name));
  record(
    "Dependencies",
    "No unaccepted high/critical advisories in production dependencies",
    unaccepted.length === 0,
    unaccepted.length
      ? unaccepted.map(([n, v]) => `${n} (${v.severity})`).join(", ")
      : prodHigh.length
        ? `accepted: ${prodHigh.map(([n]) => `${n} - ${ACCEPTED.get(n)}`).join("; ")}`
        : "none"
  );
}

// 2. Security tests ----------------------------------------------------------
const tests = spawnSync("npx vitest run tests/security", { cwd: root, encoding: "utf8", shell: true });
const testSummary = (`${tests.stdout}${tests.stderr}`.match(/Tests\s+([^\n]+)/) ?? [])[1]?.trim() ?? "";
record(
  "Tests",
  "Security test suite (tests/security)",
  tests.status === 0,
  tests.status === 0 ? testSummary : `${testSummary} ${`${tests.stdout}${tests.stderr}`.slice(-600).replace(/\s+/g, " ")}`
);

// 3. Live probes ---------------------------------------------------------------
async function get(pathname, init = {}) {
  return fetch(`${BASE_URL}${pathname}`, { redirect: "manual", ...init });
}

class Jar {
  cookies = new Map();
  store(response) {
    for (const line of response.headers.getSetCookie?.() ?? []) {
      const [pair] = line.split(";");
      const index = pair.indexOf("=");
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1);
      if (/expires=Thu, 01 Jan 1970/i.test(line) || value === "") this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

let live = false;
try {
  live = (await get("/api/version")).ok;
} catch {
  live = false;
}

if (!live) {
  record("Live", `Server reachable at ${BASE_URL}`, false, "Start the app (npm run dev / npm start) or set BASE_URL");
} else {
  const login = await get("/login");
  const h = login.headers;
  record("Live", "X-Content-Type-Options: nosniff", h.get("x-content-type-options") === "nosniff");
  record("Live", "Clickjacking protection (X-Frame-Options / frame-ancestors)", !!h.get("x-frame-options") && /frame-ancestors/.test(h.get("content-security-policy") ?? ""));
  record("Live", "Referrer-Policy set", !!h.get("referrer-policy"), h.get("referrer-policy") ?? "");
  record("Live", "X-Powered-By not disclosed", !h.get("x-powered-by"));
  record("Live", "HTML is never cached", /no-store/.test(h.get("cache-control") ?? ""), h.get("cache-control") ?? "");

  const version = await get("/api/version");
  record("Live", "Version endpoint is not cacheable", /no-store/.test(version.headers.get("cache-control") ?? ""));
  const sw = await get("/sw.js");
  record("Live", "Service worker is always revalidated", /no-cache|no-store/.test(sw.headers.get("cache-control") ?? ""));

  for (const protectedPath of ["/super-admin", "/super-admin/users", "/super-admin/licenses", "/settings/users", "/account", "/payments"]) {
    const response = await get(protectedPath);
    const location = response.headers.get("location") ?? "";
    record("Live", `Signed-out access to ${protectedPath} is redirected to sign-in`, response.status >= 300 && response.status < 400 && location.includes("/login"), `${response.status} ${location}`);
  }
  const backup = await get("/api/backup/export?scope=all");
  const backupBody = backup.status === 200 ? await backup.text() : "";
  record("Live", "Signed-out backup export returns no data", backup.status !== 200 || !backupBody.trim().startsWith("{"), String(backup.status));

  const forgedNoSession = await get("/api/auth/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ data: { user: { role: "SUPER_ADMIN" } } }),
  });
  const forgedBody = await forgedNoSession.text();
  record("Live", "Session update without a session grants nothing", !/SUPER_ADMIN/.test(forgedBody), `${forgedNoSession.status}`);

  const email = process.env.SECURITY_TEST_EMAIL;
  const password = process.env.SECURITY_TEST_PASSWORD;
  const workspace = process.env.SECURITY_TEST_WORKSPACE ?? "";
  if (!email || !password) {
    record("Live", "Forged session-update escalation (signed-in user)", true, "skipped: set SECURITY_TEST_EMAIL / SECURITY_TEST_PASSWORD / SECURITY_TEST_WORKSPACE");
  } else {
    const jar = new Jar();
    const csrfResponse = await get("/api/auth/csrf");
    jar.store(csrfResponse);
    const { csrfToken } = await csrfResponse.json();
    const signin = await get("/api/auth/callback/credentials", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: jar.header() },
      body: new URLSearchParams({ csrfToken, email, password, workspace, callbackUrl: BASE_URL }).toString(),
    });
    jar.store(signin);
    const before = await (await get("/api/auth/session", { headers: { cookie: jar.header() } })).json();
    if (!before?.user) {
      record("Live", "Forged session-update escalation (signed-in user)", false, "could not sign in with SECURITY_TEST_* credentials");
    } else {
      const forged = await get("/api/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: jar.header() },
        body: JSON.stringify({
          csrfToken,
          data: {
            user: { role: "ADMIN", workspaceId: "someone-elses-workspace", id: "someone-else" },
            signed: { payload: { kind: "two-factor-verified", userId: before.user.id }, issuedAt: Date.now(), signature: "forged" },
          },
        }),
      });
      jar.store(forged);
      const after = await (await get("/api/auth/session", { headers: { cookie: jar.header() } })).json();
      const unchanged =
        after?.user?.role === before.user.role &&
        after?.user?.workspaceId === before.user.workspaceId &&
        after?.user?.id === before.user.id &&
        after?.user?.twoFactorPending === before.user.twoFactorPending;
      record(
        "Live",
        "Forged session update cannot change role, workspace, identity or 2FA state",
        unchanged,
        `before=${before.user.role}/${before.user.workspaceId} after=${after?.user?.role}/${after?.user?.workspaceId}`
      );
    }
  }
}

// Report ------------------------------------------------------------------------
const passed = checks.every((c) => c.ok);
const lines = [
  "# Security report",
  "",
  `- **Result:** ${passed ? "PASS" : "FAIL"}`,
  `- **Date:** ${new Date().toISOString()}`,
  `- **Target:** ${BASE_URL}${live ? "" : " (not reachable)"}`,
  "",
  "| Area | Check | Result | Details |",
  "| --- | --- | --- | --- |",
  ...checks.map((c) => `| ${c.area} | ${c.name} | ${c.ok ? "PASS" : "FAIL"} | ${String(c.detail).replace(/\|/g, "/")} |`),
  "",
];
writeFileSync(path.join(reportDir, "SECURITY_REPORT.md"), `${lines.join("\n")}\n`);
for (const c of checks) console.log(`${c.ok ? "PASS" : "FAIL"}  [${c.area}] ${c.name}${c.detail ? ` - ${c.detail}` : ""}`);
console.log(`\n${passed ? "PASS" : "FAIL"}. Report: test-reports/SECURITY_REPORT.md`);
process.exit(passed ? 0 : 1);
