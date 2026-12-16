# VetConnect — Phase C5.6.6 Spring Boot 4 Migration Final Audit

- **Date:** 2026-12-16
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`
- **HEAD at preflight:** `38b0c78` ("c5_6_1 complated")
- **HEAD at report time:** `07c52d7` ("lifestock refactored") — created by a parallel agent during this phase; it includes the pre-existing parallel work and this phase's test edits (§12)
- **Scope:** Independent final verification of the C5.6.1–C5.6.5 Spring Boot 4.2.0 migration across backend, frontend, Playwright E2E, security/dependencies, database and Docker deployment. No business feature was added; no production server, database or volume was touched.
- **Verdict:** **COMPLETE WITH LIMITATIONS** (§11)

**Safety:** `.env` was not read, printed or modified. No real credentials were used. No command was reset, checked out, stashed or cleaned. Nothing was staged or committed by this phase. Test edits were made only for a real E2E selector regression and two clearly identified debug artifacts. All pre-existing and parallel-agent work was preserved. All Docker/E2E resources used isolated disposable projects and were removed afterward.

---

## 1. Executive summary

The Spring Boot 4.2.0 migration is independently verified on the current tree:

- Backend: fresh `compileJava`, `compileTestJava` and `bootJar` succeeded; **77 test classes / 522 tests passed, 0 failed, 0 errors, 0 skipped** (XML reports), matching the C5.6.4 baseline exactly.
- Dependencies: Boot 4.2.0 / Spring Framework 7.1.0 / Spring Security 7.2.0 / Hibernate 7.4.15.Final / Liquibase 5.0.4 / Tomcat 11.0.27 / Jackson 3.1.8 / PostgreSQL JDBC 42.7.14 align with the BOM. OSV scan of 108 production and 157 test coordinates found **no advisories**; suppressions file is empty.
- Frontend: `npm ci` succeeded from the lockfile; Vitest **53 files / 369 tests passed**; TypeScript typecheck and production build passed; bundle contains same-origin `/api/v1` and no localhost API URLs.
- Playwright: final full run **61 passed, 3 skipped, 0 failed** (exit 0). The 3-test difference from the C5.4.1 baseline (64 passed, 3 skipped) is exactly the 3 debug tests removed from `zzdebug.spec.ts` and `zzdebug2.spec.ts`. One real E2E selector regression after the M08 veterinarian redesign was fixed in the test.
- Docker: backend image builds, runs Java 21 as non-root `vetconnect`, production Compose has all healthchecks healthy, Liquibase fresh migration succeeds, Nginx proxy serves API/frontend with security headers, cookies are `Secure; HttpOnly; SameSite=Lax`, prod configuration fails closed, graceful shutdown works, and **automatic restart after a real JVM crash was verified** (SIGSEGV, exit 139 → `RestartCount` 0→1 → healthy).

Operational/production readiness is not created by the migration. Real TLS/domain, real offsite backup provider, enabled scheduler/monitoring, CSP, EXIF stripping, load testing and DAST remain open (§13).

---

## 2. C5.6.1–C5.6.5 short outcomes (compared)

| Phase | Report verdict | Key result | Cross-check in this audit |
|---|---|---|---|
| C5.6.1 | Foundation complete with limitations | Boot 4.2.0 / Framework 7.1.0 / Security 7.2.0 foundation; compilation and partial suite passed; Docker/frontend not re-exercised; parallel-agent concurrency noted | Foundation is now confirmed by full backend suite, fresh image build and smoke stack |
| C5.6.2 | Complete | Jackson 3 (`tools.jackson`), `TestRestTemplate` → `RestTestClient`, 75 classes / 520 tests, `bootJar`, OSV clean | Jackson 3.1.8 present; no `TestRestTemplate` reference; OSV clean; backend now 77/522 |
| C5.6.3 | Complete | Spring Security 7 audit, 520 tests, no security regression; noted a temporary compile blocker from parallel livestock changes | Compile blocker is gone; full 522-test suite passes with security tests; cookie attributes independently checked in the running prod stack |
| C5.6.4 | Complete with limitations | Hibernate 7.4.15 / Liquibase 5.0.4 audit, 77 classes / 522 tests, N+1 batch preload, OSV clean | Matches this audit's 77/522 result; fresh PostgreSQL 16 Liquibase migration re-verified in Docker |
| C5.6.5 | Complete with limitations | Image build, Compose/Nginx validation, production stack smoke, 522-test reference, **automatic restart NOT VERIFIED** | All C5.6.5 checks re-run; automatic restart is now verified (§10). Note: C5.6.5 text calls C5.6.4 "COMPLETE"; C5.6.4 was later updated by a parallel agent to "COMPLETE WITH LIMITATIONS" — no functional conflict. |

Each result above was re-checked independently in this phase where possible; earlier phase results were not merely copied as evidence.

---

## 3. Backend test results

Commands (single Gradle owner, no concurrent Gradle, `--no-daemon --max-workers=1`, Java 21, Gradle 9.3.0):

| Step | Result |
|---|---|
| `./gradlew compileJava compileTestJava cleanTest test bootJar` | **BUILD SUCCESSFUL** in 4m 36s (exit 0) |
| Forced rerun `./gradlew compileJava compileTestJava bootJar --rerun-tasks` | **BUILD SUCCESSFUL** in 16s (all three tasks executed) |
| `bootJar` artifact | `backend/build/libs/vetconnect-backend-0.1.0-SNAPSHOT.jar`, 68,921,307 bytes |
| XML tally (`backend/build/test-results/test/TEST-*.xml`) | 77 classes, 522 tests |

| Metric | Value |
|---|---|
| Test classes | **77** |
| Total tests | **522** |
| Passed | **522** |
| Failed | **0** |
| Errors | **0** |
| Skipped | **0** |

Baseline comparison: C5.6.4 recorded 77 classes / 522 tests (520 after C5.6.3 + 2 new tests from `FilterRegistrationIntegrationTest` and `LivestockQueryCountIntegrationTest`). The final result matches exactly; no test was removed, skipped or weakened.

Coverage confirmed by executed XML results:

- Architecture: `com.vetconnect.architecture.ModularArchitectureTest` present and passed.
- Context/database: `ApplicationContextIntegrationTest`, `GeoReferenceMigrationIntegrationTest`, `ModerationMigrationRollbackTest` — PostgreSQL 16 via Testcontainers, Liquibase migration/rollback and schema validation exercised by the suite.
- Authentication/refresh lifecycle: `AuthLifecycleE2ETest`, `AuthTokenSecurityE2ETest`, `IdentityAuthIntegrationTest`, `RefreshTokenConcurrencyIntegrationTest`, `C53LogoutFamilyRevocationIntegrationTest`, `C53AccountLoginThrottlingIntegrationTest`, `C53SessionLifetimeAndCleanupIntegrationTest`.
- Security: `RbacAuthorizationMatrixE2ETest`, `CsrfE2ETest`, `CorsSecurityE2ETest`, `ProdProfileCookieSecurityE2ETest`, `CookieAuthCsrfFilterTest`, `RateLimitFilterTest`.
- Rate limiting: `RateLimitIntegrationTest`, `RateLimitRegistrationRefreshIntegrationTest`.
- Business CRUD/moderation/admin: `LivestockApiIntegrationTest`, `PharmacyApiIntegrationTest`, `VeterinaryApiIntegrationTest`, `AdminDashboardIntegrationTest`, `LivestockQueryCountIntegrationTest`, moderation/audit integration tests and cross-module E2E tests.
- Filter registration: `FilterRegistrationIntegrationTest`.

---

## 4. Frontend test results

All steps were run sequentially in `frontend/`:

| Step | Result |
|---|---|
| Lockfile verification / `npm ci --no-audit --no-fund` | **PASS** (exit 0; `package-lock.json` present; 231 packages installed) |
| `npm test` (Vitest) | **PASS** — 53 test files, 369 tests passed, 0 failed (26.2s) |
| `npm run typecheck` (`tsc -b --noEmit`) | **PASS** (exit 0) |
| `npm run build` | **PASS** (exit 0, 4.30s); existing >500 kB chunk warning remains (main chunk 766.59 kB, gzip 209.76 kB) |
| Localhost URL search in `dist` | **NO_LOCALHOST_IN_DIST** — no `localhost:8080` or `127.0.0.1:8080` |
| Same-origin API base | Bundle contains `apiBaseUrl:W_("/api/v1")` and `"/api/v1"` |

Baseline comparison: 53 files / 369 tests matches the C5.6.5 result exactly. No frontend test failure occurred; no assertion was changed or weakened.

---

## 5. Playwright E2E results

### 5.1 Environment

- Isolated Compose project(s) `vetconnect-e2e-c566*` with `docker-compose.yml` + `docker-compose.e2e.yml` + a temporary `/tmp` override that only raised the E2E rates (`RATE_LIMIT_*=1000`) for the single-IP test runner.
- PostgreSQL 16 on `55432`, backend on `58080` (fresh disposable volumes), Playwright's own Vite dev server on `5173`.
- Test-only E2E values (admin bootstrap, JWT secret, etc.) were supplied via a temporary `/tmp` env file; no real secret or development/production volume was used. Every stack was removed with `down -v`.
- Chromium only; `workers: 1`, `retries: 0` (committed configuration).

### 5.2 Debug artifacts and test fix

- `frontend/e2e/zzdebug.spec.ts` (cookie-rotation console probe) and `frontend/e2e/zzdebug2.spec.ts` (duplicate of the provider-application journey with console dumps and fixed waits) were identified as tracked debug artifacts with no references elsewhere. Both were removed (3 tests total).
- `frontend/e2e/veterinary.spec.ts`: after the M08 veterinarian directory redesign, the card heading is nested deeper in the DOM, so the previous selector (`div` with heading `.last()`) selected an inner wrapper that does not contain the `Batafsil` link. The selector now also filters by the `Batafsil` link so it targets the actual card root. Assertions are unchanged; no product code was changed.

### 5.3 Runs

The first two full runs failed due to environment network instability, not product assertions:
- Run 1: 56 passed, 5 failed, 3 skipped — failures were `ERR_NETWORK_CHANGED` on Vite module/Google Fonts requests and one veterinary selector timeout.
- Run 2: 58 passed, 3 failed, 3 skipped — failures were `page.goto` 30s timeouts (Vite/Google Fonts load) plus the veterinary selector.
- Run 3 (`--last-failed`): 2 passed, 1 failed — only the veterinary selector remained (fixed afterward).
- **Final full run after the selector fix: 61 passed, 3 skipped, 0 failed, exit 0 (3.5 minutes).**

Note: IPv6 to external hosts was unreachable in this environment (`curl -6` failed while IPv4 returned 200). The app's `index.html` loads Google Fonts externally, so Chromium's `load` event can wait on those requests when the host network changes; this is a test-environment limitation, not an application regression.

### 5.4 Baseline comparison and skips

- C5.4.1 baseline: 64 passed, 3 skipped.
- This run after removing the 3 debug tests: **61 passed, 3 skipped** — exact expected delta (64 − 3 = 61).
- All 3 skips are by design: `mobile navigation toggle works on narrow viewports` skips when viewport width > 768 in the `desktop` (1440), `laptop-1280` and `tablet-1024` projects; it runs and passes in `tablet-768` and `mobile-390`.
- Covered areas passed: authentication/registration/login/logout/refresh, provider application approve/reject, veterinary profiles, pharmacy branches, livestock listing/photo/moderation, admin control center, responsive layout on five viewports, mobile navigation.

---

## 6. Spring dependency alignment

Resolved coordinates from Gradle (`runtimeDependencyCoordinates` 108 artifacts, `testDependencyCoordinates` 157 artifacts):

| Component | Resolved version | Status |
|---|---|---|
| Spring Boot | 4.2.0 | Aligned with BOM |
| Spring Framework (`spring-core`, `spring-webmvc`) | 7.1.0 | Aligned |
| Spring Security (`spring-security-core`, `spring-security-web`) | 7.2.0 | Aligned |
| Hibernate ORM | 7.4.15.Final | Aligned |
| Liquibase Core | 5.0.4 | Aligned |
| Tomcat Embed | 11.0.27 | Aligned |
| Jackson 3 (`tools.jackson.core`) | 3.1.8 | Primary JSON stack |
| Jackson 2 (`com.fasterxml.jackson.core`) | 2.21.8 (annotations 2.21) | Present only transitively via `jjwt-jackson:0.12.6`; not removed (JWT JSON backend) |
| PostgreSQL JDBC | 42.7.14 | Aligned |
| JJWT (`api`, `impl`, `jackson`) | 0.12.6 | Runtime JWT stack |
| Hibernate Validator | 9.1.6.Final | Aligned |
| JUnit Jupiter | 6.1.3 | Test stack |
| Testcontainers | 2.0.5 | Test stack |
| Gradle / Java | 9.3.0 / 21.0.13.1 | Build/runtime verified |

No obsolete Boot-3 overrides remain. Jackson 2 remains intentionally isolated for `jjwt-jackson`; it is documented and not force-removed.

---

## 7. OSV security scan

```
python3 scripts/security/osv_scan.py --production /tmp/c566-prod.txt --dev /tmp/c566-dev.txt
```

| Scan | Coordinates | Findings |
|---|---|---|
| Production/runtime | 108 | **No known advisories** |
| Development/test | 157 | **No known advisories** |

- `SCA GATE PASSED: no unsuppressed CRITICAL/HIGH production advisories.` (exit 0)
- Severity breakdown: CRITICAL 0, HIGH 0, MODERATE 0, LOW 0 in both scopes.
- `scripts/security/osv-suppressions.txt`: header comments only, **no suppression entries**. Nothing was suppressed.

---

## 8. Hibernate and Liquibase verification

- C5.6.4 audit (final verdict COMPLETE WITH LIMITATIONS) confirmed Hibernate 7.4.15 mappings, transactions, locking, PostgreSQL dialect, schema validation, N+1 query mitigation and Liquibase 5.0.4 changesets/rollback.
- This phase's backend suite re-executed `ApplicationContextIntegrationTest`, `GeoReferenceMigrationIntegrationTest` and `ModerationMigrationRollbackTest` against PostgreSQL 16 Testcontainers: all passed within the 522-test run.
- Independent fresh-database verification in the disposable production stack: Liquibase created `databasechangelog`, acquired the change-log lock and executed changesets (`001-create-geo-tables`, `002-seed-uzbekistan-geo`, `003-create-identity-tables`, ...); Spring Boot started with `ddl-auto: validate` and became healthy with no migration errors.
- `LivestockQueryCountIntegrationTest` and `FilterRegistrationIntegrationTest` are present and passed.

---

## 9. Docker image and Compose verification

| Check | Result |
|---|---|
| Backend image build (`docker build -t vetconnect-backend:c566 ./backend`) | **PASS** (exit 0; cached multi-stage build) |
| Java runtime | `openjdk version "21.0.13.1"` (Temurin 21) |
| Non-root runtime | `User=vetconnect`, `uid=100(vetconnect) gid=101(vetconnect)` |
| Entrypoint / port | `["java","-jar","/app/app.jar"]`, `EXPOSE 8080/tcp` |
| Development Compose config | **PASS** (`docker compose -f docker-compose.yml --env-file /tmp/... config -q`) |
| Production Compose config | **PASS** (`docker compose -f docker-compose.prod.yml --env-file /tmp/... config -q`) |
| Nginx dev config | **PASS** (`nginx -t` successful on nginx:1.27-alpine) |
| Nginx prod template | **PASS** (rendered with envsubst + disposable `/tmp` self-signed cert; `nginx -t` successful) |
| Disposable production stack (`vetconnect-c566-smoke`, placeholder env, proxy mapped to 18080/18443) | All four services **healthy**: backend, frontend, PostgreSQL 16, proxy |
| Backend actuator health | Direct: `{"groups":["liveness","readiness"],"status":"UP"}` |
| Spring startup | Tomcat started; `Started VetConnectApplication in 13.142 seconds` (first stack) |
| PostgreSQL health | `vetconnect-prod-postgres` healthy |
| Liquibase startup | Change-log lock acquired, changesets ran, startup succeeded |
| Nginx → backend API | `GET https://example.invalid:18443/api/v1/health` → `{"success":true,"data":{"status":"UP"},...}` |
| HTTP → HTTPS | `http://...:18080/` → `301` to `https://example.invalid/` |
| Frontend static assets | Index `HTTP/2 200`, expected title; `/assets/index-*.js` → `200 application/javascript` |
| SPA fallback | `/deep/spa/route` → `200 text/html` containing `id="root"` |
| Security headers | `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin` present |
| Upload volume permissions | Volume `vetconnect-c566-smoke_livestock_photos` mounted rw; owner `vetconnect:vetconnect`; non-root create/remove probe succeeded |
| Production fail-closed | Running prod profile with localhost CORS failed with `Production CORS origin must not be localhost: http://localhost:5173` |
| Cookie security | Login response: `Set-Cookie: vetconnect_refresh=<redacted>; Path=/api/v1/auth; Max-Age=604799; Expires=...; Secure; HttpOnly; SameSite=Lax` |
| Graceful shutdown | `docker stop -t 30` completed in ~0–1s, exit code 143; logs: `Commencing graceful shutdown...`, `Graceful shutdown complete`, `HikariPool-1 - Shutdown completed.` |
| Teardown | All disposable containers, network and both disposable volumes removed; existing volumes (`vetconnect_postgres_data`, `vetconnect_e2e_postgres_data`, `vetconnect_livestock_photos`) untouched |

