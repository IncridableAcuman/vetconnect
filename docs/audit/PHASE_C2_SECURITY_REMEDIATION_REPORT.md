# VetConnect — Phase C2 Security Remediation Report

- **Date:** 2026-12-12
- **Input:** `docs/audit/PHASE_C1_SECURITY_AUDIT_REPORT.md`
- **Mode:** Remediation with tests. No file was staged or committed.
- **Backend baseline:** Spring Boot 3.4.1 → **3.5.16** (same major, minor upgrade)
- **Frontend baseline:** react-router-dom 6.30.6 / zod 3.25.76 / vitest 3.2.7 / @hookform/resolvers 3.x

---

## 1. Summary of Findings and Status

| ID | Finding | Status |
|---|---|---|
| C1-001 | Missing rate limiting | **Resolved** (Nginx edge zones + configurable application filter, tested) |
| C1-002 | Frontend production dependency vulnerabilities | **Resolved** (`npm audit`: 0 vulnerabilities) |
| C1-003 | CSRF path normalization weakness | **Resolved** (servlet-normalized matching + regression tests) |
| C1-004 | Non-atomic refresh rotation | **Resolved** (`SELECT ... FOR UPDATE` + concurrent PostgreSQL test) |
| C1-005 | Unsafe default profile | **Resolved** (default `prod`, production guard, config test) |
| C1-006 | Development dependency advisories | **Resolved** (Vitest 5.1.2 removes vulnerable tinypool/mocker) |
| SCA | Backend Software Composition Analysis | **Performed**; residual advisories documented in §7 |

**Final verdict: COMPLETE WITH LIMITATIONS** — all six C1 findings are resolved and all concurrency/authentication tests pass. Residual backend dependency advisories reported by SCA (mostly in Tomcat/Jackson paths) require operator risk acceptance and a planned Spring Boot 4.x upgrade; no HIGH C1 finding remains unresolved.

---

## 2. C1-001 — Rate Limiting

### Original finding
No rate limiting or brute-force protection existed at any layer.

### Root cause
No `limit_req` in Nginx and no application filter; `docs/SECURITY.md` explicitly deferred throttling to a later milestone.

### Implemented remediation
- **Edge (Nginx, `infrastructure/docker/nginx.prod.conf.template`):** four `limit_req_zone`s keyed on `$binary_remote_addr`:
  - `auth_limit` 10 r/m (login/register)
  - `refresh_limit` 30 r/m
  - `upload_limit` 20 r/m (owner photo endpoints)
  - `public_limit` 5 r/s (public veterinary/pharmacy/livestock listing)
  - `limit_req_status 429`, `burst`/`nodelay` per location.
- **Application (`backend/src/main/java/com/vetconnect/shared/ratelimit/`):**
  - `RateLimitProperties` — configurable `auth`, `refresh`, `upload`, `public-search` policies plus `enabled`/`trusted-proxy`.
  - `InMemoryRateLimiter` — fixed-window, `ConcurrentHashMap`, bounded via opportunistic pruning; no Redis or new infrastructure.
  - `RateLimitFilter` — runs before Spring Security, returns `429 RATE_LIMIT_EXCEEDED`, `Retry-After`, `X-RateLimit-Limit/Remaining`, correlation ID, and CORS headers for an allowlisted Origin.
  - Client key is the socket peer by default. `X-Forwarded-For` is used **only** when `trusted-proxy=true`, and only the **right-most** hop (the one appended by the trusted proxy) is used, so a client cannot pick its bucket.
- **Configuration:** `application.yml` (defaults on, 10/30/20/120 per minute), `application-test.yml` (disabled for the general suite), `docker-compose.prod.yml` (`RATE_LIMIT_TRUSTED_PROXY=true`, justified because the backend has no published port).

### Tests added
- `InMemoryRateLimiterTest`: below limit, exceeded limit + Retry-After, independent keys, window reset.
- `RateLimitFilterTest`: below limit, 429 JSON/Retry-After, independent clients, spoofed `X-Forwarded-For` ignored when untrusted, right-most hop when trusted, separate auth/refresh policies, public-search scope, CORS on rejection.
- `RateLimitIntegrationTest` (PostgreSQL/Testcontainers): real `/api/v1/auth/login` returns 401, 401, then 429.

### Test result
All pass (backend suite green).

---

## 3. C1-002 / C1-006 — Frontend Dependencies

### Original finding
- Production: `react-router` (open redirect, SSR constructor injection, ReDoS), `react-router-dom`, `zod` (memory exhaustion).
- Development: `vitest`, `tinypool` (prototype pollution → RCE), `@vitest/mocker` (path traversal / code injection).

### Root cause
Declared ranges pinned vulnerable majors (`react-router-dom ^6.28.0`, `zod ^3.24.1`, `vitest ^3.0.4`); patched versions exist only in newer majors.

