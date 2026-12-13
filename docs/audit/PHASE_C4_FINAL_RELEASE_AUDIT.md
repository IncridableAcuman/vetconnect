# VetConnect — Phase C4 Independent Final Security & Release Audit

- **Audit date:** 2026-12-13
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` → `origin/main`, HEAD `9a80d99` (`c3 complated`, 2026-12-12 14:57 +05)
- **Mode:** AUDIT ONLY. No application code, dependency, Docker/Nginx file, migration, environment file or database was modified. No file was staged or committed. The only file created is this report.
- **Independence:** Every claim below was re-derived from the current working tree, the resolved dependency graph, live advisory data, and executed test/syntax checks. Prior reports were used only to locate claims to test.

---

## A. Executive Summary

VetConnect's authentication and authorization core remains **sound and was re-verified from source and tests**. The C1/C2 remediation work is present in HEAD `9a80d99`: rate limiting exists at both Nginx and application layers, the CSRF path match is servlet-normalized, refresh rotation is row-locked, the prod profile is the fail-closed default with a startup guard, and the frontend lockfile has 0 advisories.

The material residual risks are:

1. **Dependency advisories:** 24 production-runtime advisories (7 CRITICAL) remain in the Spring Boot 3.5.16 managed set. For the two Spring Framework 6.2.x critical items (XsltView, SSE) **no fixed 6.2.x version exists**; the only remediation is a Spring Framework 7 / Boot 4 upgrade. Reachability for most is unproven and marked NOT VERIFIED.
2. **Operational gaps:** TLS is configured but not operational (no certificate, no live proxy), backups are implemented and drill-tested but **not scheduled, not offsite, not encrypted and not monitored**, and no monitoring/alerting exists in the repository.
3. **Abuse resistance is IP-based only:** there is no per-account lockout; a distributed credential-stuffing attack is not stopped by the current limits, and the application limiter is per instance.
4. **Session termination:** logout revokes only the presented token, not the token family, so a logout racing a refresh (or a stolen descendant) can leave a valid session behind.
5. **Performance:** public catalog pages have N+1 queries (≈61 SQL statements for a 20-item page), and the main JS bundle is 753.6 kB (206.3 kB gzip).

**Verdicts:**

| Target | Verdict |
|---|---|
| Private Beta | **READY WITH LIMITATIONS** |
| Limited Production | **READY WITH LIMITATIONS** |
| Public Production | **NOT READY** |

---

## B. Repository State

### B.1 At audit start (2026-12-13 08:29 +05)

| Check | Result |
|---|---|
| `git status --short` | **empty** — clean working tree |
| `git diff --stat` | empty |
| `git diff --check` | exit 0 (no whitespace errors) |
| Branch | `main`, tracking `origin/main` |
| HEAD | `9a80d99` — `c3 complated`, 2026-12-12 14:57:21 +05 |
| Total commits | 24 |
| Tracked `.env` files | none (only `.env.example`, `frontend/.env.example`) |
| `.gitignore` | ignores `.env`, `.env.local`, `.env.*.local` |

All of M00–M06.6, Phase A, Phase B, Phase C1, Phase C2 and Phase C3 work is now **committed** in `9a80d99`. This differs from the C1/C2/C3 reports, which described that work as uncommitted. No discrepancy in content; the reports simply predate the commit.

### B.2 Repository changed during the audit (important)

At 08:35 +05, while this audit was running, a **separate process acting on the same repository** produced:

- 24 modified files under `frontend/src/**` (pages, widgets, router, UI primitives, `tailwind.config.ts`), and
- one new untracked file: `backend/src/test/java/com/vetconnect/integration/RateLimitRegistrationRefreshIntegrationTest.java`.

A concurrently running Gradle test invocation (external PID, `com.vetconnect.architecture.ModularArchitectureTest`) was also observed. Later in the same window that process also rewrote `docs/audit/PHASE_C3_AUTHENTICATION_E2E_REPORT.md` (uncommitted, re-dated 2026-12-13) and reports its own fresh backend run plus a Playwright auth run (7/7). That revision is **not** verified by this audit; the committed C3 report in `9a80d99` is what §C.3 assesses.

Consequences:

- The full backend suite could **not** be run to a trustworthy result in this audit (Gradle aborted with `Could not write XML test results for …` for 36 classes — a shared `backend/build` contention failure, not a test assertion failure). This matches the same environment-contention failure documented in C2 §9 and C3 §F.
- The **focused** security suite was run **before** that contention started and passed (see §C.4).
- Per the audit rules, none of the parallel work was reverted, staged, stashed or cleaned.

### B.3 Audit environment

Java 21.0.13, Gradle 8.10.2 (wrapper), Node 24.13.0 / npm 11.6.2, Docker 29.1.5, `nginx:1.27-alpine` image available. `.env` was never read; Compose validation used an explicit empty `--env-file` and validation-only variables.

---

## C. Previous Phase Verification

### C.1 C1 findings — current state

| ID | C1 finding | C4 evidence | Status |
|---|---|---|---|
| C1-001 | No rate limiting | `RateLimitFilter.java:68,93,122,136`, `InMemoryRateLimiter.java:19,38`, `nginx.prod.conf.template:18-22,78,88,98,108,118`, tests present and passing | **Resolved** (with scope limits, C4-003) |
| C1-002 | Vulnerable prod frontend deps | `npm audit` (all and `--omit=dev`) → **0 vulnerabilities**; `package.json` has `react-router-dom ^7.18.7`, `zod ^4.6.7` | **Resolved** |
| C1-003 | CSRF path match used raw URI | `CookieAuthCsrfFilter.java:70-71` uses `UrlPathHelper.getPathWithinApplication`; trailing slash stripped; `CookieAuthCsrfFilterTest` + `CsrfE2ETest` pass | **Resolved** |
| C1-004 | Non-atomic refresh rotation | `AuthService.java:120` uses `findByTokenHashForUpdate`; `SpringDataRefreshTokenRepository` has `@Lock(PESSIMISTIC_WRITE)`; concurrency test passes | **Resolved** |
| C1-005 | `local` was default profile | `application.yml:14` → `${SPRING_PROFILES_ACTIVE:prod}`; `application-prod.yml:8,12`; `ProductionConfigurationGuard` present and tested | **Resolved** |
| C1-006 | Dev-tooling advisories | `vitest ^5.1.2`; `npm audit` 0 | **Resolved** |
| C1-007 | No image re-encode / EXIF retained | `LocalLivestockPhotoStorageAdapter` writes incoming bytes unchanged (`:67`) | **Open (LOW)** |
| C1-008 | Supply-chain pinning / no SCA | images still tag-pinned (`postgres:16-alpine`, `nginx:1.27-alpine`, `eclipse-temurin:21-*`); no `distributionSha256Sum` in `gradle-wrapper.properties`; still no SCA task in `build.gradle` | **Open (LOW)** |
| C1-009 | No refresh-token pruning / absolute cap | no purge job exists (only `LivestockPhotoOrphanCleanup` is scheduled) | **Open (MEDIUM, see C4-005)** |
| C1-010 | Unbounded public search string | no length cap on public `q`/`breed`; only admin services cap at 100 | **Open (LOW)** |
| C1-011 | Container hardening | `docker-compose.prod.yml` has no `read_only`, `cap_drop`, `security_opt`, memory/CPU limits | **Open (LOW)** |
| C1-016 | No CSP | `nginx.prod.conf.template:54-57` sets HSTS/nosniff/frame/referrer only | **Open (MEDIUM)** |

### C.2 C2 claims — verified / discrepancies

| C2 claim | C4 verification |
|---|---|
| 6 findings resolved | Verified in source and tests (§C.1) |
| `npm audit` 0, typecheck/build pass | Verified: audit 0; build passes (main chunk 753.59 kB / 206.33 kB gzip) |
| 469 backend tests pass | **Not re-verified** in this audit: full suite aborted on shared-build XML contention caused by concurrent external Gradle activity. Focused 10-class/45-test security suite passed. |
| 353 frontend tests pass | Verified: **52 files / 353 tests passed** |
| Both Compose files validate | Verified: prod and dev `docker compose config -q` → exit 0 |
| Prod Nginx syntax valid | Verified: `nginx -t` in `nginx:1.27-alpine` with dummy certs → **successful** (dev config also valid) |
| 20 residual backend advisories (7 critical) | **Discrepancy: 24 advisories now** (7 critical / 7 high / 10 moderate). Four new advisories were published since C2. See §D. |

### C.3 C3 claims — verified / discrepancies

| C3 claim | C4 verification |
|---|---|
| Real HTTP auth tests | Present: `AuthLifecycleE2ETest`, `AuthTokenSecurityE2ETest`, `RefreshTokenLifecycleE2ETest`, `CsrfE2ETest`, `ProdProfileCookieSecurityE2ETest`; the focused run passed |
| Refresh lifecycle, reuse detection, concurrency | `RefreshTokenLifecycleE2ETest`, `RefreshTokenConcurrencyIntegrationTest` present and passing; code confirms pessimistic lock and family revocation |
| CSRF path normalization variants | `CsrfE2ETest` + `CookieAuthCsrfFilterTest` present and passing |
| Prod cookie attributes (`Secure`) | `application-prod.yml:12` hard-codes `secure: true`; `ProdProfileCookieSecurityE2ETest` present and passing |
| Frontend compatibility | `apiClient.ts` sets `credentials: 'include'`, sends `Authorization: Bearer`, uses single-flight refresh and the `X-CSRF-Protection` header; `apiClient.test.ts`/`auth-flow.test.tsx` pass |
| Playwright browser run | **Still not executed** (C3 made no claim); see §I |
| Logout/refresh race left unchanged | Verified as described — `AuthService.java:167-176` uses the non-locking `findByTokenHash` |

### C.4 Checks executed in this audit

| Check | Command / method | Result |
|---|---|---|
| Focused backend security suite | `./gradlew cleanTest test --tests AuthLifecycleE2ETest --tests RefreshTokenLifecycleE2ETest --tests RefreshTokenConcurrencyIntegrationTest --tests CsrfE2ETest --tests ProdProfileCookieSecurityE2ETest --tests RateLimitIntegrationTest --tests CookieAuthCsrfFilterTest --tests ProductionConfigurationGuardTest --tests JwtServiceTest --tests AuthTokenSecurityE2ETest` | **PASS — 10 classes / 45 tests, 0 failures, 0 errors, 0 skipped** |
| Full backend suite | `./gradlew test --no-daemon --max-workers=1` | **NOT VERIFIED** — aborted by concurrent external Gradle run writing the same `backend/build/test-results` |
| Frontend unit/integration suite | `npm test` | **PASS — 52 files / 353 tests** |
| Frontend production build | `npm run build` | **PASS** (main chunk 753.59 kB / gzip 206.33 kB) |
| Frontend audit | `npm audit`, `npm audit --omit=dev` | **0 vulnerabilities** both |
| Prod Compose validation | `docker compose --env-file /tmp/empty.env -f docker-compose.prod.yml config -q` | **PASS**, only `proxy` publishes ports (`80`, `443`) |
| Dev Compose validation | same, `-f docker-compose.yml` | **PASS** |
| Prod Nginx syntax | `nginx -t` in `nginx:1.27-alpine`, rendered template, self-signed cert, `--add-host backend/frontend` | **PASS** |
| Dev Nginx syntax | `nginx -t` in `nginx:1.27-alpine` | **PASS** |
| Backend SCA | runtime classpath resolved offline, 88 artifacts submitted to OSV `querybatch` (Maven) | Performed; results in §D |
| Playwright browser suite | — | **NOT VERIFIED** (not executed) |

---

## D. Backend Dependency Security

### D.1 Method

The `runtimeClasspath` was resolved with `./gradlew dependencies --configuration runtimeClasspath --offline` (88 artifacts; 11 direct), and the exact `group:artifact` + resolved version pairs were submitted to the OSV Maven ecosystem API (`/v1/querybatch`, then `/v1/vulns/{id}` for details). This is the same method C2 used, so results are comparable. Only **runtime** artifacts were queried; test-only artifacts are excluded (not shipped in the image).

Resolved baseline: Spring Boot 3.5.16, Spring Framework 6.2.19, Spring Security 6.5.11, Tomcat embed 10.1.55, Jackson 2.21.4, Hibernate 6.6.53, PostgreSQL JDBC 42.7.11, Liquibase 4.31.1, jjwt 0.12.6, Logback 1.5.34, log4j-api 2.24.3 (API only; Logback is the backend), commons-lang3 3.17.0.

### D.2 Totals

| Severity | Count |
|---|---|
| CRITICAL | 7 |
| HIGH | 7 |
| MODERATE | 10 |
| **Total** | **24** |

**Discrepancy with C2:** C2 reported 20 production advisories (7 critical / 7 high / 10 moderate → 24 in its own sub-counts; its table listed 20). The live figure today is 24 matched advisories. All are scanner findings, not confirmed exploits.

Direct dependencies affected: `jackson-databind` (direct, `build.gradle`) and `postgresql` (direct, runtimeOnly). All others are transitive through Spring Boot's managed BOM.

### D.3 Advisory register

| ID | CVE / alias | Dependency (resolved) | Sev | Affected → fixed | Dir. | Reachability in VetConnect | Exposure | Recommendation |
|---|---|---|---|---|---|---|---|---|
| GHSA-9xv2-5v5q-p794 | CVE-2026-65905 | tomcat-embed-core 10.1.55 | CRIT | 10.1.0-M1 → **10.1.58** | T | Tomcat DIGEST authenticator. `SecurityConfig` disables `httpBasic`/`formLogin`; no DIGEST/realm configured. **Not reachable by evidence** | None identified | Upgrade Tomcat to ≥10.1.58 via a Boot upgrade |
| GHSA-f525-44xv-f2qj | CVE-2026-65637 | tomcat-embed-core 10.1.55 | CRIT | 10.1.53 → **10.1.59** | T | HTTP/2 no-authority SNI bypass. Backend serves plain HTTP/1.1; TLS and HTTP/2 terminate at Nginx. **NOT VERIFIED** (depends on final upstream protocol config) | Cannot be excluded without a live check | Upgrade Tomcat to ≥10.1.59; never enable HTTP/2 on the backend port |
| GHSA-gcx9-497g-6cp6 | CVE-2026-65182 | tomcat-embed-core 10.1.55 | CRIT | → **10.1.58** | T | Tomcat improper access control. No servlet security constraints or JSP/WebDAV are used. **NOT VERIFIED** | Cannot be excluded without dynamic testing | Upgrade Tomcat |
| GHSA-h3x4-894j-xpx5 | CVE-2026-68525 | tomcat-embed-core 10.1.55 | CRIT | → **10.1.58** | T | FORM authentication. VetConnect disables form login and uses JWT filters only. **Not reachable by evidence** | None identified | Upgrade Tomcat |
| GHSA-j9f9-w8pj-32f8 | CVE-2026-47890 | spring-webmvc 6.2.19 | CRIT | 6.2.0 → **no 6.2.x fix** (7.0.9) | T | SSE fragment corruption. No `SseEmitter`/`text/event-stream` endpoint exists in the codebase. **Not reachable by evidence** | None identified | Spring Framework 7 / Boot 4 |
| GHSA-mqg3-r7h5-24x4 | CVE-2026-55276 | tomcat-embed-core 10.1.55 | CRIT | → **10.1.56** | T | Tomcat "always-incorrect control flow" (util-scan). **NOT VERIFIED** | Cannot be excluded | Upgrade Tomcat |
| GHSA-pc63-qcmh-9cmg | CVE-2026-47884 | spring-webmvc 6.2.19 | CRIT | 6.2.0 → **no 6.2.x fix** (7.0.9) | T | XsltView SSRF/RCE. No XsltView, no `/**` view-rendering mapping; controllers are `@RestController`. **Not reachable by evidence** | None identified | Spring Framework 7 / Boot 4 |
| GHSA-7hhh-6rmp-j9qf | CVE-2026-89425 | jackson-core 2.21.4 | HIGH | 2.19.0 → **2.21.7** | T | Unbounded error-token buffer (DoS) on invalid JSON. Request bodies are parsed by Jackson. **NOT VERIFIED** | Plausible CPU/memory DoS | Jackson 2.21.7 via Boot upgrade; keep request-size limits |
| GHSA-cxp5-3px4-pw24 | CVE-2026-91777 | jackson-databind 2.21.4 | HIGH | → **2.21.7** | **D** | Quadratic forward-reference completion. Requires specific polymorphic/forward-reference payloads; no default typing enabled. **NOT VERIFIED** | Plausible CPU DoS | Jackson 2.21.7 |
| GHSA-h792-v28v-ppgr | CVE-2026-53404 | tomcat-embed-core 10.1.55 | HIGH | → **10.1.56** | T | Tomcat rewrite valve. The valve is not configured. **Not reachable by evidence** | None identified | Upgrade Tomcat |
| GHSA-j92g-9f8w-j867 | CVE-2026-54291 | postgresql 42.7.11 | HIGH | 42.7.4 → **42.7.12** | **D** | Silent channel-binding downgrade. VetConnect uses password auth over the private Docker network; no client certificates or channel binding. **Not reachable by evidence** | None identified | pgjdbc ≥42.7.12 |
| GHSA-p6pp-m3f8-5c89 | CVE-2026-89407 | jackson-core 2.21.4 | HIGH | 2.19.0 → **2.21.7** | T | ReDoS in float-number detection. Reachable through any JSON numeric field. **NOT VERIFIED** | Plausible CPU DoS on request parsing | Jackson 2.21.7 |
| GHSA-q4xh-88c3-wmh7 | CVE-2026-68497 | jackson-databind 2.21.4 | HIGH | 2.14.0 → **2.18.10** (and 3.x) | **D** | Unbounded `Duration`/`XMLGregorianCalendar` parse. VetConnect DTOs use plain types; **NOT VERIFIED** | Plausible CPU DoS | Jackson 2.21.7 |
| GHSA-wv8q-qhhj-9h54 | CVE-2026-91776 | jackson-databind 2.21.4 | HIGH | 2.19.0 → **2.21.7** | **D** | Retained unknown raw type IDs (memory growth). No polymorphic typing in use. **NOT VERIFIED** | Plausible memory DoS | Jackson 2.21.7 |
| GHSA-549f-4rpc-3rw9 | CVE-2026-59281 | spring-web 6.2.19 | MOD | 6.2.0 → **no 6.2.x fix** (7.0.9) | T | `EscapedErrors` XSS requires HTML rendering of field errors. The API returns JSON error envelopes only (`GlobalExceptionHandler`). **Not reachable by evidence** | None identified | Spring Framework 7 |
| GHSA-5gvw-p9qm-jgwh | CVE-2026-59889 | jackson-databind 2.21.4 | MOD | 2.19.0 → **2.21.5** | **D** | `@JsonView` bypass with `@JsonUnwrapped`. No `@JsonView`/`@JsonUnwrapped` usage (grep). **Not reachable by evidence** | None identified | Jackson 2.21.7 |
| GHSA-5jmj-h7xm-6q6v | CVE-2026-54515 | jackson-databind 2.21.4 | MOD | 2.8.0 → **2.18.9** | **D** | Case-insensitive `@JsonIgnoreProperties` bypass. No `@JsonIgnoreProperties` on request DTOs. **Not reachable by evidence** | None identified | Jackson 2.21.7 |
| GHSA-5v3h-fjv2-54fg | CVE-2026-55956 | tomcat-embed-core 10.1.55 | MOD | 10.1.0-M1 → **10.1.56** | T | Improper authorization. **NOT VERIFIED** | Cannot be excluded | Upgrade Tomcat |
| GHSA-gx83-3vf8-gh7j | CVE-2026-83557 | jackson-databind 2.21.4 | MOD | 2.11.0 → **2.18.10** | **D** | Incomplete polymorphic-type denylist. Default typing disabled. **NOT VERIFIED** | Cannot be excluded without confirming no polymorphic typing path | Jackson 2.21.7 |
| GHSA-j288-q9x7-2f5v | CVE-2025-48924 | commons-lang3 3.17.0 | MOD | 3.0 → **3.18.0** | T | Uncontrolled recursion on long input. Only reachable through Liquibase/opencsv internals; no user data flows there. **Not reachable by evidence** | None identified | commons-lang3 ≥3.18.0 |
| GHSA-mhm7-754m-9p8w | — | jackson-databind 2.21.4 | MOD | 2.21.0 → **2.21.5** | **D** | `@JsonView` bypass with `@JsonTypeInfo(EXTERNAL_PROPERTY)`. No such annotations. **Not reachable by evidence** | None identified | Jackson 2.21.7 |
| GHSA-qv9r-c865-cp47 | CVE-2026-49844 | log4j-api 2.24.3 | MOD | 2.13.1 → **2.25.5** | T | JSON encoding of non-finite floats. log4j-api is present only as the SLF4J bridge target; Logback is the logging backend. **Not reachable by evidence** | None identified | Upgrade with Boot |
| GHSA-vvgp-rfg2-7rr6 | CVE-2026-77310 | jackson-databind 2.21.4 | MOD | 2.19.0 → **2.21.5** | **D** | Eager DNS resolution (SSRF) in `InetAddress` deserialization. No DTO has an `InetAddress` field. **Not reachable by evidence** | None identified | Jackson 2.21.7 |
| GHSA-wjgm-6hv5-3cvf | CVE-2026-19032 | jackson-databind 2.21.4 | MOD | 2.8.0 → **2.18.10** | **D** | `Path` deserialization without scheme allowlist. No `Path` fields in request DTOs. **Not reachable by evidence** | None identified | Jackson 2.21.7 |

Legend: **D** = direct dependency, **T** = transitive (Spring Boot managed). Fixed versions are the nearest fixed releases reported by OSV for the affected line; several Jackson fixes require 2.21.7, which Boot 3.5.16 does not manage.

### D.4 The seven critical advisories, separately

| Advisory | Product area | Why it is not exploitable in the current code (evidence) | Is that proof? |
|---|---|---|---|
| CVE-2026-65905 (Tomcat DIGEST replay) | Container auth | `SecurityConfig.java:48-56` disables form/basic; no `Realm`, no DIGEST | Strong (no code path) |
| CVE-2026-65637 (HTTP/2 SNI bypass) | Connector | TLS/HTTP2 terminate at Nginx (`nginx.prod.conf.template:41`); backend has no `server.ssl` and no HTTP/2 | **No** — depends on the deployed proxy→backend connection |
| CVE-2026-65182 (Tomcat access control) | Container | No servlet security constraints, no JSP/WebDAV | **No** — NOT VERIFIED |
| CVE-2026-68525 (Tomcat FORM auth) | Container auth | FORM login disabled; JWT-only | Strong |
| CVE-2026-47890 (SSE fragments) | Spring WebMVC | No SSE endpoint exists | Strong |
| CVE-2026-55276 (Tomcat control flow) | Container | Not exercised by configuration | **No** — NOT VERIFIED |
| CVE-2026-47884 (XsltView SSRF/RCE) | Spring WebMVC | No `XsdView`/XSLT, all controllers are `@RestController` | Strong |

No advisory was dismissed merely because a feature is "believed unused": each was traced to a concrete configuration or code fact, and the remaining three Tomcat items are explicitly marked **NOT VERIFIED**.

### D.5 Remediation path (not performed)

- Tomcat 10.1.55 → ≥10.1.59 and Jackson 2.21.4 → ≥2.21.7 are reachable **without a major version change** but require overriding Boot 3.5.16's managed versions (a dependency change, out of audit scope).
- Spring Framework 6.2.x has **no fix** for CVE-2026-47884 and CVE-2026-47890; only Spring Framework 7.0.9 (Spring Boot 4.x) resolves them.
- Add an SCA gate (OWASP Dependency-Check or OSV-Scanner) to CI so future advisories are visible (C1-008 remains open).

### D.6 Release impact

| Target | Blocking? |
|---|---|
| Private Beta | **No**, provided the 3 NOT VERIFIED Tomcat items are accepted in writing |
| Limited Production | **Risk acceptance required**; edge mitigation (Nginx/WAF) and a fixed upgrade date |
| Public Production | **Yes** — 7 critical advisories with no 6.2.x fix and no SCA gate in CI |

---

## E. Authentication and Authorization

### E.1 Verified controls (re-tested)

| Property | Evidence | Result |
|---|---|---|
| HS256 signing; secret required, ≥32 bytes, fail-fast | `JwtService.java:26,37-43,71` | PASS |
| Issuer + signature + expiry verified | `JwtService.java:68-94` | PASS |
| User status and roles re-read per request; blocked → 403 | `JwtAuthenticationFilter.java:74,81,89,105` | PASS |
| Refresh token: 32 random bytes, SHA-256 stored, never raw | `RefreshTokenGenerator`, `RefreshToken.tokenHash` | PASS |
| Rotation with `SELECT … FOR UPDATE`; reuse revokes family | `AuthService.java:120,125-126,145-154` | PASS |
| Cookie `HttpOnly`, path `/api/v1/auth`, `Secure` in prod, `SameSite=Lax` | `RefreshCookieFactory.java:28-31`; `application-prod.yml:12` | PASS |
| CSRF: custom header + Origin/Referer allowlist on servlet-normalized path | `CookieAuthCsrfFilter.java:70-71,90-96` | PASS |
| Admin URL rule + method security | `SecurityConfig.java:79`; every admin controller `@PreAuthorize("hasRole('ADMIN')")` | PASS |
| Actor always from principal | `AdminUserModerationService.java:57,77` | PASS |
| Self-review prevention | `ProviderApplicationService.java:206-208`, `VeterinaryProfile.java:211`, `PharmacyBranch.java:192`, `LivestockListing.java:227` | PASS |
| Block revokes all user refresh tokens | `UserModerationService.java:58` | PASS |
| Admin cannot be blocked / self-block | `UserModerationService.java:80,85` | PASS |
| No second auth system / no generated password | `SecurityConfig.java:97-99` | PASS |

### E.2 Authentication edge cases requested

| # | Case | Finding |
|---|---|---|
| 1 | Concurrent refresh | **PASS.** Row lock serialises; loser gets `401 REFRESH_TOKEN_REUSE_DETECTED`; family revoked. Verified by test and code. |
| 2 | Concurrent logout vs refresh | **FAIL (MEDIUM, C4-004).** `logout` uses the non-locking `findByTokenHash` (`AuthService.java:172`) and revokes only the presented token; a descendant issued concurrently stays valid, and stale `replaced_by_token_id` can be overwritten. |
| 3 | Token-family revocation | **PARTIAL.** Reuse revokes the family (`AuthService.java:125-126`); logout does not. |
| 4 | Blocked account | **PASS.** Access token → 403 `ACCOUNT_BLOCKED`, refresh → 403, all tokens revoked. |
| 5 | JWT secret validation | **PASS (length/blank).** No entropy or known-default check; a long but guessable secret would be accepted (INFO). |
| 6 | Cookie security | **PASS.** `HttpOnly`/`Secure`(prod)/`SameSite=Lax`; no `Domain`; path-scoped. `__Host-` prefix not used (INFO only). |
| 7 | CSRF path normalization | **PASS.** `;param`, `%72efresh`, trailing slash and context path are covered by tests. |
| 8 | Rate-limit bypass | **PARTIAL (C4-003).** Per-IP only, no per-account lockout; `X-Forwarded-For` right-most hop is correct for the single proxy; per-instance state multiplies limits when scaled; fixed-window boundary allows 2× burst. |

Additional observed behaviour: the SPA's single-flight refresh (`apiClient.ts`) prevents its own concurrent refresh, but **two browser tabs** refreshing at the same instant still hit the reuse path and log the user out (secure-by-default; C4-013).

---

## F. Application / API Security

| Area | Evidence | Status |
|---|---|---|
| Identity | `AuthController`, `UserController`, `ProviderApplicationController`; DTOs exclude role/status; phone format validated; BCrypt(12) | PASS |
| Veterinary | `ProviderVeterinaryProfileController` `hasRole('PROVIDER')`; ownership via principal; self-review blocked | PASS |
| Pharmacy | `ProviderPharmacyController` provider-only; multiple branches per provider by design; self-review blocked | PASS |
| Livestock | `OwnerLivestockController` `hasAnyRole('USER','PROVIDER')`; `findActiveOwned` (`LivestockListingService.java:444-448`); non-owned → 404 | PASS |
| Administration | `/api/v1/admin/**` → ADMIN at URL and method level; verified by `AdminUserReadApiIntegrationTest` and focused suite | PASS |
| Unified moderation | Audit rows append-only via `EntityManager.persist` only; no update/delete API (`ModerationActionRepositoryAdapter`) | PASS |
| Audit immutability | `008-create-moderation-actions.yaml` trigger rejects UPDATE/DELETE; `moderator_id` FK `ON DELETE RESTRICT`; target has no FK | PASS |
| Activity log | `AdminActivityLogController` ADMIN-only; size capped (`ActivityLogQueryService.java:72`) | PASS |
| File upload | 5 MB (`LivestockPhoto.MAX_PHOTO_BYTES`), 5 per listing (`LivestockListingService.java:179`), magic-byte detection, declared MIME must agree, UUID keys | PASS |
| Photo delivery | `PublicLivestockController` public only for publicly visible listings; owner/admin for hidden; `nosniff`, `inline`, cache split public/private | PASS |
| Ownership enforcement | No owner id in any request DTO (grep); principal-derived everywhere; `findActiveOwned` (`LivestockListingService.java:444`) | PASS |
| Public visibility | Repository predicates + domain `isPubliclyVisible()` double-check; rejected/pending/blocked hidden | PASS |
| Error handling | `GlobalExceptionHandler` returns stable codes; unexpected errors log and return generic 500; no stack traces/PCI/PII in responses | PASS |
| Input validation | Bean Validation on commands; phone/currency/location cross-checks; `@Valid` on all mutating endpoints | PASS |
| Pagination limits | `Math.max(page,0)` + `clampSize` (max 50) in livestock/veterinary/pharmacy; admin services `MAX_SIZE` | PASS |
| Query safety | Spring Data specifications and bound parameters only; no string-concatenated SQL | PASS |
| Storage safety | Root-confined `root.resolve(key).normalize().startsWith(root)` (`LocalLivestockPhotoStorageAdapter.java:114-116`) | PASS |
| Metadata stripping | Uploaded bytes stored unchanged; EXIF/GPS retained (C4-009) | PARTIAL |

No new authorization bypass, IDOR, SQL injection or mass-assignment issue was found.

---

## G. Infrastructure and TLS

| Item | Evidence | Status |
|---|---|---|
| Prod topology | `docker-compose.prod.yml`: only `proxy` publishes `80`/`443`; Postgres/backend/frontend are `expose`-only | PASS |
| Isolation verification | `docker compose config` shows ports on `proxy` only (80, 443) | PASS |
| Persistence | named volumes `postgres_data`, `livestock_photos` | PASS |
| Health checks | Postgres `pg_isready`; backend `wget …/actuator/health` (wget installed in `backend/Dockerfile`); frontend/proxy `wget` | PASS |
| Restart policy | `unless-stopped` on all four services | PASS |
| Log rotation | `json-file`, `max-size 10m`, `max-file 3` on all services | PASS |
| Secrets required | Compose `:?` for `POSTGRES_USER/PASSWORD`, `PUBLIC_ORIGIN/HOST`, `JWT_SIGNING_SECRET`, `TLS_CERT_DIR` | PASS |
| Backend runtime user | non-root `vetconnect` (`backend/Dockerfile:17-22`) | PASS |
| Prod profile enforcement | `SPRING_PROFILES_ACTIVE=prod` + `ProductionConfigurationGuard` + required `CORS_ALLOWED_ORIGINS` | PASS |
| Rate limiting | 4 Nginx zones + app filter; `limit_req_status 429` | PASS |
| Nginx syntax | `nginx -t` success (prod template with dummy cert; dev config) | PASS |
| Edge headers | HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` (`nginx.prod.conf.template:54-57`) | PASS |
| CSP | absent at both layers | FAIL (C4-006) |
| Container hardening | no `read_only`, `cap_drop`, `security_opt`, memory/CPU limits | PARTIAL (C4-010) |
| Image pinning | mutable tags; no digests; no Gradle `distributionSha256Sum` | PARTIAL (C4-011) |
| Dev Compose exposure | `postgres` and `backend` publish on all interfaces (`docker-compose.yml`) | PARTIAL (C4-014) |
| Forwarded headers | Nginx sets `X-Forwarded-*`; Spring has no `server.forward-headers-strategy` | INFO (C4-016) |
| **TLS operational** | Template requires `fullchain.pem`/`privkey.pem`; **no certificate exists for this deployment and no live proxy was started** | **NOT VERIFIED** |

**Configured TLS ≠ operational HTTPS.** This audit found only a correct, syntax-valid TLS configuration. It does **not** assert that HTTPS works: there is no real certificate, no DNS, no live proxy, and no observed HTTPS handshake. If certificates are missing, Nginx fails to start (fail-safe), and Compose requires `TLS_CERT_DIR`.

---

## H. Backup and Recovery

| Requirement | Evidence | Status |
|---|---|---|
| PostgreSQL backup | `scripts/backup/backup-postgres.sh` (`pg_dump -Fc`, `pg_restore --list`, major-version match check) | Implemented |
| Uploads backup | `scripts/backup/backup-uploads.sh` (verified `tar.gz`) | Implemented |
| Checksums | SHA-256 per artifact plus unified manifest (`backup-all.sh:69-78,118-121`) | Implemented |
| Fail-closed status | `BACKUP_STATUS=SUCCESS/FAILED`; failure exits 1 | Implemented |
| Restore safety | refuses protected DB, port 5432, original uploads dir; `--single-transaction --exit-on-error` | Implemented |
| Retention | `prune-backups.sh`, 7 days / 7 verified minimum, dry-run | Implemented |
| Recovery procedure | `docs/operations/BACKUP_AND_RESTORE.md` | Implemented |
| Tested | Phase B isolated restore drill (row counts and file checksums matched); not re-run in C4 (no destructive actions) | Tested (prior phase) |
| Scheduled | **No cron/systemd unit, no scheduler in the repository** | **Absent** |
| Offsite | **No transfer/encryption step** | **Absent** |
| Monitored | **No alerting on backup failure** | **Absent** |

Backups exist and have been proven once against an isolated PostgreSQL 16 instance, but there is **no evidence of a running schedule, no offsite copy, no encryption and no monitoring**. This is insufficient for Limited or Public Production as-is (C4-007).

---

## I. Playwright and Browser E2E

**Status: NOT VERIFIED (not executed in this audit).** No E2E stack was started and no browser was installed (`Chrome: not found`; Playwright browsers not installed). Pointing the suite at development or production was not attempted.

Note: during this audit a concurrent process produced an **uncommitted** revision of the C3 report claiming `frontend/e2e/auth.spec.ts` passed 7/7 against its own isolated stack. This audit did not observe that run and does not rely on it; treat it as a claim to re-verify in C5.

Static review of the suite:

| Check | Evidence |
|---|---|
| Journeys covered | `auth.spec.ts` (register, login, invalid creds, protected redirect, logout+revocation, reload restore, 401→refresh→retry), `livestock.spec.ts`, `pharmacy.spec.ts`, `veterinary.spec.ts`, `provider-application.spec.ts`, `admin.spec.ts` |
| Admin route protection | `admin.spec.ts:82` non-admin kept out, `:91` anonymous redirected to login |
| Isolation | `playwright.config.ts` starts only the Vite dev server; backend must be pre-started with `docker-compose.e2e.yml` (project `vetconnect-e2e`, DB `vetconnect_e2e`, ports 55432/58080), short access-token TTL for deterministic refresh |
| Refresh/logout in browser | Covered by `auth.spec.ts:85,94`
| Mobile/tablet | `responsive/smoke.spec.ts` runs on 1024, 768 and 390 px (overflow, keyboard operability, nav toggle) |
| Workers/retries | `workers: 1`, `retries: 0`, `reuseExistingServer: false` |

The suite is well targeted, but its last green run is not established in this audit. This is a **release-evidence gap**, not a detected defect.

---

## J. Performance and Operational Risks

| Item | Evidence | Severity |
|---|---|---|
| N+1 on catalog pages | `LivestockListingService.toPublicDto` calls `photos()`, `regionName()`, `districtName()` per item (`:519,536,560,564`); only `photos()` is a per-item query but location lookups add 2 more → ≈61 statements for 20 listings; no `@Cacheable` on `LocationQueryService` | MEDIUM (C4-002) |
| Missing indexes | Public search, moderation queue, owner, family and audit indexes exist (migrations 003/006/007/008) | PASS |
| Unbounded queries | page/size clamped to ≤50; admin `MAX_SIZE`; activity log capped; no unbounded `findAll` on user-driven paths (except audited `findAllStorageKeys` in the cleanup job) | PASS |
| Upload limits | 5 MB/file, 5 files/listing, 7 MB request, `client_max_body_size 7m`, `max-swallow-size 7MB` | PASS |
| Frontend bundle | main chunk **753.59 kB** (gzip **206.33 kB**); no manual vendor split | LOW (C4-012) |
| Timeouts | Tomcat defaults; no explicit connection/read timeouts on the Nginx→backend proxy; DB pool defaults (Hikari 10) | LOW |
| Rate limiting | present, per-IP, fixed window, per instance | PARTIAL (C4-003) |
| Logging | structured Logstash format in prod; correlation id; unexpected errors log stack traces server-side only; no request-body/token logging found | PASS |
| Resource exhaustion | in-memory limiter prunes above 50k keys; no container memory/CPU limits set | PARTIAL (C4-010) |
| Container constraints | none (`docker-compose.prod.yml`) | PARTIAL |

No destructive load testing was performed.

---

## K. Release Readiness Matrix

| Area | Evidence | Status | Severity | Private Beta | Limited Production | Public Production |
|---|---|---|---|---|---|---|
| Repository hygiene | clean tree at start; `.env` untracked; `git diff --check` clean; concurrent edits during audit | PASS | — | OK | OK | OK |
| C1/C2 remediation | source + focused tests; 45/45, 353/353 | PASS | — | OK | OK | OK |
| Backend dependency security | 24 advisories, 7 critical, 2 without 6.2.x fix | FAIL | HIGH | OK (acceptance) | Risk acceptance | **Block** |
| Frontend dependency security | `npm audit` 0 | PASS | — | OK | OK | OK |
| Authentication core | JWT/DB reload, rotation, reuse, CSRF, cookies | PASS | — | OK | OK | OK |
| Logout / family revocation | `AuthService.java:167-176` | PARTIAL | MEDIUM | OK | Fix | Fix |
| Token retention / absolute session | no purge job | PARTIAL | MEDIUM | OK | Fix | Fix |
| Abuse resistance | IP limits only, no lockout | PARTIAL | MEDIUM | OK | Risk acceptance | Fix |
| Authorization / IDOR | admin rules, ownership, self-review | PASS | — | OK | OK | OK |
| Audit immutability | DB trigger + append-only adapter | PASS | — | OK | OK | OK |
| Upload / photo delivery | magic bytes, limits, root confinement, nosniff | PASS | — | OK | OK | OK |
| Error handling / validation | generic 500s, Bean Validation | PASS | — | OK | OK | OK |
| TLS / HTTPS | configuration valid; no certificate, no live proxy | NOT VERIFIED | HIGH | Operator step | Operator step | **Block** |
| Network isolation | only proxy publishes 80/443 | PASS | — | OK | OK | OK |
| Security headers | HSTS/nosniff/frame/referrer | PASS | — | OK | OK | OK |
| CSP | absent | FAIL | MEDIUM | OK | Fix | Fix |
| Container hardening | no limits/read-only/cap_drop | PARTIAL | LOW | OK | Fix | Fix |
| Supply-chain pinning | mutable tags, no wrapper checksum | PARTIAL | LOW | OK | OK | Fix |
| Backup implemented | scripts + prior drill | PASS | — | OK | OK | OK |
| Backup scheduled/offsite/monitored | absent | FAIL | HIGH | OK | **Block** | **Block** |
| Playwright E2E evidence | suite complete; not executed | NOT VERIFIED | MEDIUM | OK | Operator run | Operator run |
| Performance (N+1, bundle) | 61 queries/page; 753 kB chunk | PARTIAL | MEDIUM | OK | OK | Fix |
| Monitoring / alerting | nothing in repository | NOT VERIFIED | HIGH | OK | **Block** | **Block** |
| Documentation | SECURITY.md, runbooks present; minor drift | PASS | — | OK | OK | OK |

---

## L. Prioritized Remediation Roadmap

**P0 — before Limited Production**
1. **C4-008:** Obtain a certificate, point DNS, deploy the proxy, and record a live HTTPS + `Secure` cookie checkthrough the real proxy.
2. **C4-007:** Install a backup schedule (cron/systemd timer), add encrypted off-host transfer, and alert on `BACKUP_STATUS=FAILED`. Re-run the restore drill on the production topology.
3. **C4-001:** Decide the dependency path: either override Tomcat ≥10.1.59 / Jackson ≥2.21.7 within Boot 3.5.x, or schedule Boot 4 (Spring 7) for the two unpatched Spring 6.2.x criticals. Record a written risk acceptance for the three NOT VERIFIED Tomcat items.
4. **Monitoring:** add health/error/backup/429 alerting before real users.

**P1 — during Limited Production**
5. **C4-004:** Revoke the token family on logout and use the locking lookup in logout; add a logout/refresh race test.
6. **C4-005:** Scheduled purge of expired/revoked refresh tokens; optional absolute family lifetime.
7. **C4-003:** Per-account progressive lockout for login; a shared limiter (Redis or edge-only) if scaled beyond one backend instance.
8. **C4-006:** Add a CSP at the proxy (`default-src 'self'; object-src 'none'; frame-ancestors 'none'`), tested against the SPA build.
9. **C4-002:** Fix the catalog N+1 with a batch photo query and a cached location lookup.
10. Run the Playwright suite against the isolated E2E stack and store the result with the release record.

**P2 — before Public Production**
11. **C4-010:** `cap_drop: [ALL]`, `read_only` + tmpfs where possible, memory/CPU limits after measuring the host.
12. **C4-011:** Digest-pin base images; add `distributionSha256Sum`; enable Gradle dependency verification; add an SCA gate in CI.
13. **C4-009:** Re-encode uploaded images (strip EXIF/GPS, normalize dimensions).
14. **C4-012:** Split the vendor chunk; set a bundle budget.
15. **C4-014:** Bind dev Compose ports to `127.0.0.1`.
16. **C4-013:** Multi-tab refresh UX (shared broadcast or a short grace window, weighed against reuse detection).

---

## M. Final Verdict

| Target | Verdict | Rationale |
|---|---|---|
| **Private Beta** | **READY WITH LIMITATIONS** | Auth, authorization, CSRF, upload safety and audit integrity were independently verified. Limits: IP-only abuse protection, TLS to be provisioned by the operator, dependency risk acceptance, no scheduled backups. Exposure is small and invite-only. |
| **Limited Production** | **READY WITH LIMITATIONS** | Blockers are operational, not architectural: operational HTTPS, scheduled+offsite+monitored backups, alerting, and a written decision on the 24 backend advisories. Code-level controls are adequate. |
| **Public Production** | **NOT READY** | Blocks on: 7 critical backend advisories with no 6.2.x fix and no SCA gate; no CSP; per-instance, per-IP-only rate limiting with no account lockout; catalog N+1 and an over-budget main bundle; unverified TLS, backups and E2E evidence. |

**Recommended next phase:** `PHASE C5 — OPERATIONAL READINESS & DEPENDENCY REMEDIATION`: deploy the production stack behind a real certificate, wire monitoring + scheduled offsite backups, run the Playwright suite against the isolated stack, and either patch Tomcat/Jackson within Boot 3.5.x or plan the Spring Boot 4 migration for the unpatched Spring 6.2.x criticals.

---

## Findings Register

| ID | Severity | Component | Evidence | Impact | Verification | Remediation | Blocks |
|---|---|---|---|---|---|---|---|
| C4-001 | HIGH | Backend dependencies | §D; OSV query over 88 runtime artifacts | 24 advisories (7 critical); 2 criticals have no 6.2.x fix; no SCA gate in CI | `./gradlew dependencies` + OSV `querybatch` | Upgrade Tomcat/Jackson; plan Boot 4; add SCA gate; written acceptance | Limited (acceptance), Public (block) |
| C4-002 | MEDIUM | Livestock catalog API | `LivestockListingService.java:519,536,560,564` | ≈61 queries per 20-item page; latency and DB load under public traffic | Read code; no caching on `LocationQueryService` | Batch photos; cache locations; measure with a query counter | Public |
| C4-003 | MEDIUM | Rate limiting | `RateLimitFilter.java:75,122-136`; `InMemoryRateLimiter.java:19` | Distributed credential stuffing not stopped; no per-account lockout; per-instance state multiplies limits | Read code + passing tests | Per-account progressive lockout; shared counter at scale | Public |
| C4-004 | MEDIUM | Logout / refresh | `AuthService.java:167-176` (non-locking, single token) | Stolen descendant can survive logout; logout/refresh race leaves a valid session | Code review; C3 documented it | Revoke family on logout; use locking lookup; add race test | None (fix before Public) |
| C4-005 | MEDIUM | Refresh token storage | no purge job (only photo cleanup is `@Scheduled`) | Unbounded table growth; sessions can renew indefinitely | Grep for `@Scheduled`/purge | Scheduled purge; optional absolute family cap | None (fix before Public) |
| C4-006 | MEDIUM | Proxy headers | `nginx.prod.conf.template:54-57` (no CSP) | No defence-in-depth against injected content | Config read | Add CSP; test with the SPA build | Public |
| C4-007 | MEDIUM | Operations | `scripts/backup/*` present; no timer, no offsite, no monitoring | Data loss risk on host failure; failures go unnoticed | Script and repo inspection; Phase B drill only | cron/systemd timer, encrypted offsite, failure alerting, repeat drill | Limited, Public |
| C4-008 | MEDIUM | TLS | `nginx.prod.conf.template:44-45`; `TLS_CERT_DIR` required; no cert present | Cannot assert HTTPS works; users could reach HTTP-only or a broken proxy | Config review + `nginx -t` (syntax only) | Provision cert, deploy, verify HTTPS + cookie attributes live | Limited, Public |
| C4-009 | LOW | Uploads | `LocalLivestockPhotoStorageAdapter.java:67`; validator checks signature only | EXIF/GPS leak; polyglot residual risk | Code review | Re-encode with ImageIO; strip metadata | Public |
| C4-010 | LOW | Containers | `docker-compose.prod.yml` (no `cap_drop`/`read_only`/limits) | Larger blast radius; noisy neighbour | Config review | `cap_drop: ALL`, read-only FS, limits after measurement | Public |
| C4-011 | LOW | Supply chain | Dockerfiles/compose use mutable tags; `gradle-wrapper.properties` has no checksum | Reproducibility and integrity risk | File review | Digest pinning; `distributionSha256Sum`; verification | Public |
| C4-012 | LOW | Frontend bundle | `npm run build` → `index-*.js` 753.59 kB / 206.33 kB gzip | Slower first load on mobile networks | Measured build output | Vendor split; bundle budget | Public |
| C4-013 | LOW | SPA refresh | `apiClient.ts` single-flight is per tab | Two tabs refreshing at once log the user out | Code review | Cross-tab coordination or short grace window | None |
| C4-014 | LOW | Dev Compose | `docker-compose.yml` publishes 5432/8080/5173 on all interfaces | A host running dev Compose on a public IP exposes PostgreSQL | Config review | Bind to `127.0.0.1` | None |
| C4-015 | INFO | Servlet filters | `JwtAuthenticationFilter`/`CookieAuthCsrfFilter` are `@Component` `Filter` beans **and** added to the security chain (`SecurityConfig.java:82-85`) | Each runs twice per request; extra JWT parse and CSRF check | Code review (Spring Boot auto-registers `Filter` beans) | Register as `FilterRegistrationBean` with `setEnabled(false)`, or drop the duplicate registration | None |
| C4-016 | INFO | Rate limiter | `InMemoryRateLimiter.java:38-47` fixed window | 2× burst across a minute boundary; Nginx 429s have no `Retry-After` | Code review | Sliding window if abuse is observed | None |
| C4-017 | INFO | Forwarded headers | Nginx sets `X-Forwarded-*`; no `server.forward-headers-strategy` | Headers are unused; future code must not trust them blindly | Config review | Set the strategy only with trusted proxies | None |
| C4-018 | INFO | Audit process | 24 frontend files modified + 1 new backend test appeared during the audit; external Gradle run aborted the full suite | Full-suite result not independently obtained | `git status`, `ps`, Gradle log | Re-run the full suite in an isolated build directory | None |

---

## Limitations of this audit

- No dynamic penetration test, fuzzing or DAST was performed; no production or E2E stack was started.
- Backend reachability judgments are static. Every case where the code did not definitively exclude exploitation is marked **NOT VERIFIED**.
- The full backend suite could not be run to completion because of concurrent external Gradle activity in the same build directory; only the focused 10-class security suite (45 tests) and the full frontend suite (353 tests) are independently green.
- Playwright browser E2E was **not executed**.
- TLS, backups and monitoring are operator-dependent and were reviewed statically only.
- The repository was being edited by another process during the audit; findings reflect the tree as read between 08:29 and 08:45 +05 on 2026-12-13.

## Safety confirmation

- No application code, dependency, Docker/Nginx file, migration or environment setting was changed.
- `.env` was never read or printed; no secret, password or token appears in this report.
- No database was connected to or modified; no restore, deployment or destructive command was run.
- No file was staged or committed.
- All pre-existing and concurrent work was preserved.