---

## 10. Automatic restart test

**Result: PASS (VERIFIED)** on a separate disposable stack (`vetconnect-c566-restart`) with disposable PostgreSQL and upload volumes and placeholder environment values.

Procedure and evidence:

1. Stack reached all-healthy; backend status `running healthy`, `RestartCount=0`, `StartedAt=2026-12-16T10:10:07.230392516Z`.
2. First attempt: `SIGABRT (6)` to JVM PID 1 from inside the container did not terminate the process (exit 0, still healthy). Not counted as a crash.
3. Real crash induced: `kill -11 1` (SIGSEGV) from inside the container to JVM PID 1.
4. Evidence of genuine JVM crash:
   - Docker `die` event recorded `"exitCode":"139"` (128 + SIGSEGV) for container `vetconnect-prod-backend`.
   - Container logs: `# A fatal error has been detected by the Java Runtime Environment: # SIGSEGV (0xb) ... pid=1, tid=1`.
5. Restart policy acted: `docker inspect` poll showed `running/starting/rc=1` then `running/healthy/rc=1`; `RestartCount` increased **0 → 1**; `StartedAt` changed to `2026-12-16T10:10:42.676522084Z`.
6. After restart, logs show `Started VetConnectApplication in 8.747 seconds`; proxied `GET /api/v1/health` returned `{"success":true,"data":{"status":"UP"},...}`.
7. Disposable stack and volumes were removed; no dev/production volume was touched.

