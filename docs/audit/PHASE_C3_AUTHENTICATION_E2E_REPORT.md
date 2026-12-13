# VetConnect — Phase C3 Real Backend Authentication & Refresh E2E Report

- **Date:** 2026-12-13 (independent re-verification run)
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Initial git state:** branch `main`, HEAD `9a80d99` ("c3 complated"), up to date with `origin/main`, **working tree clean** at pre-flight. The previous C3 suite and report were already committed in HEAD; this run independently re-executed all verification fresh, added registration/refresh rate-limit integration coverage (§7 gap), and re-ran the Playwright auth suite (§8 gap from the previous C3 report).
- **Prerequisite:** Phase C2 — **COMPLETE WITH LIMITATIONS** (`docs/audit/PHASE_C2_SECURITY_REMEDIATION_REPORT.md`); residual backend SCA advisories under Spring Boot 3.5.16 remain for operator risk acceptance (§11).
- **Mode:** Verification only. No business features, no authentication redesign, no Redis, no security weakening, nothing staged or committed, `.env` never accessed.

---

## 1. Initial Repository State & Parallel Changes

- Pre-flight: `git status --short` empty, `git diff --stat` empty, HEAD `9a80d99`, branch `main` == `origin/main`.
- During execution, a parallel agent modified 25 frontend files (styling/layout: `App.tsx`, router, pages, widgets, `tailwind.config.ts`, shared UI) starting 08:38 +05, and created an untracked `docs/audit/PHASE_C4_FINAL_RELEASE_AUDIT.md` at 08:53 +05. **These are not part of C3 and were preserved untouched.** All frontend runs in this report (Playwright, Vitest, typecheck, build) executed *with* those parallel changes present and passed.
- Files changed by this C3 run (working tree, uncommitted):
  - `backend/src/test/java/com/vetconnect/integration/RateLimitRegistrationRefreshIntegrationTest.java` *(new, 2 tests)*
  - `docs/audit/PHASE_C3_AUTHENTICATION_E2E_REPORT.md` *(this file, updated with fresh evidence)*

## 2. Test Infrastructure

- **Backend:** Real Spring Boot 3.5.16 app on embedded Tomcat (`RANDOM_PORT`), full Spring Security filter chain (`RateLimitFilter` → CORS/`StrictHttpFirewall` → `CookieAuthCsrfFilter` → `JwtAuthenticationFilter`), real PostgreSQL 16 (`postgres:16-alpine`, Testcontainers singleton in `AbstractPostgresIntegrationTest`, `@ServiceConnection`), Liquibase migrations, real HTTP via `TestRestTemplate` / raw `URI`, BCrypt(12), HS256 JWT (jjwt), SHA-256 refresh-token hashing, `SELECT ... FOR UPDATE` row locking.
- **Production profile:** `ProdProfileCookieSecurityE2ETest` boots the full app under `@ActiveProfiles("prod")` against the same PostgreSQL 16 container.
- **Rate limiting:** disabled globally in `application-test.yml`; dedicated tests enable it with low limits (2/min) against the real filter.
- **Frontend E2E:** isolated Compose project `vetconnect-e2e` (DB `vetconnect_e2e`, backend port 58080, access-token TTL `PT30S` for deterministic refresh), Playwright Chromium `desktop` project (1440×900), Vite dev server started by Playwright. The developer database, production, and the normal dev stack were never targeted. The isolated stack was torn down (`down -v`, project-scoped) after the run.
- All Gradle runs sequential with `--max-workers=1`; no simultaneous Gradle/Testcontainers processes.

## 3. Registration & Login Results

Covered by `AuthLifecycleE2ETest` (9 tests), `IdentityAuthIntegrationTest` (13), `AuthTokenSecurityE2ETest` (5) — all executed this run, 0 failures.