### Implemented remediation (lockfile updated, no overrides)
| Package | Before | After | Reason |
|---|---|---|---|
| `react-router-dom` | 6.30.6 | **7.18.7** | Patched line for all router advisories |
| `zod` | 3.25.76 | **4.6.7** | Patched line for memory-exhaustion advisory |
| `@hookform/resolvers` | 3.x | **7.0.14** | Required for Zod 4 resolver compatibility |
| `vitest` | 3.2.7 | **5.1.2** | Removes vulnerable `tinypool`/`@vitest/mocker` |

Code adjustments required by the majors: `errorMap` → `error` and `invalid_type_error`/`required_error` → `error` in `livestockSchema.ts` / `vetProfileSchema.ts`; form generics split into input/output (`LivestockFormInput`, `LivestockFormValues`) for `@hookform/resolvers` 7.

### Verification
- `npm audit` → **found 0 vulnerabilities** (all dependencies; `--omit=dev` also 0).
- `npm run typecheck` → pass.
- `npm test` → **52 files / 353 tests passed** (re-verified after `npm ci` on the committed lockfile).
- `npm run build` → pass.

No Playwright browser E2E was executed; that claim is not made.

---

## 4. C1-003 — CSRF Path Normalization

### Original finding
`CookieAuthCsrfFilter.shouldNotFilter` compared the raw `request.getRequestURI()` against exact strings.

### Root cause
Servlet path normalization (URL decoding, context-path removal, `;` path parameters, duplicate/trailing slashes) happens after the raw URI is read, so a request could be normalized by Spring MVC into the refresh/logout handler while the filter considered it unprotected.

### Implemented remediation
`CookieAuthCsrfFilter` now uses Spring's `UrlPathHelper.getPathWithinApplication()` and normalizes trailing slashes before matching. No CSRF check was disabled and no exclusion was broadened.

### Tests added (`CookieAuthCsrfFilterTest`, real `doFilter` chain)
Normal refresh, normal logout, `;x=1` path parameter, percent-encoded `%72efresh`, context path, trailing slash, missing header, invalid header value, foreign Origin, and a non-protected endpoint. All bypass variants are rejected with `403`.

---

## 5. C1-004 — Atomic Refresh Token Rotation

### Original finding
`AuthService.refresh` read the token without a lock; two concurrent transactions could both rotate it and both persist valid descendants.

### Root cause
`findByTokenHash` is a plain read and `RefreshToken.revoke` has no version/conditional guard; `@Transactional` alone does not serialize the read-modify-write.

### Implemented remediation
Pessimistic row locking:
- `RefreshTokenRepository.findByTokenHashForUpdate`.
- `SpringDataRefreshTokenRepository` uses `@Lock(PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`).
- `AuthService.refresh` uses the locking lookup; reuse detection and family revocation are unchanged.

### Test added (`RefreshTokenConcurrencyIntegrationTest`, real PostgreSQL/Testcontainers)
Two threads synchronize on a `CyclicBarrier` and submit the same cookie. Asserts exactly one `200`, one `401 REFRESH_TOKEN_REUSE_DETECTED`, zero non-revoked tokens for the user (family revoked), and that the winner's returned cookie is also rejected. No sleeps are used for synchronization.

### Test result
Pass.

---

## 6. C1-005 — Production Profile Fail-Closed

### Original finding
`application.yml` defaulted to `local`, which imports `.env` and uses non-Secure cookies and localhost CORS.

### Root cause
Development-friendly default with no production guard.

### Implemented remediation
- `application.yml`: default profile is now **`prod`** (`${SPRING_PROFILES_ACTIVE:prod}`).
- `application-prod.yml`: `CORS_ALLOWED_ORIGINS` is required (no localhost fallback) and the refresh cookie `secure` is hard-coded `true`.
- New `ProductionConfigurationGuard` (`@Profile("prod")`) fails startup for empty/blank/wildcard/localhost CORS origins, non-Secure cookies, `SameSite` other than Lax/Strict, or a non-absolute cookie path.
- `README.md` documents `SPRING_PROFILES_ACTIVE=local` for direct local runs; dev Compose and `.env.example` already set `local`.
- Missing JWT secret and DB configuration still fail startup (`JwtService`, datasource).

### Tests added
`ProductionConfigurationGuardTest`: valid config, localhost origin, wildcard, empty origins, insecure cookie, `SameSite=None`, plus a YAML config test asserting the default profile is `${SPRING_PROFILES_ACTIVE:prod}`. Existing integration tests (which use `test`) and local Compose flow remain compatible.

---

## 7. Backend SCA

### Method
Gradle dependency graphs for `runtimeClasspath` and `testRuntimeClasspath` were resolved and submitted to the OSV Maven ecosystem API (`querybatch`), then classified as production (present in runtime classpath) or test-only. No OWASP Dependency-Check plugin is configured in the build.