This is a real process crash, not a graceful `docker stop`. The earlier C5.6.5 limitation is resolved.

---

## 11. Regressions found and fixes applied

| Item | Classification | Action |
|---|---|---|
| `veterinary.spec.ts` card selector after M08 redesign | Real E2E test regression (test-only; product card/link works) | Added `.filter({ has: getByRole('link', { name: 'Batafsil' }) })` to select the card root; assertions unchanged; final full Playwright suite passed |
| `frontend/e2e/zzdebug.spec.ts`, `zzdebug2.spec.ts` | Tracked debug artifacts with console dumps/fixed waits, no unique coverage | Removed safely (no references); baseline count explained (64 → 61 passed, 3 skipped) |
| Playwright `ERR_NETWORK_CHANGED` / `page.goto` timeouts in intermediate runs | Environment network instability (IPv6 unreachable; external Google Fonts/Vite dev requests), not product regression | Complete final suite passed on rerun; no product/test weakening |
| C5.6.5 report's cross-reference to C5.6.4 verdict as "COMPLETE" | Stale cross-reference after parallel C5.6.4 report update | Documented here; no edit to C5.6.5 report |
| C5.6.3 temporary compile blocker from parallel livestock interface change | Resolved before this phase | Full compile and 522-test suite pass |

No backend or frontend production code was changed in this phase. No new business functionality was added.

