# VetConnect — Phase C1 Final Security Audit

- **Audit date:** 2026-12-12
- **Auditor role:** Principal Application Security Engineer / DevSecOps Auditor
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Git state inspected:** branch `main` (tracking `origin/main`), HEAD `a5d7e62`. Working tree contains uncommitted changes from parallel work (frontend moderation/E2E, nginx prod template, `docker-compose.prod.yml`, production `application.yml` hardening, backup scripts). Nothing was staged, committed, reverted or overwritten during this audit.
- **Mode:** AUDIT ONLY. No application, configuration, test, schema, Docker or Nginx file was modified. The only file created is this report.

---

## 1. Executive Summary

VetConnect's core authentication and authorization design is **sound and materially stronger than typical early-stage projects**. The audit confirmed:

- JWT access tokens are signature- and expiry-verified; roles and account status are re-read from PostgreSQL on every request, so blocked accounts and role changes take effect immediately (`JwtAuthenticationFilter`).
- Refresh tokens are 256-bit CSPRNG values stored only as SHA-256 hashes, rotated in a family, with family-wide revocation on replay.
- The refresh cookie is `HttpOnly`, path-scoped to `/api/v1/auth`, `Secure` in the prod profile, and `SameSite=Lax`, with a custom-header + Origin CSRF check on refresh/logout.
- Admin surfaces are protected at both the URL rule (`/api/v1/admin/**`) and method level (`@PreAuthorize("hasRole('ADMIN')")`); ownership is always derived from the authenticated principal; moderation cannot self-approve.
- Production Compose does not publish PostgreSQL or backend ports, persists both the database and upload volumes, requires secrets via `:?` expansion, and terminates TLS at a single proxy.
- File uploads use server-generated storage keys, root-confined path resolution, magic-byte validation and `nosniff` serving.

**No CRITICAL authentication bypass or IDOR was found.** The material gaps are:

1. **No rate limiting or brute-force protection anywhere** (application or Nginx) on login, registration, refresh, uploads or public search.
2. **Known vulnerable frontend dependencies** in production (React Router, Zod) plus critical advisories in dev-only tooling.
3. **A concurrent-refresh race** that can mint two valid refresh tokens from one token because rotation is not atomic.
4. **A fragile CSRF path match** based on the raw request URI.
5. **A `local` Spring profile default** that can apply development cookie/CORS defaults if a deployment forgets `SPRING_PROFILES_ACTIVE=prod`.

**Final verdict: READY WITH LIMITED SCOPE** — suitable for a private/beta deployment behind the TLS proxy after the production blockers in §10 are accepted or fixed; not ready for unrestricted public exposure.

---

## 2. Scope and Methodology

### 2.1 Scope
- Backend: Spring Boot 3.4.1 / Java 21 (`backend/`), all controllers, security filters, identity/moderation/livestock/pharmacy/veterinary services, Liquibase migrations and profiles.
- Frontend: Vite/React configuration, environment resolution and dependency lockfile (`frontend/`).
- Infrastructure: `docker-compose.yml`, `docker-compose.prod.yml`, `docker-compose.e2e.yml`, `infrastructure/docker/nginx.conf`, `infrastructure/docker/nginx.prod.conf.template`, Dockerfiles, `.dockerignore` files.
- Operations: `scripts/backup/*`, `docs/operations/BACKUP_AND_RESTORE.md`, `docs/SECURITY.md`.
- Tests under `backend/src/test/` and `frontend/e2e/`.

### 2.2 Method
- Inspected the live Git state first (`git status`, branches, log) to preserve parallel-agent work.
- Read configuration, security filters, controllers, services, repositories, domain entities and tests from the working tree (not from an assumed committed state).
- Traced actual request flows (JWT filter → method security → service ownership checks) rather than trusting documentation.
- Ran read-only dependency discovery: `npm audit` (all and `--omit=dev`) and `./gradlew dependencies --offline`.
- Did **not** start the production stack, did not use real credentials, and did not print `.env` contents.

### 2.3 Limitations
- No dynamic penetration test, fuzzing, or runtime DAST was performed (no production stack started per the safety rules).
- Backend dependency CVE matching was manual: no OWASP Dependency-Check/Snyk/Grype integration exists in the build. Resolved versions were listed but not matched against a live advisory database.
- Container image scanning was not run (no Trivy/Grype installed); base-image tags were reviewed statically.
- TLS certificates were not present/validated; HTTPS operability is an operator responsibility documented in the template.

