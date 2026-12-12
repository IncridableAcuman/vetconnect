# VetConnect — Phase C3 Real Backend Authentication & Refresh E2E Report

- **Date:** 2026-12-12
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Git HEAD inspected:** `a5d7e62` (`m6.5`, with uncommitted parallel-agent / Phase A / Phase B / Phase C1 / Phase C2 changes preserved)
- **Prerequisite status:** Phase C2 (`docs/audit/PHASE_C2_SECURITY_REMEDIATION_REPORT.md`) is **COMPLETE WITH LIMITATIONS** — all six C1 findings are remediated in the working tree; residual backend SCA advisories (20 runtime findings under Spring Boot 3.5.16) and per-instance in-memory rate-limiting limits remain documented for operator risk acceptance.
- **Mode:** Verification and E2E test suite addition only. No business features added, no authentication redesign, no security weakening, no files staged or committed.

---

## A. Executive Summary

### Scope
Phase C3 builds and executes an end-to-end verification suite exercising the real VetConnect authentication and refresh-token lifecycle against:
- Real HTTP requests over embedded Tomcat (`TestRestTemplate` and raw `java.net.URI` requests).
- Full Spring Boot 3.5.16 application context and Spring Security filter chain (`RateLimitFilter`, `CookieAuthCsrfFilter`, `JwtAuthenticationFilter`, CORS, `StrictHttpFirewall`).
- Real PostgreSQL 16 (`postgres:16-alpine` via Testcontainers) with Liquibase migrations (`003-create-identity-tables.yaml`).
- Real HS256 JWT generation/parsing (`JwtService`, jjwt 0.12.6), BCrypt(12) password hashing, SHA-256 refresh-token hashing, `HttpOnly` cookie creation/clearing (`RefreshCookieFactory`), and `SELECT ... FOR UPDATE` row locking.
- Frontend HTTP client & auth-flow compatibility tests (`apiClient.test.ts`, `auth-flow.test.tsx`).

