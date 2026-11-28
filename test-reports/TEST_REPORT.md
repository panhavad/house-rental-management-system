# Test report

- **Result:** PASS
- **Date:** 2026-11-28T09:04:42.791Z
- **Commit:** `becb67b` (with uncommitted changes)
- **Node.js:** v26.13.0

## Summary

| Check | Result | Details | Time (s) |
| --- | --- | --- | --- |
| Type check (`tsc --noEmit`) | PASS | no errors | 16.1 |
| Lint (`eslint src`) | PASS | 0 errors, 1 warning(s) | 20.5 |
| Tests (`vitest`) | PASS | 45 passed, 0 failed, 0 skipped | 14.1 |

## Test files

| File | Passed | Failed |
| --- | --- | --- |
| `tests/integration/accounts.test.ts` | 15 | 0 |
| `tests/security/crypto-and-session.test.ts` | 7 | 0 |
| `tests/security/policy.test.ts` | 10 | 0 |
| `tests/unit/licensing-and-status.test.ts` | 8 | 0 |
| `tests/unit/totp.test.ts` | 5 | 0 |

## Test cases

### tests/integration/accounts.test.ts

- [pass] license keys (database) stores only a hash of each generated key
- [pass] license keys (database) reactivates an expired user and can only be redeemed once
- [pass] license keys (database) rejects revoked and unknown keys, and the Super Admin
- [pass] first user becomes administrator / Google sign-up rules makes the very first Google user the Super Admin
- [pass] first user becomes administrator / Google sign-up rules creates later self-registrations as pending workspace admins
- [pass] first user becomes administrator / Google sign-up rules refuses unknown Google emails when self sign-up is disabled
- [pass] two-factor enrollment refuses to restart enrollment (and silently disable 2FA) while 2FA is on
- [pass] two-factor enrollment only enables 2FA after a valid code, and stores the seed encrypted
- [pass] platform settings defaults to landing page on and Google SSO off
- [pass] platform settings encrypts the Google client secret and keeps it when the form leaves it empty
- [pass] backup restore cannot be used to escalate (security review fix) still restores an unmodified backup of the same workspace (existing feature)
- [pass] backup restore cannot be used to escalate (security review fix) rejects users with the SUPER_ADMIN role
- [pass] backup restore cannot be used to escalate (security review fix) pins every row to the restored workspace
- [pass] backup restore cannot be used to escalate (security review fix) rejects rows that reference another workspace's data
- [pass] backup restore cannot be used to escalate (security review fix) keeps live expiry/approval/2FA state for self-service restores

### tests/security/crypto-and-session.test.ts

- [pass] stored-secret encryption round-trips and never stores the plaintext
- [pass] stored-secret encryption rejects tampered ciphertext and a different AUTH_SECRET
- [pass] session update signing (privilege-escalation guard) accepts a fresh server-signed payload
- [pass] session update signing (privilege-escalation guard) ignores what a browser can send to /api/auth/session
- [pass] session update signing (privilege-escalation guard) rejects a signed payload whose contents were changed
- [pass] session update signing (privilege-escalation guard) rejects stale payloads
- [pass] rate limiting blocks after the limit within a window and recovers afterwards

### tests/security/policy.test.ts

- [pass] deployment policy (docker-compose.yml / Dockerfile) publishes no host ports and listens on 80 internally
- [pass] deployment policy (docker-compose.yml / Dockerfile) joins the external tunnel_net network
- [pass] deployment policy (docker-compose.yml / Dockerfile) builds the app locally and never pulls a pre-built app image
- [pass] deployment policy (docker-compose.yml / Dockerfile) contains no auto-updater
- [pass] UI policy uses no emoji characters anywhere in the source
- [pass] UI policy gives every labelled form field an icon
- [pass] server action authorization finds the server action modules
- [pass] server action authorization checks the caller in every exported server action
- [pass] backward compatibility marks every pre-existing user approved when adding account approval
- [pass] backward compatibility keeps new columns optional or defaulted so older rows stay valid

### tests/unit/licensing-and-status.test.ts

- [pass] license keys generates unique, unambiguous keys
- [pass] license keys matches keys typed by hand regardless of case, spaces or dashes
- [pass] license keys adds time on top of the remaining time, or from now when already expired
- [pass] license keys only accepts whole durations from 1 to 3650 days
- [pass] account restrictions never restricts the Super Admin
- [pass] account restrictions flags pending approval before expiry
- [pass] account restrictions flags expired accounts at and after the expiry instant
- [pass] account restrictions treats accounts without an expiry date as active (backward compatible)

### tests/unit/totp.test.ts

- [pass] TOTP (authenticator-app 2FA) matches the RFC 6238 reference vectors (last 6 digits)
- [pass] TOTP (authenticator-app 2FA) round-trips base32 and creates 160-bit secrets
- [pass] TOTP (authenticator-app 2FA) accepts the current code and one step of clock drift, but not two
- [pass] TOTP (authenticator-app 2FA) rejects malformed codes
- [pass] TOTP (authenticator-app 2FA) builds an otpauth URI that authenticator apps understand