---

## 3. Architecture and Security Overview

| Layer | Control | Evidence | Assessment |
|---|---|---|---|
| Authentication | Stateless JWT bearer, HS256, ≥256-bit secret enforced at startup | `JwtService.java:36-45` | Verified |
| Token claims | `sub`, `roles`, `iss`, `iat`, `exp`, `jti`; signature + issuer + expiry verified | `JwtService.java:51-94` | Verified |
| Live authorization | User summary + roles re-read from DB per request; blocked → 403 | `JwtAuthenticationFilter.java:81-105` | Verified |
| Refresh token | 32 random bytes, SHA-256 hash persisted, raw never stored | `RefreshTokenGenerator.java:16-36`, `RefreshToken.java:25` | Verified |
| Rotation | New token in same family; old revoked with replacement id | `AuthService.java:141-152` | Verified (functional) |
| Reuse detection | Replay of revoked token revokes whole family | `AuthService.java:122-125`, `SpringDataRefreshTokenRepository.java:16-22` | Verified |
| Cookie | `HttpOnly`, path `/api/v1/auth`, `Secure` in prod, `SameSite=Lax` | `RefreshCookieFactory.java:27-33`, `application-prod.yml:5-8` | Verified |
| CSRF (cookie endpoints) | Custom header `X-CSRF-Protection: 1` + Origin/Referer allowlist | `CookieAuthCsrfFilter.java:62-85` | Partially effective (see C1-003) |
| CORS | Explicit origin list, credentials allowed | `SecurityConfig.java:106-122` | Verified |
| Admin RBAC | URL rule + `@PreAuthorize` | `SecurityConfig.java:79`, controllers | Verified |
| Ownership | Principal-derived UUID, never body | `UserController.java:34-50`, owner controllers | Verified |
| Moderation self-review | Reviewer ≠ owner enforced in domain | `LivestockListing.java:227`, `PharmacyBranch.java:192`, `VeterinaryProfile.java:211` | Verified |
| Upload | 5 MB, magic bytes, UUID key, root confinement, `nosniff` | `LivestockPhotoContentValidator.java:24-44`, `LocalLivestockPhotoStorageAdapter.java:113-120` | Verified |
| Container | Backend runs as non-root `vetconnect` | `backend/Dockerfile:14-22` | Verified |
| Prod network | Only proxy publishes 80/443; DB/backends internal | `docker-compose.prod.yml:36,74-75,83,120-122` | Verified |
| Persistence | `postgres_data` and `livestock_photos` named volumes | `docker-compose.prod.yml:72-73,134-136` | Verified |
| Secrets | Git-ignored `.env`; images exclude `.env*`; Compose `:?` requires secrets | `.gitignore`, `.dockerignore:8-12`, `docker-compose.prod.yml:25-26,54-56,119-125` | Verified |

---

## 4. Findings Table

| ID | Severity | Component | Summary | Blocks public prod? |
|---|---|---|---|---|
| C1-001 | HIGH | Auth/API edge | No rate limiting or brute-force protection on login/register/refresh/upload/search | Yes |
| C1-002 | HIGH | Frontend deps | Production advisories: React Router (open redirect, ReDoS), Zod (memory exhaustion) | Yes (verify/accept) |
| C1-003 | MEDIUM | Identity CSRF filter | CSRF path check uses raw `getRequestURI()` exact match; path-parameter normalization can desync from Spring mapping | No (defence-in-depth) |
| C1-004 | MEDIUM | Identity refresh | Concurrent refresh is not atomic; two valid tokens can be issued from one | No |
| C1-005 | MEDIUM | Configuration | `application.yml` defaults to `local` profile; local profile imports `.env` and insecure cookie defaults | Yes if not using prod Compose |
| C1-006 | MEDIUM | Frontend deps (dev) | `vitest`/`tinypool` critical advisories (RCE, path traversal) in dev tooling | No |
| C1-007 | LOW | Uploads | Images are not re-encoded; EXIF/GPS retained and polyglot residual risk | No |
| C1-008 | LOW | Supply chain | Base images and Gradle distribution not digest/checksum pinned; no backend dependency verification/SCA | No |
| C1-009 | LOW | Sessions | Refresh tokens never pruned; sliding 7-day session with no absolute cap | No |
| C1-010 | LOW | Public API | Public search strings have no application-level length cap (only Tomcat URL limits) | No |
| C1-011 | LOW | Containers | Prod services lack read-only root FS, `cap_drop`, resource limits | No |
| C1-012 | INFORMATIONAL | JWT filter | Invalid bearer token yields 401 even on permitAll public endpoints | No |
| C1-013 | INFORMATIONAL | Proxy | `X-Forwarded-*` are set by Nginx but not consumed/configured in Spring | No |
| C1-014 | INFORMATIONAL | TLS | HTTPS is not operational until certificates are mounted; template documents this and Compose requires `TLS_CERT_DIR` | No |
| C1-015 | INFORMATIONAL | Docs | `docs/SECURITY.md` still contains M06 “planned” statements that are now implemented | No |