---

## 12. Changed files and repository state

Files changed by this phase (before the parallel agent's commit):

- **Added:** `docs/audit/PHASE_C5_6_6_BOOT4_MIGRATION_FINAL_AUDIT.md` (this report; untracked at report write time)
- **Modified:** `frontend/e2e/veterinary.spec.ts` (card selector fix, 1 line)
- **Deleted:** `frontend/e2e/zzdebug.spec.ts`, `frontend/e2e/zzdebug2.spec.ts`

During the phase a parallel agent created commit `07c52d7` ("lifestock refactored"), which includes the earlier parallel work plus the two E2E changes above and the C5.6.3/C5.6.4/C5.6.5 reports. This phase did **not** stage or commit anything.

Preflight snapshot (HEAD `38b0c78`): 10 modified files + 3 untracked backend files from parallel work, plus 2 untracked audit reports; no active Gradle/Playwright/Java processes; two tracked debug specs found. All pre-existing work was preserved.

---

## 13. Remaining production risks

Status is reported honestly; "done" means exercised/verified, not merely present in the repository.

| Risk / requirement | Status | Evidence / gap |
|---|---|---|
| Real domain and TLS | **NOT DONE** | Production Nginx TLS template exists and `nginx -t` passes with a disposable self-signed cert; no real domain/certificate exists or was deployed. HTTPS is not operational in production. |
| Offsite backup provider real integration | **NOT DONE** | Adapter and tests exist; only mock S3/local stand-in exercised; no real provider credentials, bucket or upload verified (C5.2.2/C4.3). |
| Backup scheduler and monitoring | **PARTIAL** | Scripts, systemd unit templates and local tests exist; units not enabled/installed on this host; no real alert receiver or delivery verified. Production timer installation is an operator step. |
| Restore drill | **DONE (local/synthetic scale)** | Phase B/C5.2 isolated PostgreSQL 16 drill passed (35/35 checks: restore, row counts, hashes, FKs, uploads, tamper rejection). Not re-run in this phase; production-size restore timing unmeasured. |
| Prometheus / alerting | **PARTIAL** | `infrastructure/monitoring/` Compose/Prometheus/Alertmanager configs exist; stack is not running, no real webhook/alert delivered, not integrated into a live deployment. |
| Rate limiting multi-instance | **OPEN (design limitation)** | `InMemoryRateLimiter` is per-JVM/per-IP; limits are not shared across multiple backend replicas. Suitable for single-instance/small beta, not horizontally scaled production. |
| N+1 performance measurements | **PARTIAL** | Batch photo preload and `LivestockQueryCountIntegrationTest` verify query-count behaviour; no production-scale latency/throughput/load measurement. |
| CSP and EXIF stripping | **NOT DONE** | No `Content-Security-Policy` header in Nginx; uploaded images are stored unchanged (EXIF/GPS retained). Both remain open from earlier audits (C4-006/C4-009). |
| Container hardening | **PARTIAL** | Backend runs non-root, prod publishes only proxy ports, prod profile is fail-closed, healthchecks are present; image tags are not digest-pinned, no read-only rootfs/capability drop/seccomp, and no image vulnerability scan was run. Official Postgres/Nginx run their standard root entrypoint/master. |
| Production load testing | **NOT DONE** | No load/soak test executed. |
| DAST | **NOT DONE** | No dynamic application security test/pentest executed. |
| Real production deployment | **NOT DONE** | Only local disposable Compose stacks were run; no server deploy, DNS, firewall or production database/volume was touched. |

Additional known limitations: `jjwt-jackson` keeps Jackson 2.21.8 at runtime (JWT only); refresh-token cleanup is disabled by default; backups contain personal data (operator access control needed); Playwright is Chromium-only with responsive smoke beyond 1440px; main frontend chunk remains >500 kB.

---

## 14. Release readiness assessment

| Target | Rating | Rationale |
|---|---|---|
| **Development** | **READY** | Full backend (522 tests), frontend (369 tests), Playwright (61 passed / 3 expected skips), OSV clean, local Docker stack and fresh Liquibase migration all pass. |
| **Private Beta** | **READY WITH LIMITATIONS** | Auth/RBAC/CSRF/rate limiting/moderation/admin and production-style stack are verified; Boot 4 removes prior critical dependency blockers. Limitations: TLS/domain and secure cookies require the operator's HTTPS proxy; scheduler/offsite/alerting are not operational; per-IP in-memory limits; no CSP/EXIF stripping. Invite-only, small exposure is acceptable with these accepted risks. |
| **Limited Production** | **NOT READY** | Operational blockers remain: no real TLS/domain deployment, no real offsite backup provider or enabled/observed production timer, no live monitoring/alert delivery, no production-size restore drill or load test, plus missing CSP/EXIF stripping and single-instance rate limiting. Boot 4 migration alone does not close these. |
| **Public Production** | **NOT READY** | All Limited Production blockers plus: no DAST/pentest, no production load test, no image digest pinning/full container hardening, no CSP/EXIF stripping, and unresolved multi-instance rate-limit design. |

---

## 15. Next practical steps

1. Provision the real domain and TLS certificate on the production host; deploy `docker-compose.prod.yml` behind the Nginx proxy; verify HTTPS, HSTS and cookie attributes on the real origin.
2. Choose one canonical backup/scheduler path (repository previously had overlapping implementations), configure a real S3-compatible offsite target with encryption and least-privilege credentials, install the systemd timers, and prove one backup + offsite verify + restore drill on production-scale data.
3. Start and validate the monitoring stack with a real alert receiver; prove at least one alert delivery.
4. Add a CSP at the Nginx layer and test it with the SPA production build; add image re-encoding/EXIF stripping for livestock photo uploads.
5. Pin container images by digest and add container hardening (read-only filesystem where possible, dropped capabilities, no-new-privileges) plus an image vulnerability scan.
6. Run production-like load/soak tests, DAST/pentest, and (if multi-instance is planned) move rate limiting to a shared store.
7. Keep one final owner run of backend + frontend + Playwright in CI on the committed tree after all parallel agents stop.

---

## Final verdict

**COMPLETE WITH LIMITATIONS**

The Spring Boot 4.2.0 migration is verified end-to-end on the current tree: backend 522/522 tests (including architecture, security, Liquibase fresh migration and admin/business flows), frontend 369/369 tests, production build with no localhost API URL, Playwright 61 passed / 3 expected skips, aligned dependency versions, clean OSV scan, Docker image build and production-style Compose smoke stack, fail-closed prod configuration, secure cookie attributes, graceful shutdown, and now verified automatic restart after a real JVM crash. Limitations are operational/production-readiness items (real TLS and deployment, real offsite backup and monitoring, CSP/EXIF stripping, load/DAST, container hardening) and environment-related Playwright network flakiness observed in intermediate runs; they are documented, not hidden.