- **Registration `201`:** normalized phone/email (lowercased), `tokenType: Bearer`, `expiresInSeconds: 900`, `accountStatus: ACTIVE`, default role `["USER"]`; refresh token only via `Set-Cookie`, never in JSON.
- **Password storage:** PostgreSQL `users.password_hash` starts with `$2` (BCrypt) and matches via `PasswordEncoder`; plaintext never stored or echoed.
- **Duplicate rejection `409`:** duplicate phone (`PHONE_NUMBER_ALREADY_REGISTERED`) and case-insensitive duplicate email (`EMAIL_ALREADY_REGISTERED`).
- **Invalid input `400 VALIDATION_ERROR`:** bad email, weak/no-digit/no-letter/short password, blank/oversized name, invalid phone.
- **Login `200`:** access token in JSON, refresh token exclusively in HttpOnly cookie; body never contains the raw refresh value, password, `passwordHash`, or `tokenHash`.
- **Invalid credentials `401 INVALID_CREDENTIALS`** with identical generic message ("Invalid phone number or password") for wrong password, unknown phone (login is phone-based; there is no email-login path), and malformed phone — enumeration-resistant.
- **Blocked account `403 ACCOUNT_BLOCKED`** on login (`IdentityAuthIntegrationTest`), and blocking in PostgreSQL immediately rejects already-issued access tokens (`403`, `JwtAuthenticationFilter`) and refresh attempts, revoking all active refresh tokens for the user.

## 4. JWT Authentication Results

- **Valid JWT** → `200` on `/api/v1/users/me`.
- **Rejected `401 UNAUTHORIZED`:** missing header, malformed (`not-a-jwt`), **expired** (deterministically crafted, no sleeps, no stack-trace leakage), wrong issuer, wrong signing key, tampered signature, tampered payload (ADMIN-claim injection), `alg=none`, validly-signed token for unknown user UUID, raw refresh token presented as Bearer.
- **Role restrictions:** `USER` → `403 FORBIDDEN` on `/api/v1/admin/identity/provider-applications` and `/api/v1/provider/veterinary-profile/me`; `ADMIN` → `200` on the admin endpoint.
- **Blocked account:** see §3.

## 5. Refresh Rotation, Reuse & Revocation Results

Covered by `RefreshTokenLifecycleE2ETest` (4 tests) — executed this run, 0 failures. All assertions against real HTTP responses **and** PostgreSQL rows (`refresh_tokens`):

1. **Rotation:** `T1 → T2 → T3`, each step returns a new access token (immediately accepted by `/api/v1/users/me`) and a new `Set-Cookie` value.
2. **Hashed persistence:** `token_hash` = 64-char lowercase SHA-256 hex of the raw cookie; raw values never stored (verified by query).
3. **Chain linkage:** `T1.revoked_at` set, `T1.replaced_by_token_id = T2.id`; single `family_id` preserved across rotations; a separate login creates an independent family.
4. **Reuse detection:** replaying consumed `T1` → `401 REFRESH_TOKEN_REUSE_DETECTED`; **all 3 family rows revoked** in PostgreSQL, latest descendant `T3` also rejected, independent Family B untouched (still refreshes `200`). Logout-revoked tokens replay → `401 REFRESH_TOKEN_REUSE_DETECTED`.
5. **Expiration:** token deterministically backdated in PostgreSQL → `401 INVALID_REFRESH_TOKEN`, row persisted as revoked.
6. **Unknown/missing:** forged cookie and cookie-less refresh → `401 INVALID_REFRESH_TOKEN`.
7. **Logout:** `204`, DB row `revoked_at NOT NULL`, `replaced_by_token_id NULL`, clearing cookie emitted; idempotent (repeat/cookie-less logout still `204` + clearing header).

## 6. Concurrency Behavior (PostgreSQL 16, deterministic `CyclicBarrier`, no sleeps)