---

## 5. Detailed Findings

### Confirmed vulnerabilities / security-relevant defects

#### C1-001 — No rate limiting or brute-force protection
- **Severity:** HIGH
- **Component:** Authentication, public API, upload and search endpoints; Nginx edge.
- **References:** No `limit_req`/`limit_conn` in `infrastructure/docker/nginx.prod.conf.template`; no Bucket4j/Resilience4j/filter in `backend/build.gradle:31-51`; login has no lockout in `AuthService.java:81-103`; `docs/SECURITY.md:149` explicitly defers throttling to M07.
- **Evidence:** Repository-wide search for `ratelimit|rate-limit|bucket4j|resilience4j|limit_req` returned no match in backend, frontend or infrastructure.
- **Attack scenario:** Credential stuffing or password spraying against `POST /api/v1/auth/login`; mass account creation against `/register`; refresh-token guessing (256-bit, impractical) or replay flooding; authenticated upload flooding of the 5 MB photo endpoint; expensive public search queries.
- **Impact:** Account takeover via weak/reused passwords, resource exhaustion, storage abuse, noisy-neighbour degradation of the whole stack. The timing-equalized login (`AuthService.java:90-94`) prevents user enumeration but not guessing.
- **Remediation:** Add Nginx `limit_req_zone`/`limit_req` per IP on `/api/v1/auth/` (e.g. 5 r/s burst 10, stricter 10/min for login), and an application-level per-IP + per-account counter with progressive delay/lockout for login and registration. Add per-user quotas for uploads. Prefer both layers (edge absorbs floods, application enforces business identity).
- **Blocks public production:** **Yes.**

#### C1-002 — Vulnerable production frontend dependencies
- **Severity:** HIGH
- **Component:** Frontend runtime bundle.
- **References:** `frontend/package.json:24` (`react-router-dom ^6.28.0`), `:27` (`zod ^3.24.1`), lockfile `frontend/package-lock.json`.
- **Evidence (`npm audit --omit=dev`, executed read-only):** 3 production advisories:
  - `react-router` **HIGH** (range 6.0.0–7.18.2): open redirect via backslash/tab in `<Link>`/`useNavigate`/`redirect()`, arbitrary constructor injection in SSR hydration, polynomial ReDoS in `matchPath`/`matchRoutes` (GHSA-wrjc-x8rr-h8h6, GHSA-337j-9hxr-rhxg, GHSA-7m2v-44vx-v55w, GHSA-x8j4-g9rr-8j87).
  - `react-router-dom` **MODERATE** (transitive to the above).
  - `zod` **HIGH** (`<4.6.6`): memory exhaustion when validating oversized constrained collections.
- **Attack scenario:** A crafted link or route parameter triggers an open redirect (phishing) or a ReDoS payload freezes the UI tab; an attacker-supplied oversized payload validated by Zod exhausts browser memory.
- **Impact:** Client-side denial of service, phishing redirects, degraded trust. Not a server compromise.
- **Remediation:** Plan the React Router 7 / Zod 4 upgrade (both are semver-major) with regression tests; alternatively document a risk acceptance. Add `npm audit` to CI with a failing threshold for `high`+.
- **Blocks public production:** **Yes, until upgraded or formally risk-accepted.**