### Final Verdict
**COMPLETE WITH LIMITATIONS** — All core backend authentication, refresh-token rotation, reuse detection, CSRF enforcement, development/production cookie attributes, and real PostgreSQL concurrency invariants are verified end-to-end with 0 failures and 0 skipped tests. Limitations are strictly external to the backend E2E verification scope (no live Nginx+TLS termination test with real certificates, no Playwright browser re-run in C3, and C2's documented backend SCA / fixed-window rate-limiter caveats).

### Test Infrastructure
- **Backend E2E harness:** `AbstractPostgresIntegrationTest` (`@SpringBootTest(webEnvironment = RANDOM_PORT)`, `@ActiveProfiles("test")`, `@ServiceConnection` singleton `postgres:16-alpine` Testcontainers container), plus `ProdProfileCookieSecurityE2ETest` booting the full application under `@ActiveProfiles("prod")` against the same PostgreSQL 16 container.
- **Shared HTTP helpers:** `IdentityApiTestSupport` (reused without modification).
- **Rate-limiting isolation:** `application-test.yml` disables `RateLimitFilter` globally (`vetconnect.rate-limit.enabled=false`) so E2E auth suites do not self-throttle, while `RateLimitIntegrationTest` enables it explicitly to verify real HTTP 429 enforcement.

---

## B. Authentication Coverage

Covered by `AuthLifecycleE2ETest`, `IdentityAuthIntegrationTest`, and `AuthTokenSecurityE2ETest`:

### 1. Registration (`POST /api/v1/auth/register`)
- **Successful registration (`201 Created`):** Persists normalized phone number (`+998XXXXXXXXX`) and lowercased email, returns `tokenType: "Bearer"`, `expiresInSeconds: 900`, `user.accountStatus: "ACTIVE"`, and default role `["USER"]`.
- **Password storage:** Verified directly in PostgreSQL `users.password_hash` — starts with BCrypt prefix `$2` and matches via `PasswordEncoder` (`BCryptPasswordEncoder(12)`), never stored in plaintext.
- **Duplicate rejection (`409 Conflict`):** Rejects duplicate phone numbers (`PHONE_NUMBER_ALREADY_REGISTERED`) and case-insensitive duplicate emails (`EMAIL_ALREADY_REGISTERED`).
- **Invalid input rejection (`400 Bad Request`):** Rejects invalid email format, password missing digits or letters, weak/short password, blank name, oversized name, and invalid phone format with `VALIDATION_ERROR`.
- **No secret leakage:** JSON body never contains raw password, `passwordHash`, `refreshToken`, or `tokenHash`.

### 2. Login (`POST /api/v1/auth/login`)
- **Successful login (`200 OK`):** Returns access token in JSON (`accessToken`, `tokenType: "Bearer"`, `expiresInSeconds: 900`) and issues refresh token exclusively via `Set-Cookie` (`HttpOnly`, `Path=/api/v1/auth`, `SameSite=Lax`). Refresh token does not appear anywhere in the JSON response.
- **Invalid credentials & enumeration resistance (`401 Unauthorized`):** Unknown phone, wrong password, and malformed phone all return identical generic error envelope (`code: "INVALID_CREDENTIALS"`, `message: "Invalid phone number or password"`).
- **Blank input validation (`400 Bad Request`):** Blank `phoneNumber` or `password` returns `VALIDATION_ERROR`.
- **Blocked account rejection (`403 Forbidden`):** `BLOCKED` accounts receive `ACCOUNT_BLOCKED` on login.
- **Inactive account note:** `AccountStatus` only defines `ACTIVE` and `BLOCKED` (`ck_users_account_status` in `003-create-identity-tables.yaml`); there is no separate `INACTIVE` or email-unverified state in the domain.
- **Error envelope contract:** Verified `success: false`, `timestamp`, `error.code`, and non-blank `error.message` across auth failures.

### 3. Authenticated Requests & Authorization
- **Valid JWT:** Grants access to `/api/v1/users/me` (`200 OK`).
- **Rejected JWT variants (`401 Unauthorized`):** Missing `Authorization` header, malformed token (`not-a-jwt`), expired JWT, wrong issuer, wrong signing key, tampered signature, tampered payload (`ADMIN` claim injection), `alg=none` unsigned JWT, validly signed JWT for unknown user UUID, and raw refresh token presented as Bearer token.
- **Role boundaries:** `USER` receives `403 FORBIDDEN` on `/api/v1/admin/identity/provider-applications` and `/api/v1/provider/veterinary-profile/me`; `ADMIN` receives `200 OK` on `/api/v1/admin/identity/provider-applications`.
- **Blocked account enforcement:** Blocking a user in PostgreSQL immediately blocks subsequent requests using an already-issued valid access token (`403 ACCOUNT_BLOCKED` in `JwtAuthenticationFilter`), blocks refresh attempts (`403 ACCOUNT_BLOCKED`), and revokes all active refresh tokens for that user in `refresh_tokens`.

### 4. Logout (`POST /api/v1/auth/logout`)
- **Token revocation in DB:** Sets `revoked_at` (non-null) and leaves `replaced_by_token_id` null in `refresh_tokens`.
- **Cookie clearing:** Emits `Set-Cookie: vetconnect_refresh=; Path=/api/v1/auth; Max-Age=0; Expires=...; HttpOnly; SameSite=Lax`.
- **Replay rejection:** Presenting the logged-out refresh token to `/api/v1/auth/refresh` returns `401 REFRESH_TOKEN_REUSE_DETECTED`.
- **Idempotency:** Repeating `POST /api/v1/auth/logout` with the already-revoked cookie, or calling logout with no cookie (and valid CSRF headers), returns `204 No Content` and still emits the cookie-clearing header.

---

## C. Refresh Token Coverage

Covered by `RefreshTokenLifecycleE2ETest`, `IdentityAuthIntegrationTest`, and `AuthTokenSecurityE2ETest`:

1. **Rotation & access-token issuance:** Valid refresh cookie rotates `T1 -> T2 -> T3`, returning a new JWT access token (accepted by `/api/v1/users/me`) and a new `Set-Cookie` value each time.
2. **Database persistence & hashing:** Verified directly against PostgreSQL `refresh_tokens`:
   - `token_hash` is the 64-character lowercase SHA-256 hex digest of the raw cookie value (`RefreshTokenGenerator.hash`), never plaintext.
   - `T1.revoked_at` is populated and `T1.replaced_by_token_id` points to `T2.id`.
   - `T2.revoked_at` is null until rotated to `T3`.
3. **Token family lineage & isolation:** Multi-step rotation (`T1 -> T2 -> T3`) preserves a single `family_id`, whereas a separate `login` creates an independent `family_id`.
4. **Reuse detection & family revocation:** Replaying consumed `T1` after `T1 -> T2 -> T3` returns `401 REFRESH_TOKEN_REUSE_DETECTED`. PostgreSQL verification confirms all 3 rows in Family A (`T1`, `T2`, `T3`) have `revoked_at IS NOT NULL`, `T3` is rejected with `401 REFRESH_TOKEN_REUSE_DETECTED`, and an independent login session (Family B) for the same user remains unrevoked (`revoked_at IS NULL`) and refreshes cleanly (`200 OK`).
5. **Expired token rejection:** Deterministically backdating `expires_at` in PostgreSQL causes `/api/v1/auth/refresh` to return `401 INVALID_REFRESH_TOKEN` and persist `revoked_at` on the expired row.
6. **Unknown / missing token rejection:** Unknown/forged cookie values and requests with no cookie at all return `401 INVALID_REFRESH_TOKEN`.

---

## D. CSRF and Cookie Coverage

Covered by `CsrfE2ETest`, `CookieAuthCsrfFilterTest`, `RefreshTokenLifecycleE2ETest`, and `ProdProfileCookieSecurityE2ETest`:

### CSRF Scenarios (Real HTTP via Tomcat + Spring Security + CORS + `CookieAuthCsrfFilter`)
- **Protected endpoints (`/api/v1/auth/refresh`, `/api/v1/auth/logout`):**
  - Missing `X-CSRF-Protection` header -> `403 CSRF_VALIDATION_FAILED` (DB token remains unrevoked).
  - Invalid `X-CSRF-Protection: 0` / `invalid` -> `403 CSRF_VALIDATION_FAILED` (DB token remains unrevoked).
  - Missing both `Origin` and `Referer` -> `403 CSRF_VALIDATION_FAILED`.
  - Foreign `Origin: https://evil.example` -> `403` (rejected by CORS before controller execution; DB token remains unrevoked).
  - Foreign `Referer: https://evil.example/attack` (without `Origin`) -> `403 CSRF_VALIDATION_FAILED`.
  - Allowed `Referer` (`http://localhost:5173/profile`) without `Origin` + `X-CSRF-Protection: 1` -> `200 OK`.
- **Path normalization & bypass attempts over real HTTP:**
  - `POST /api/v1/auth/refresh;x=1`, `/api/v1/auth/refresh/`, `/api/v1/auth/%72efresh`, `/api/v1/auth/logout;x=1`, `/api/v1/auth/logout/`, `/api/v1/auth/%6cogout` without CSRF headers all fail with `4xx` and leave the DB refresh token unrevoked.
- **Safe methods & intentional exclusions:**
  - `GET /api/v1/health` and `GET /api/v1/users/me` (with Bearer JWT) succeed without `X-CSRF-Protection`.
  - `POST /api/v1/auth/login` and `POST /api/v1/auth/register` are intentionally excluded from `CookieAuthCsrfFilter` because they authenticate via JSON credentials rather than ambient cookies.
  - All other state-changing endpoints use `Authorization: Bearer` headers (not cookies), so they are not vulnerable to cookie CSRF.

### Actual `Set-Cookie` Headers: Test/Dev vs Production Profile
| Attribute | `test` / `local` profile (`RefreshTokenLifecycleE2ETest`, `AuthLifecycleE2ETest`) | `prod` profile (`ProdProfileCookieSecurityE2ETest`) |
|---|---|---|
| Name | `vetconnect_refresh` | `vetconnect_refresh` |
| `HttpOnly` | Present | Present |
| `Secure` | Absent (`secure: false`) | **Present (`; Secure`, hard-coded in `application-prod.yml`)** |
| `SameSite` | `SameSite=Lax` | `SameSite=Lax` |
| `Path` | `Path=/api/v1/auth` | `Path=/api/v1/auth` |
| `Max-Age` / `Expires` | `Max-Age` in `604750..604800`s (7 days) + `Expires=...` | `Max-Age` in `604750..604800`s (7 days) + `Expires=...` |
| Logout clearing | `vetconnect_refresh=; Path=/api/v1/auth; Max-Age=0; HttpOnly; SameSite=Lax` | `vetconnect_refresh=; Path=/api/v1/auth; Max-Age=0; Secure; HttpOnly; SameSite=Lax` |
| CORS Origin enforcement | `http://localhost:5173` allowed | `https://app.vetconnect.uz` allowed; `http://localhost:5173` rejected (`403`) |

> **Note:** Observing `Secure` on the HTTP `Set-Cookie` header emitted by Spring Boot under `@ActiveProfiles("prod")` confirms backend configuration and `ProductionConfigurationGuard` enforcement; it does **not** by itself claim that public HTTPS/TLS is live (TLS is terminated by Nginx and requires operator-mounted certificates).

---

## E. Concurrency Results

Verified against real PostgreSQL 16 using `CyclicBarrier` synchronization (no sleeps, no in-memory locks substituting for DB locking):

1. **2-way concurrent refresh (`RefreshTokenConcurrencyIntegrationTest`):**
   - Requests: 2 concurrent `POST /api/v1/auth/refresh` calls with the same token synchronized via `CyclicBarrier(2)`.
   - HTTP results: **1 × `200 OK`**, **1 × `401 REFRESH_TOKEN_REUSE_DETECTED`**, **0 × `5xx`**.
   - Database results: `0` non-revoked tokens remaining for the user; replaying the winner's newly issued cookie also returns `401 REFRESH_TOKEN_REUSE_DETECTED`.
2. **5-way concurrent refresh burst (`RefreshTokenLifecycleE2ETest.fiveWayConcurrentRefreshBurstProducesAtMostOneRotationAndPreservesOtherFamily`):**
   - Requests: 5 concurrent `POST /api/v1/auth/refresh` calls with the same token synchronized via `CyclicBarrier(5)`, while a second independent login session (`separateFamilyId`) exists for the same user.
   - HTTP results: **1 × `200 OK`**, **4 × `401 REFRESH_TOKEN_REUSE_DETECTED`**, **0 × `5xx`**.
   - Database results: Contested family contains exactly **2 rows** (original + winner descendant) and **0 active rows** (`revoked_at IS NULL`), confirming no duplicate valid branches were created. The separate login family retains **1 active row** and refreshes cleanly (`200 OK`).

---

## F. Test Results

All final verification runs executed cleanly after the last edit to each codebase:

| Scope | Command | Result |
|---|---|---|
| Focused backend auth/refresh/CSRF/concurrency/architecture | `./gradlew cleanTest test --no-daemon --tests AuthLifecycleE2ETest --tests RefreshTokenLifecycleE2ETest --tests CsrfE2ETest --tests ProdProfileCookieSecurityE2ETest --tests IdentityAuthIntegrationTest --tests AuthTokenSecurityE2ETest --tests RefreshTokenConcurrencyIntegrationTest --tests RateLimitIntegrationTest --tests "com.vetconnect.identity.*" --tests ProductionConfigurationGuardTest --tests ModularArchitectureTest` | **PASS — 103 tests, 0 failures, 0 errors, 0 skipped** (58s) |
| Full backend suite (all unit + integration + E2E + architecture) | `./gradlew cleanTest test --no-daemon --max-workers=1` | **PASS — 67 test classes / 469 tests, 0 failures, 0 errors, 0 skipped** (2m 15s) |
| Architecture rules (`ModularArchitectureTest`) | Included in full & focused runs | **PASS — 5 tests, 0 failures, 0 skipped** |
| Frontend TypeScript typecheck | `cd frontend && npm run typecheck` | **PASS** (exit 0) |
| Frontend Vitest unit/integration suite (incl. `apiClient.test.ts` + `auth-flow.test.tsx`) | `cd frontend && npm test` | **PASS — 52 files / 353 tests, 0 failures, 0 skipped** |
| Diff whitespace check | `git diff --check` | **PASS** (exit 0) |

### Transient Observation Note
During an earlier full-suite run (`task-169`), `RateLimitIntegrationTest` failed once when its two allowed requests and third request straddled a UTC minute rollover (`InMemoryRateLimiter` uses fixed `PT1M` windows aligned via `Math.floorDiv(now, windowMillis) * windowMillis`), and earlier parallel-agent activity in the shared `backend/build` directory produced Gradle XML write contention. Both `RateLimitIntegrationTest` and the full 469-test suite passed cleanly with 0 failures and 0 skipped in the isolated sequential final runs (`task-149`, `task-180`).

---

## G. Remaining Risks

1. **Live Nginx + TLS termination not exercised:** `ProdProfileCookieSecurityE2ETest` verifies Spring Boot's `prod` profile (`Secure` cookie attribute, `ProductionConfigurationGuard`, strict CORS) over direct embedded Tomcat HTTP. End-to-end browser flows through `nginx.prod.conf.template` over real HTTPS certificates remain operator-verified at deployment time.
2. **Playwright browser suite not re-run in C3:** Frontend compatibility (`X-CSRF-Protection: 1`, `credentials: 'include'`, `Authorization: Bearer`, `401 -> refresh -> retry`, `401 -> redirect /login`) was verified in Vitest (`apiClient.test.ts`, `auth-flow.test.tsx`) with mocked `fetch` (`52 files / 353 tests`); Playwright browser execution against the live C2/C3 stack was not re-run in this phase.
3. **Concurrent `logout` vs `refresh` race (low severity):** `AuthService.refresh` uses `findByTokenHashForUpdate` (`PESSIMISTIC_WRITE`), whereas `AuthService.logout` uses non-locking `findByTokenHash`. Under an exact simultaneous `logout` + `refresh` race on the same token, `logout` could overwrite `replaced_by_token_id` to `null` while still leaving the token revoked (`revoked_at` set); if a descendant was already issued by `refresh`, `logout` does not revoke the descendant. Left unchanged per strict C3 scope (no auth redesign).
4. **Fixed-window boundary behavior (`InMemoryRateLimiter`):** Per-instance fixed windows allow up to 2× burst across a UTC minute boundary and can make `RateLimitIntegrationTest` boundary-sensitive if a test run straddles `:00.000` UTC.
5. **Backend SCA residual advisories:** 20 runtime findings under Spring Boot 3.5.16 documented in `docs/audit/PHASE_C2_SECURITY_REMEDIATION_REPORT.md` §7 remain pending operator risk acceptance and a future Spring Boot 4.x upgrade.

---

## H. Final Verdict

**COMPLETE WITH LIMITATIONS**

The real backend authentication lifecycle, refresh-token rotation and SHA-256 persistence, family-wide reuse detection, CSRF header/origin/path-normalization enforcement, `test` vs `prod` cookie security attributes, and PostgreSQL `SELECT ... FOR UPDATE` concurrency guarantees are all verified end-to-end against real PostgreSQL 16 and the full Spring Security filter chain (`469/469` backend tests, `5/5` architecture tests, `353/353` frontend tests, `0` failures, `0` skipped). Remaining limitations are limited to live TLS/Nginx runtime testing, Playwright re-execution, and the Phase C2 operational items listed in §G.

**Recommended next phase:** `PHASE C4 — INDEPENDENT FINAL SECURITY & RELEASE AUDIT`.