- **2-way burst** (`RefreshTokenConcurrencyIntegrationTest`): same cookie submitted simultaneously → **1 × `200`**, **1 × `401 REFRESH_TOKEN_REUSE_DETECTED`**, 0 × 5xx. DB: **0 active tokens** for the user; replaying the winner's new cookie → `401 REFRESH_TOKEN_REUSE_DETECTED`.
- **5-way burst** (`RefreshTokenLifecycleE2ETest`): **1 × `200`**, **4 × `401 REFRESH_TOKEN_REUSE_DETECTED`**, 0 × 5xx. Contested family: exactly 2 rows (original + winner descendant), **0 active** — no duplicate valid branches. A separate login family for the same user retains 1 active row and refreshes cleanly.

**Documented C2 behavior (unchanged):** the losing request's reuse detection revokes the whole family, so **the winner's just-issued token does not remain usable** — a legitimate double-submit logs the user out. This is strict-by-design (no grace window, which would weaken reuse detection); verified as-is, not altered.

## 7. Cookie Headers & CSRF Results

Covered by `CsrfE2ETest` (4), `ProdProfileCookieSecurityE2ETest` (1), `CookieAuthCsrfFilterTest` (10) — executed this run, 0 failures. Actual `Set-Cookie` attributes asserted on real HTTP responses:

| Attribute | `test`/`local` profile | `prod` profile |
|---|---|---|
| Name / Path | `vetconnect_refresh` / `Path=/api/v1/auth` | same |
| `HttpOnly` | present | present |
| `Secure` | absent (`secure: false`) | **present** (`; Secure`, hard-coded in `application-prod.yml`, enforced by `ProductionConfigurationGuard`) |
| `SameSite` | `Lax` | `Lax` |
| `Max-Age` / `Expires` | `Max-Age ∈ [604750, 604800]` (7 d) + `Expires` | same |
| Logout clearing | `vetconnect_refresh=; Path=/api/v1/auth; Max-Age=0; HttpOnly; SameSite=Lax` | adds `; Secure` |
| CORS origin | `http://localhost:5173` allowed | `https://app.vetconnect.uz` allowed; localhost origin → `403` |

> `Secure` on the header emitted over local test HTTP proves backend `prod` configuration + guard enforcement; it does not claim live public TLS (terminated by Nginx with operator certificates).

**CSRF (refresh & logout, real HTTP through Tomcat + CORS + firewall + filter):**
- Missing `X-CSRF-Protection` → `403 CSRF_VALIDATION_FAILED`; invalid value (`0`/`invalid`) → `403`; valid header but missing Origin+Referer → `403`; foreign Origin → `403` (CORS); foreign Referer → `403`. In every rejection the DB token remains **unrevoked**.
- Valid header + allowed `Referer` (no Origin) → refresh `200` (rotation persisted); valid header + allowed Origin → logout `204` (revoked).
- **Path bypass attempts** without CSRF — `/api/v1/auth/refresh;x=1`, `/api/v1/auth/refresh/`, `/api/v1/auth/%72efresh`, `/api/v1/auth/logout;x=1`, `/api/v1/auth/logout/`, `/api/v1/auth/%6cogout` — all rejected `4xx`, token untouched (servlet-normalized matching via `UrlPathHelper`, trailing-slash normalization).
- Safe methods and bearer-authenticated endpoints need no CSRF header; login/register are intentionally excluded (JSON credentials, not ambient cookies).

## 8. Rate-Limiting Compatibility

Real C2 limiter (`RateLimitFilter` + `InMemoryRateLimiter`, enabled with 2 req/min in tests; production defaults: auth 10/min, refresh 30/min per client IP, Nginx edge zones on top):