#### C1-003 — CSRF path check relies on raw request URI
- **Severity:** MEDIUM
- **Component:** `CookieAuthCsrfFilter`.
- **References:** `CookieAuthCsrfFilter.java:32-35` (`PROTECTED_PATHS`), `:51-54` (`shouldNotFilter` compares `request.getRequestURI()`), `:62-71`.
- **Evidence:** Protection is keyed to the exact strings `/api/v1/auth/refresh` and `/api/v1/auth/logout`. Spring's path matching normalizes path parameters (e.g. `;x=y`) and, depending on configuration, trailing slashes, while `getRequestURI()` preserves them. A request that Spring maps to the refresh controller could therefore skip this filter.
- **Attack scenario:** Cross-site POST to `/api/v1/auth/refresh;x=1` with the victim's cookie. Exploitation is currently constrained: the cookie is `SameSite=Lax` (not sent on cross-site POST), and Spring CORS rejects a non-allowlisted `Origin` on the actual request. A same-site attacker who controls an allowlisted origin would be required.
- **Impact:** Weakens the primary CSRF defence for the only cookie-authenticated endpoints; becomes serious if `SameSite` is ever relaxed to `None` or an origin is misconfigured.
- **Remediation:** Match on the servlet path (`request.getServletPath()` / `UrlPathHelper` normalized path) or register the CSRF check inside the controller chain for the exact handler mappings; additionally reject any request whose normalized path differs from the raw path. Keep `SameSite=Lax`.
- **Blocks public production:** No, but fix before changing cookie policy.

#### C1-004 — Concurrent refresh race can duplicate a refresh token
- **Severity:** MEDIUM
- **Component:** `AuthService.refresh` / refresh-token persistence.
- **References:** `AuthService.java:110-152`, `SpringDataRefreshTokenRepository.java:14` (`findByTokenHash` without a lock), `RefreshToken.java:76-89` (`revoke` is a plain field mutation with no version column).
- **Evidence:** Two concurrent transactions can both read the same token as non-revoked, both issue a replacement and both revoke the original. The last writer wins on the original row, but **both replacement tokens remain valid** in the same family. There is no `@Version`, `SELECT ... FOR UPDATE`, or atomic `UPDATE ... WHERE revoked_at IS NULL` guard, and no concurrent-refresh test exists.
- **Attack scenario:** An attacker who steals a refresh token races the legitimate client. Both sides receive valid tokens; reuse detection does not fire because neither presented token is revoked at read time.
- **Impact:** Undermines the “one active token per family” invariant and reuse detection; extends attacker access until expiry/revocation.
- **Remediation:** Rotate atomically: `UPDATE refresh_tokens SET revoked_at=..., replaced_by=... WHERE id=? AND revoked_at IS NULL` and treat 0 rows as reuse/theft, or lock the row with `@Lock(PESSIMISTIC_WRITE)`/`SELECT ... FOR UPDATE`. Add a concurrent-refresh integration test.
- **Blocks public production:** No (requires token theft + precise race), but should be fixed in the next security iteration.

#### C1-005 — `local` profile is the default; local profile imports `.env`
- **Severity:** MEDIUM
- **Component:** Backend configuration.
- **References:** `application.yml:9-12` (`active: ${SPRING_PROFILES_ACTIVE:local}`), `application-local.yml:1-5` (`optional:file:.env`), `application.yml:58` (CORS default localhost), `:68` (`REFRESH_COOKIE_SECURE:false`), `.env.example:14` (`SPRING_PROFILES_ACTIVE=local`) and `:55` (prod profile commented out).
- **Evidence:** If the backend is launched outside `docker-compose.prod.yml` (e.g. a jar/systemd unit) without `SPRING_PROFILES_ACTIVE=prod`, the app runs the local profile: non-Secure refresh cookie, localhost-only CORS (which also breaks CSRF Origin checks for the real domain), and `.env` import from the working directory. `docker-compose.prod.yml:48` does set `prod`, so the Compose path is safe.
- **Impact:** Silent downgrade of cookie and CORS security, and possible loading of a development `.env` containing weak/default secrets in production.
- **Remediation:** Make `prod` the safe default (or fail fast when no profile is set), remove `.env` import from anything reachable in production, and make `RefreshCookie.secure` default to `true` with explicit opt-out for local.
- **Blocks public production:** Yes for non-Compose deployments; no for the documented Compose deployment.

#### C1-006 — Critical advisories in dev-only tooling
- **Severity:** MEDIUM (dev-only; no production runtime exposure)
- **Component:** Frontend test tooling.
- **References:** `frontend/package.json:42-43` (`vite`, `vitest`).
- **Evidence (`npm audit`, all deps):** 2 critical (`vitest`, `tinypool` prototype-pollution-to-RCE), 1 moderate (`@vitest/mocker` path traversal/code injection).
- **Impact:** A developer or CI running untrusted test inputs/mocks could execute code or read arbitrary files. Not shipped to users.
- **Remediation:** Upgrade Vitest (major) in a dedicated change; do not run tests with untrusted fixtures.
- **Blocks public production:** No.