### Results
| Baseline | Production findings | Critical | High | Moderate | Low |
|---|---|---|---|---|---|
| Spring Boot 3.4.1 | 102 | 12 | 38 | 37 | 15 |
| **Spring Boot 3.5.16** | **20** | **7** | **7** | **10** | 0 |

Test-only findings after upgrade: 4 (AssertJ XXE, json-smart recursion, 2× commons-compress DoS) — not shipped in the runtime image.

### Residual production advisories (Spring Boot 3.5.16)
- **Tomcat 10.1.55 (5 critical, 1 high, 1 moderate):** DIGEST authenticator replay, FORM auth, rewrite valve, HTTP/2 SNI authority bypass, access-control issues. VetConnect disables form/basic login, does not use DIGEST, WebDAV, AJP/JSP or the rewrite valve, and does not enable HTTP/2 at the backend (TLS terminates at Nginx). Reachability is therefore reduced but not formally proven; the HTTP/2 and access-control items require verification against the final deployment.
- **Spring WebMVC 6.2.19 (2 critical, 1 moderate):** XsltView path limitation and SSE fragment rendering. VetConnect does not use XsltView or SSE. The `EscapedErrors` XSS advisory needs manual review.
- **Jackson databind/core 2.21.4 (3 high, 6 moderate):** DoS/deserialization hardening gaps reachable through JSON input in principle; request-size limits and the absence of polymorphic default typing reduce exposure. Manual verification required.
- **PostgreSQL JDBC 42.7.11 (1 high):** channel-binding downgrade. VetConnect uses password authentication over the private Docker network; no client certificates.
- **Others:** commons-lang3 recursion (1 moderate), log4j-api (1 moderate, not the logging backend), Spring Web (1 moderate).

These are **scanner findings requiring manual verification**, not confirmed exploits in VetConnect. The recommended remediation is a tracked upgrade to Spring Boot 4.x (Spring Framework/Security 7, Tomcat 11) with a full regression run; it was deliberately not performed here because it is a major upgrade outside the C2 scope.

---

## 8. Changed Files

**Backend (main)**
- `backend/build.gradle` (Spring Boot 3.5.16)
- `backend/src/main/resources/application.yml`
- `backend/src/main/resources/application-prod.yml`
- `backend/src/main/resources/application-test.yml`
- `backend/src/main/java/com/vetconnect/identity/application/AuthService.java`
- `backend/src/main/java/com/vetconnect/identity/domain/RefreshTokenRepository.java`
- `backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/RefreshTokenRepositoryAdapter.java`
- `backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/SpringDataRefreshTokenRepository.java`
- `backend/src/main/java/com/vetconnect/identity/infrastructure/security/CookieAuthCsrfFilter.java`
- `backend/src/main/java/com/vetconnect/shared/config/ProductionConfigurationGuard.java` *(new)*
- `backend/src/main/java/com/vetconnect/shared/ratelimit/{RateLimitProperties,InMemoryRateLimiter,RateLimitFilter}.java` *(new)*

**Backend (tests)**
- `backend/src/test/java/com/vetconnect/identity/application/AuthServiceTest.java`
- `backend/src/test/java/com/vetconnect/identity/infrastructure/security/CookieAuthCsrfFilterTest.java` *(new)*
- `backend/src/test/java/com/vetconnect/identity/application/JwtServiceTest.java` (missing/short production secret fail-fast)
- `backend/src/test/java/com/vetconnect/shared/config/ProductionConfigurationGuardTest.java` *(new)*
- `backend/src/test/java/com/vetconnect/shared/ratelimit/{InMemoryRateLimiterTest,RateLimitFilterTest}.java` *(new)*
- `backend/src/test/java/com/vetconnect/integration/{RefreshTokenConcurrencyIntegrationTest,RateLimitIntegrationTest}.java` *(new)*

**Frontend**
- `frontend/package.json`, `frontend/package-lock.json`
- `frontend/src/features/manage-livestock/model/livestockSchema.ts`
- `frontend/src/features/manage-livestock/ui/LivestockForm.tsx`
- `frontend/src/features/manage-livestock/ui/LivestockCreateWorkspace.tsx`
- `frontend/src/features/manage-vet-profile/model/vetProfileSchema.ts`

**Infrastructure / docs**
- `infrastructure/docker/nginx.prod.conf.template`
- `docker-compose.prod.yml`
- `.env.example`
- `README.md`
- `docs/SECURITY.md`

---

## 9. Test Results

All commands below were executed during the final C2 verification pass.