- **Login** (`RateLimitIntegrationTest`, pre-existing): `401, 401`, then **`429 RATE_LIMIT_EXCEEDED`** with `Retry-After`.
- **Registration** *(new this run, `RateLimitRegistrationRefreshIntegrationTest`)*: register + failed login share the single `auth` bucket → third auth call `429` (+`Retry-After`, `X-RateLimit-Limit: 2`, `X-RateLimit-Remaining: 0`, code `RATE_LIMIT_EXCEEDED`); throttled user provably **not persisted** in PostgreSQL.
- **Refresh** *(new this run)*: two legitimate refreshes `200` (rotation works normally under the limit); third → `429` with the same headers/body. Critically, the `429` is produced by the filter **before** the controller, so the presented token is **not consumed** (`revoked_at IS NULL` in DB) — the client can retry the same token after the window resets.
- **Frontend compatibility (code-verified, `apiClient.ts`):** refresh is single-flight (`refreshPromise` coalesces concurrent callers); a `401` triggers exactly one refresh + one retry (no recursion on the retried response → **no authentication loops**). A `429` refresh response is treated like any failed refresh: local session cleared, fail-closed redirect to login — no loop, no retry storm, no `Retry-After` honoring. Login/register `429` surfaces as `ApiClientError(429, RATE_LIMIT_EXCEEDED)`. Normal browser refresh volume (15-min access TTL + single-flight) is far below the 30/min refresh budget; the residual risk is many users sharing one egress IP (NAT) — see §10.
- Unit coverage: `InMemoryRateLimiterTest` (4), `RateLimitFilterTest` (8) — executed this run, 0 failures (trusted-proxy right-most-hop behavior, spoofed `X-Forwarded-For` ignored when untrusted, independent buckets, CORS on rejection).

## 9. Frontend E2E Results (Playwright, isolated)

`frontend/e2e/auth.spec.ts`, `desktop` project, against the isolated `vetconnect-e2e` stack — **7/7 passed (23.0s)**, workers=1, retries=0:

1. Registration via UI lands on authenticated dashboard
2. Successful login via UI
3. Invalid credentials stay on login with alert
4. Protected route redirects anonymous users to login
5. Logout returns to login; revoked refresh cannot restore the session (failed-refresh redirect)
6. Session restored after full page reload via refresh cookie
7. `401` recovers through automatic refresh and retry (deterministic via 30 s access TTL)

The full M06.6B suite was intentionally not duplicated (per C3 scope); responsive projects were not run.

## 10. Exact Test Counts (this run, sequential, `--max-workers=1`)

| Batch | Command scope | Result |
|---|---|---|
| New rate-limit integration | `RateLimitRegistrationRefreshIntegrationTest` + `RateLimitIntegrationTest` | **PASS — 3 tests** (2 new + 1 existing) |
| Identity unit + auth E2E | `com.vetconnect.identity.*` (54) + `IdentityAuthIntegrationTest` (13) + `AuthLifecycleE2ETest` (9) + `AuthTokenSecurityE2ETest` (5) | **PASS — 81 tests, 0 failures/errors/skipped** (11 classes) |
| Refresh lifecycle + concurrency | `RefreshTokenLifecycleE2ETest` (4) + `RefreshTokenConcurrencyIntegrationTest` (1) | **PASS — 5 tests, 0 failures** |
| CSRF / prod cookie / guard / limiter units | `CsrfE2ETest` (4) + `ProdProfileCookieSecurityE2ETest` (1) + `ProductionConfigurationGuardTest` (7) + `InMemoryRateLimiterTest` (4) + `RateLimitFilterTest` (8) | **PASS — 24 tests, 0 failures** |
| **Full backend suite** | `./gradlew cleanTest test --max-workers=1` | **PASS — 68 classes / 471 tests, 0 failures, 0 errors, 0 skipped** (2m 50s; 469 prior + 2 new) |
| Frontend unit tests | `npm test` | **PASS — 52 files / 353 tests** |
| Frontend typecheck | `npm run typecheck` | **PASS** |
| Frontend build | `npm run build` | **PASS** (pre-existing >500 kB chunk warning only) |
| Playwright auth E2E | `npx playwright test e2e/auth.spec.ts --project=desktop` (isolated stack) | **PASS — 7/7** |
| Whitespace | `git diff --check` | **PASS** (exit 0) |