### Configuration weaknesses

#### C1-007 — No image re-encoding / metadata stripping
- **Severity:** LOW
- **References:** `LocalLivestockPhotoStorageAdapter.java:50-74` (bytes stored as-is), `LivestockPhotoContentValidator.java:24-44` (signature only).
- **Evidence:** Magic bytes and MIME are validated and files are served `nosniff` with a whitelisted content type, but EXIF (including GPS) is retained and polyglot payloads are not normalized.
- **Impact:** Privacy leak of the uploader's location/device metadata; residual polyglot risk if a future consumer ignores headers.
- **Remediation:** Decode and re-encode with ImageIO/Thumbnailator, stripping metadata and normalizing dimensions.
- **Blocks public production:** No.

#### C1-008 — Supply-chain pinning and SCA gaps
- **Severity:** LOW
- **References:** `backend/Dockerfile:1,11` (`eclipse-temurin:21-*`), `frontend/Dockerfile:1,15` (`node:22-alpine`, `nginx:1.27-alpine`), `docker-compose.prod.yml:20,110` (`postgres:16-alpine`, `nginx:1.27-alpine`), `backend/gradle/wrapper/gradle-wrapper.properties` (no `distributionSha256Sum`), `backend/build.gradle` (no dependency verification/lock).
- **Evidence:** Images use mutable tags rather than digests; the Gradle distribution is not checksum-verified; no OWASP dependency-check plugin exists. Resolved backend versions are Spring Boot 3.4.1, Spring Security 6.4.2, Tomcat 10.1.34, Jackson 2.18.2, Hibernate 6.6.4, jjwt 0.12.6.
- **Impact:** Reproducibility and supply-chain integrity risk; a compromised tag or upstream release could enter the build unnoticed. The Spring Boot 3.4 line is old as of the audit date and should be checked against its support window.
- **Remediation:** Pin image digests, add `distributionSha256Sum`, enable Gradle dependency verification, add an SCA gate (OWASP Dependency-Check/Grype) to CI.
- **Blocks public production:** No.

#### C1-009 — Refresh-token retention and session lifetime
- **Severity:** LOW
- **References:** `RefreshToken.java`, `AuthService.java:141-160`.
- **Evidence:** Expired/revoked rows are never purged, and each rotation extends the 7-day expiry, so a session can live indefinitely with use; there is no absolute maximum session age.
- **Impact:** Unbounded table growth; a stolen token family can persist as long as it is rotated.
- **Remediation:** Scheduled purge of expired rows; optional absolute family lifetime.
- **Blocks public production:** No.

#### C1-010 — Unbounded public search query length
- **Severity:** LOW
- **References:** `PublicLivestockController.java:42-61`, `PublicPharmacyController.java:31-51`, `VeterinarianController.java:31-59`; admin services cap at 100 chars (`AdminUserQueryService.java:33`, `ProviderApplicationService.java:41`).
- **Evidence:** Public `q`/`name` values flow into repository filters without an application-level maximum; only Tomcat's request-line limits bound them.
- **Impact:** Minor DB load / log noise; not a SQL injection (parameters are bound).
- **Remediation:** Apply the same 100-character cap to public search.
- **Blocks public production:** No.

#### C1-011 — Container hardening opportunities
- **Severity:** LOW
- **References:** `docker-compose.prod.yml:18-132`.
- **Evidence:** Services have restart policies and health checks, but no `read_only`, `cap_drop`, `security_opt`, memory/CPU limits or `tmpfs`. The Nginx proxy must bind 80/443 as root in the container.
- **Impact:** Larger blast radius from a container compromise or runaway process.
- **Remediation:** Add `cap_drop: [ALL]` where possible, resource limits, and read-only root filesystems with explicit tmpfs for the proxy/frontend.
- **Blocks public production:** No.

### Defense-in-depth recommendations / informational