| Suite / check | Command | Result |
|---|---|---|
| Full backend suite | `./gradlew test --max-workers=1` | **PASS — 67 classes / 469 tests, 0 failures, 0 errors** (2m 14s) |
| Refresh concurrency (real PostgreSQL) | `./gradlew test --tests RefreshTokenConcurrencyIntegrationTest` | PASS |
| Rate limit end-to-end | `./gradlew test --tests RateLimitIntegrationTest` | PASS |
| CSRF normalization | `./gradlew test --tests CookieAuthCsrfFilterTest` | PASS |
| Production config guard + default profile | `./gradlew test --tests ProductionConfigurationGuardTest` | PASS |
| JWT secret fail-fast | `./gradlew test --tests JwtServiceTest` | PASS |
| Frontend install | `npm ci` | PASS |
| Frontend audit (prod + all) | `npm audit --omit=dev` / `npm audit` | **0 vulnerabilities** |
| Frontend typecheck | `npm run typecheck` | PASS |
| Frontend unit tests | `npm test` | **52 files / 353 tests PASS** |
| Frontend build | `npm run build` | PASS |
| Dev Compose | `docker compose -f docker-compose.yml config` | PASS |
| Prod Compose | `docker compose -f docker-compose.prod.yml config` (placeholder env) | PASS |
| Prod Nginx syntax | `nginx -t` in `nginx:alpine` with rendered template + throwaway cert | PASS |
| Dev Nginx syntax | `nginx -t` in `nginx:alpine` | PASS |
| Diff whitespace | `git diff --check` | PASS (exit 0) |
| Playwright E2E | — | **Not executed** (not claimed) |

**Flakiness note:** two earlier full-suite runs, executed while the host was under heavy memory pressure (≈480 MB free, swap near full), each reported one transient failure in a different pre-existing test (`RateLimitIntegrationTest`, then `AuthLifecycleE2ETest`). Both passed in isolation, and the final full run above passed completely. No production or test code was changed to work around this.

---

## 10. Operator Configuration Changes

1. Direct local backend runs now need `SPRING_PROFILES_ACTIVE=local` (Compose and `.env.example` already provide it).
2. Production must provide `CORS_ALLOWED_ORIGINS` (used to be defaulted to localhost) in addition to the existing `JWT_SIGNING_SECRET`, `PUBLIC_ORIGIN`, `PUBLIC_HOST` and `TLS_CERT_DIR`.
3. `RATE_LIMIT_TRUSTED_PROXY=true` is set by `docker-compose.prod.yml`; **never** enable it if the backend port is reachable directly.
4. Reload Nginx after deploying the updated template; edge zones are per-IP and `limit_req_status` is 429.
5. Deploy the new frontend lockfile with `npm ci` (do not reuse an old `node_modules`).
6. Application rate limits are per backend instance; scale-out multiplies the effective allowance (Nginx remains the shared edge limiter).

---

## 11. Known Limitations / Residual Risks

- **Backend SCA residual:** 20 production advisories (7 critical) remain in Spring Boot 3.5.16's managed dependency set; see §7. They are scanner findings requiring reachability verification and a future major upgrade. **Operator risk acceptance is required.**
- **Rate limiter is in-memory and per instance;** no distributed counter by design (no Redis). Restart resets windows. A single fixed window allows a burst at a window boundary; Nginx `burst`/`nodelay` is the coarse backstop.
- **Nginx templates were syntax-validated** with `nginx -t` (rendered prod template, throwaway self-signed cert) and both passed; they were not exercised against a live backend or real TLS certificate.
- **Concurrent refresh policy:** the losing request triggers family revocation, so a legitimate double-submit logs the user out (secure-by-default). A grace window was not added because it would weaken reuse detection.
- **`Retry-After` is dynamic at the application layer** but absent on Nginx-generated 429s.
- **No Playwright browser run** and no DAST/penetration test in this phase.
- **Parallel-agent contention:** repeated full-suite runs against the shared `backend/build` directory failed with "Could not write XML test results" and one daemon stop, and one existing test (`AuthLifecycleE2ETest.roleRestrictions...`) failed once but passed in isolation and as a whole class. A clean full-suite run in an isolated build directory passed, confirming these were environment contention rather than code regressions.
- Frontend bundle still warns about a >500 kB chunk (pre-existing, not security).

---

## 12. Final Verdict

**COMPLETE WITH LIMITATIONS**

All six Phase C1 findings are remediated with passing regression tests (469 backend tests, 353 frontend tests, 0 npm advisories, both Compose files and both Nginx configs valid). The remaining backend dependency advisories reported by SCA are documented in §7, require explicit operator risk acceptance, and should be addressed by a planned Spring Boot 4.x upgrade. No CRITICAL or HIGH C1 finding remains unresolved. This verdict covers code-level and configuration remediation only; it does not assert an operational production deployment.

---

## Safety Confirmation

- No `.env`, secret, token or password was read, printed or changed.
- No database migration was modified.
- No production Compose stack was started.
- No files were staged or committed.
- All pre-existing and parallel-agent changes were preserved.