**Failures:** none in any final run. **Skipped:** 0 backend tests (full-suite XML: `skipped=0` in all 68 classes). No test was skipped, weakened, or retried-to-pass. (The previous C3 run's transient fixed-window minute-rollover flake in `RateLimitIntegrationTest` did not recur; the same theoretical boundary sensitivity applies to the new rate-limit tests — three sub-second local calls straddling a UTC minute boundary would reset the fixed window. Documented in §11, not observed.)

## 11. Remaining Limitations & Risks

1. **Live Nginx + TLS not exercised:** `prod`-profile cookie/CORS/guard behavior is verified over embedded-Tomcat HTTP; end-to-end browser flow through `nginx.prod.conf.template` with real certificates remains operator-verified at deployment.
2. **Concurrent `logout` vs `refresh` race (low severity, documented, unchanged per scope):** `AuthService.refresh` uses `findByTokenHashForUpdate` (`PESSIMISTIC_WRITE`) whereas `AuthService.logout` uses non-locking `findByTokenHash` (`AuthService.java:119-120` vs `:171-176`). In an exact simultaneous race, `logout` could overwrite `replaced_by_token_id` to null on the shared token while a `refresh`-issued descendant survives. Reproduction requires winning a sub-millisecond interleaving; not exercised deterministically in C3.
3. **Fixed-window limiter:** per-instance in-memory windows (no Redis, by design) allow up to 2× burst across a UTC-minute boundary and reset on restart; scale-out multiplies the allowance (Nginx remains the shared edge limiter). `Retry-After` exists at the app layer but not on Nginx-generated 429s.
4. **Refresh `429` UX:** frontend fails closed (local logout) on a throttled refresh instead of honoring `Retry-After`; the DB token itself survives for retry after window reset, but the browser session does not. Only reachable when >30 refreshes/min originate from one client IP (e.g. large NAT population or a misbehaving client), given single-flight refresh.
5. **Backend SCA residual (carried from C2 §7):** 20 production advisories (7 critical) in Spring Boot 3.5.16's dependency set — scanner findings requiring reachability verification / planned Spring Boot 4.x upgrade; operator risk acceptance required.
6. **Playwright scope:** auth spec only (7 tests, desktop/1440×900), isolated stack; full M06.6B business suites and responsive projects not re-run (out of C3 scope, previously green in M06.6).
7. **Parallel working tree:** 25 frontend files + a C4 draft changed during this run by another agent; frontend results above include those changes (all green), but attribution of future frontend diffs belongs to that workstream.

## 12. Final Verdict

**COMPLETE WITH LIMITATIONS**

Every C3 objective was executed against the real backend this run: registration/login (BCrypt, duplicate/unknown/blocked handling, no refresh-in-JSON), JWT valid/missing/invalid/expired/tampered/role/blocked matrix, refresh rotation with hashed persistence and family-wide reuse revocation, deterministic PostgreSQL concurrency (2-way and 5-way; winner's token invalidated by family revocation — documented C2 behavior), CSRF incl. encoded/`;`-param/trailing-slash bypass attempts, `test` vs `prod` cookie attributes from actual response headers, real-HTTP rate limiting for login **and** registration **and** refresh (429 without token consumption; frontend single-flight/no-loop compatibility), and isolated Playwright auth E2E (7/7). Totals: **471/471 backend, 353/353 frontend unit, 7/7 Playwright, 0 skipped, 0 failures.** Limitations are confined to live-TLS/Nginx deployment testing, the documented logout/refresh race, fixed-window limiter characteristics, and C2's SCA residuals (§11).

**Recommended next phase:** `PHASE C4 — INDEPENDENT FINAL SECURITY & RELEASE AUDIT` (not started here; note a parallel C4 draft already exists in the working tree from another workstream).