- **C1-012 (INFORMATIONAL):** `JwtAuthenticationFilter.java:64-79` rejects an invalid/expired bearer token with 401 even for permitAll public endpoints. This is a usability quirk, not a vulnerability; consider ignoring malformed tokens on permitAll paths.
- **C1-013 (INFORMATIONAL):** Nginx sets `X-Forwarded-For/Proto/Host` (`nginx.prod.conf.template:57-61,67-71`), but Spring has no `server.forward-headers-strategy` configured. Nothing currently depends on these headers (cookie `Secure` is static config, no redirects), but do not later derive security decisions from them without a trusted-proxy configuration.
- **C1-014 (INFORMATIONAL):** `nginx.prod.conf.template:34-35` requires `fullchain.pem`/`privkey.pem`; without them Nginx fails to start, which is fail-safe. HTTPS is not “operational” merely because the template exists. HSTS is set only on the TLS server (`:44`).
- **C1-015 (INFORMATIONAL):** `docs/SECURITY.md:123,125-131,235,306` still labels M06 admin moderation as “planned” although the endpoints exist. Documentation drift can mislead reviewers; update it.
- **C1-016 (INFORMATIONAL):** No Content-Security-Policy is set at either Nginx layer. React escaping plus the absence of raw HTML injection limits XSS impact, but a CSP (`default-src 'self'; object-src 'none'; frame-ancestors 'none'`) is recommended defence-in-depth. `X-Frame-Options`/`nosniff`/Referrer-Policy are present only in the prod template (`:45-47`), not the dev proxy.

---

## 6. Authentication and Authorization Verification Detail

| Property | Result | Evidence |
|---|---|---|
| JWT signature/issuer/expiry validated | **PASS** | `JwtService.java:68-94` |
| Minimum secret length enforced (fail fast) | **PASS** | `JwtService.java:36-44` |
| No insecure fallback auth / generated password | **PASS** | `SecurityConfig.java:90-99` (empty in-memory users), basic/form login disabled `:52-54` |
| Refresh token stored hashed, not raw | **PASS** | `RefreshToken.java:25`, `RefreshTokenGenerator.java:28-36` |
| Refresh cookie HttpOnly / Secure(prod) / SameSite | **PASS** | `RefreshCookieFactory.java:27-33`, `application-prod.yml:5-8`, `docker-compose.prod.yml:62-63` |
| CSRF effective for cookie endpoints | **PARTIAL** | C1-003 |
| Blocked account cannot continue | **PASS** | `JwtAuthenticationFilter.java:88-93`; `AuthService.java:136-139`; tests `IdentityAuthIntegrationTest.java:118` |
| Role checks server-side | **PASS** | `SecurityConfig.java:79` + `@PreAuthorize` on every admin controller |
| Ownership from principal | **PASS** | `CurrentUserProvider` only; no owner id in DTOs |
| No privilege escalation via payload | **PASS** | DTOs exclude role/status/owner fields; provider role granted only in `ProviderApplicationService.approve` |
| Admin cannot be blocked / self-blocked | **PASS** | `UserModerationService.java:51-52,78-88` |
| Admin cannot review own application/profile | **PASS** | `ProviderApplicationService.java:206-210`, domain `requireReviewer` |
| Refresh rotation + reuse detection | **PASS (functional)** | `AuthService.java:122-152`; race noted C1-004 |
| Logout revokes token + clears cookie | **PASS** | `AuthController.java:69-75`, `AuthService.java:163-176` |

---

## 7. Security Test Coverage

### Present and relevant
- `IdentityAuthIntegrationTest`: registration/duplicate, generic invalid credentials, blocked account with existing access token, refresh rotation + family reuse detection over HTTP, CSRF missing-header and foreign-Origin rejection (`:167-196`), logout revocation, protected endpoints, admin boundary, profile ownership.
- `AuthServiceTest`: rotation within family, reuse revokes family, expired token, blocked user revokes all, logout.
- `AdminUserReadApiIntegrationTest`: guest 401, USER/PROVIDER 403, no password/hash/token fields in responses.
- `AdminActivityLogIntegrationTest`, `AdminUserModerationIntegrationTest`, `AdminProviderApplication*`, `CrossModuleBlockingE2ETest`, `AuthTokenSecurityE2ETest`, `PhotoStorageSecurityE2ETest`, `LivestockApiIntegrationTest`.

### Missing / recommended
- Concurrent refresh of the same token (C1-004).
- CSRF path-normalization bypass (`;param`, trailing slash) (C1-003).
- Rate limiting/lockout behaviour (none exists) (C1-001).
- Cookie attribute assertions under the prod profile (`Secure`, `HttpOnly`, `SameSite`, path).
- CORS wildcard-plus-credentials misconfiguration guard.
- JWT algorithm-confusion / tampered-signature unit case (partially covered by `JwtServiceTest`; verify).
- Unblock flow restoring access and owner content.
- File-upload polyglot/metadata cases.
- Dependency SCA gate in CI.

