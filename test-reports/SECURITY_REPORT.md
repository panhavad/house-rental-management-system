# Security report

- **Result:** PASS
- **Date:** 2026-11-28T08:46:25.398Z
- **Target:** http://localhost:3000

| Area | Check | Result | Details |
| --- | --- | --- | --- |
| Dependencies | No critical advisories (all dependencies) | PASS | {"info":0,"low":0,"moderate":0,"high":4,"critical":0,"total":4} |
| Dependencies | No unaccepted high/critical advisories in production dependencies | PASS | accepted: @prisma/config - CLI config loader; not reachable from requests; deepmerge-ts - Transitive of @prisma/config; merges static developer config only; effect - Transitive of @prisma/config; Schema.TemplateLiteral is not used with user input; prisma - CLI only; fix requires breaking Prisma 8 pre-release; never handles user input |
| Tests | Security test suite (tests/security) | PASS | 17 passed (17) |
| Live | X-Content-Type-Options: nosniff | PASS |  |
| Live | Clickjacking protection (X-Frame-Options / frame-ancestors) | PASS |  |
| Live | Referrer-Policy set | PASS | strict-origin-when-cross-origin |
| Live | X-Powered-By not disclosed | PASS |  |
| Live | HTML is never cached | PASS | no-store |
| Live | Version endpoint is not cacheable | PASS |  |
| Live | Service worker is always revalidated | PASS |  |
| Live | Signed-out access to /super-admin is redirected to sign-in | PASS | 307 /login?callbackUrl=%2Fsuper-admin |
| Live | Signed-out access to /super-admin/users is redirected to sign-in | PASS | 307 /login?callbackUrl=%2Fsuper-admin%2Fusers |
| Live | Signed-out access to /super-admin/licenses is redirected to sign-in | PASS | 307 /login?callbackUrl=%2Fsuper-admin%2Flicenses |
| Live | Signed-out access to /settings/users is redirected to sign-in | PASS | 307 /login?callbackUrl=%2Fsettings%2Fusers |
| Live | Signed-out access to /account is redirected to sign-in | PASS | 307 /login?callbackUrl=%2Faccount |
| Live | Signed-out access to /payments is redirected to sign-in | PASS | 307 /login?callbackUrl=%2Fpayments |
| Live | Signed-out backup export returns no data | PASS | 307 |
| Live | Session update without a session grants nothing | PASS | 400 |
| Live | Forged session update cannot change role, workspace, identity or 2FA state | PASS | before=VIEWER/workspace-default after=VIEWER/workspace-default |