---

## 8. Dependency Scan Results

### Frontend (`npm audit`, executed read-only)
| Scope | Critical | High | Moderate | Total |
|---|---|---|---|---|
| All dependencies | 2 | 2 | 2 | 6 |
| Production only (`--omit=dev`) | 0 | 2 | 1 | 3 |

- **Production:** `react-router` HIGH (open redirect, SSR constructor injection, ReDoS), `react-router-dom` MODERATE, `zod` HIGH (memory exhaustion).
- **Dev-only:** `vitest` CRITICAL, `tinypool` CRITICAL (prototype pollution → RCE), `@vitest/mocker` MODERATE.

### Backend
- No automated SCA was available. Resolved runtime versions: Spring Boot 3.4.1, Spring Security 6.4.2, Tomcat 10.1.34, Jackson 2.18.2, Hibernate 6.6.4.Final, jjwt 0.12.6, Liquibase (managed), PostgreSQL driver (managed).
- **Confirmed vs unverified:** The frontend advisories are confirmed by the npm advisory database. Backend CVEs are **unverified**; the versions must be checked with a real SCA tool (OWASP Dependency-Check/Grype) before launch. Do not assume “no findings” from this audit.

---

## 9. Production Deployment Blockers

1. **C1-001** — Add rate limiting/brute-force protection (Nginx and/or application) before exposing auth endpoints publicly.
2. **C1-002** — Upgrade or formally risk-accept the React Router/Zod advisories.
3. **C1-005** — Ensure every non-Compose deployment runs the `prod` profile (or change the default), otherwise cookies/CORS fall back to development settings.
4. **Backend SCA** — Run a real dependency scan and address any critical/high results.

Non-blocking but recommended before launch: C1-003, C1-004, C1-007, C1-008, C1-011, CSP.

---

## 10. Recommended Remediation Order

1. Rate limiting at Nginx + login/registration lockout (C1-001).
2. Frontend dependency upgrades and CI audit gate (C1-002, C1-006).
3. Make `prod` the safe configuration default; force `Secure` cookies (C1-005).
4. Atomic refresh rotation with a concurrency test (C1-004).
5. Normalize CSRF path matching (C1-003).
6. Backend SCA gate + Gradle/image pinning (C1-008).
7. Image re-encoding/metadata stripping (C1-007).
8. Container hardening and CSP (C1-011, C1-016).
9. Token retention/absolute session cap (C1-009).
10. Public query caps (C1-010).

---

## 11. Residual Risks (explicit)

- **No runtime/dynamic testing was performed.** Logic flaws that only appear under real traffic (race conditions beyond C1-004, proxy behaviour, TLS misconfiguration) remain unverified.
- **Backend dependency CVEs are unknown** until an SCA tool runs; the Spring Boot 3.4 line is old and may carry advisories.
- **Secrets hygiene depends on the operator:** `.env` is untracked and excluded from images, but a leaked host file or a weak `JWT_SIGNING_SECRET`/DB password remains an operational risk. No real secret was read or printed here.
- **TLS is operator-provided.** The audit cannot confirm certificate validity, renewal or correct chain.
- **Rate limiting is entirely absent**, so availability and credential-guessing resistance depend on upstream network controls that are not part of this repository.
- **Dev-only tooling advisories** could compromise a developer workstation or CI runner if tests run on untrusted input.
- **Parallel-agent changes** were preserved; this report reflects the working tree at audit time and may differ from `origin/main`.

---

## 12. Final Verdict

**READY WITH LIMITED SCOPE**

The application’s authentication/authorization core is well designed and passed the audit. The limited scope is: **private/beta deployment behind the TLS proxy only**, until C1-001 (rate limiting), C1-002 (production dependency advisories), C1-005 (profile default) and a backend SCA pass are resolved or formally risk-accepted. Unrestricted public production is **not** currently justified.

---

## Final Safety Confirmation

- **No application code changed.**
- **No configuration changed** (Docker, Nginx, YAML, env examples untouched).
- **No database data changed** (no migrations or SQL executed against any database).
- **No production stack started.**
- **No secrets exposed** (`.env` was never read or printed; no credential value appears in this report).
- **No files staged or committed** (only this report was created; `git status` shows no staged changes).
- All existing uncommitted and parallel-agent work preserved.
