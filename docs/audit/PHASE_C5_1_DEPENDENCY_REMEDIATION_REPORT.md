# VetConnect — Phase C5.1 Backend Dependency Security Remediation

- **Date:** 2026-12-13
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Scope:** backend dependency security only. Backup, monitoring, auth refactoring and N+1 work were not touched.
- **Sources:** `docs/audit/PHASE_C4_FINAL_RELEASE_AUDIT.md`, `docs/audit/PHASE_C2_SECURITY_REMEDIATION_REPORT.md`, `docs/audit/PHASE_C3_AUTHENTICATION_E2E_REPORT.md`.
- **Independence:** every advisory was re-queried against the live OSV API for the exact resolved artifacts; patched versions were checked against Maven Central metadata and OSV, not taken from the C4 report.

---

## 1. Initial repository state

Recorded before any change:

| Check | Result |
|---|---|
| `pwd` | `/home/izzatbek/Desktop/vetconnect` |
| `git branch --show-current` | `main` |
| `git log -1 --oneline` | `9a80d99 c3 complated` |
| `git status --short` | 27 modified files + 2 untracked files |
| `git diff --stat` | 27 files changed, 436 insertions(+), 215 deletions(-) |

Pre-existing working-tree content (preserved, never reverted, staged or committed):

- 25 modified files under `frontend/**` (parallel agent work).
- Modified `backend/build.gradle` (a `bootRun` → `local` profile default, authored by another process; kept intact).
- Modified `docs/audit/PHASE_C3_AUTHENTICATION_E2E_REPORT.md`.
- Untracked `backend/src/test/java/com/vetconnect/integration/RateLimitRegistrationRefreshIntegrationTest.java` (preserved).
- Untracked `docs/audit/PHASE_C4_FINAL_RELEASE_AUDIT.md`.

No `.env` or secret value was read. No `git reset`/`checkout`/`restore`/`stash` was used. Nothing was staged or committed.

---

## 2. C4 findings re-verified

C4 §D recorded **24 production-runtime advisories: 7 CRITICAL, 7 HIGH, 10 MODERATE** over 88 runtime artifacts of Spring Boot 3.5.16.

Each finding was re-queried with OSV `querybatch` for its exact `group:artifact:version`, and each affected range/fixed version was read from OSV `GET /v1/vulns/{id}`. The register below is the independent result.

### Critical (7)

| ID | CVE | Dependency (before) | Affected → fixed | Now | Status |
|---|---|---|---|---|---|
| GHSA-9xv2-5v5q-p794 | CVE-2026-65905 | tomcat-embed-core 10.1.55 | 10.1.0-M1 → 10.1.58 | 10.1.63 | **Resolved** |
| GHSA-f525-44xv-f2qj | CVE-2026-65637 | tomcat-embed-core 10.1.55 | 10.1.53 → 10.1.59 | 10.1.63 | **Resolved** |
| GHSA-gcx9-497g-6cp6 | CVE-2026-65182 | tomcat-embed-core 10.1.55 | 10.1.0-M1 → 10.1.58 | 10.1.63 | **Resolved** |
| GHSA-h3x4-894j-xpx5 | CVE-2026-68525 | tomcat-embed-core 10.1.55 | 10.1.0-M1 → 10.1.58 | 10.1.63 | **Resolved** |
| GHSA-j9f9-w8pj-32f8 | CVE-2026-47890 | spring-webmvc 6.2.19 | 6.2.0 → last_affected 6.2.19; fixed 7.0.9 | 6.2.19 | **BLOCKED** |
| GHSA-mqg3-r7h5-24x4 | CVE-2026-55276 | tomcat-embed-core 10.1.55 | 10.1.0-M1 → 10.1.56 | 10.1.63 | **Resolved** |
| GHSA-pc63-qcmh-9cmg | CVE-2026-47884 | spring-webmvc 6.2.19 | 6.2.0 → last_affected 6.2.19; fixed 7.0.9 | 6.2.19 | **BLOCKED** |

### High (7)

| ID | CVE | Dependency (before) | Fixed | Now | Status |
|---|---|---|---|---|---|
| GHSA-7hhh-6rmp-j9qf | CVE-2026-89425 | jackson-core 2.21.4 | 2.21.7 | 2.21.10 | **Resolved** |
| GHSA-cxp5-3px4-pw24 | CVE-2026-91777 | jackson-databind 2.21.4 | 2.21.7 | 2.21.10 | **Resolved** |
| GHSA-h792-v28v-ppgr | CVE-2026-53404 | tomcat-embed-core 10.1.55 | 10.1.56 | 10.1.63 | **Resolved** |
| GHSA-j92g-9f8w-j867 | CVE-2026-54291 | postgresql 42.7.11 | 42.7.12 | 42.7.15 | **Resolved** |
| GHSA-p6pp-m3f8-5c89 | CVE-2026-89407 | jackson-core 2.21.4 | 2.21.7 | 2.21.10 | **Resolved** |
| GHSA-q4xh-88c3-wmh7 | CVE-2026-68497 | jackson-databind 2.21.4 | 2.18.10 / 2.21.6 | 2.21.10 | **Resolved** |
| GHSA-wv8q-qhhj-9h54 | CVE-2026-91776 | jackson-databind 2.21.4 | 2.21.7 | 2.21.10 | **Resolved** |

### Moderate (10 recorded by C4)

Resolved through the same overrides: `GHSA-5gvw-p9qm-jgwh`, `GHSA-5jmj-h7xm-6q6v`, `GHSA-5v3h-fjv2-54fg` (Tomcat), `GHSA-gx83-3vf8-gh7j`, `GHSA-mhm7-754m-9p8w`, `GHSA-vvgp-rfg2-7rr6`, `GHSA-wjgm-6hv5-3cvf`.

Still present (not upgraded, see §10): `GHSA-549f-4rpc-3rw9` (spring-web, no 6.2.x fix), `GHSA-j288-q9x7-2f5v` (commons-lang3 3.17.0 → 3.18.0), `GHSA-qv9r-c865-cp47` (log4j-api 2.24.3 → 2.25.5).

### Totals

| Severity | Before | After |
|---|---|---|
| CRITICAL | 7 | **2** |
| HIGH | 7 | **0** |
| MODERATE | 10 | **3** |
| **Total** | **24** | **5** |

---

## 3. Dependency upgrade table

| Dependency | Managed by Boot 3.5.16 | Applied override | Release line |
|---|---|---|---|
| `org.apache.tomcat.embed:*` | 10.1.55 | **10.1.63** | 10.1.x (unchanged) |
| `com.fasterxml.jackson:*` (BOM) | 2.21.4 | **2.21.10** | 2.21.x (unchanged) |
| `org.postgresql:postgresql` | 42.7.11 | **42.7.15** | 42.7.x (unchanged) |

Resolved tree after the change (from `./gradlew dependencies --configuration runtimeClasspath`):

- `tomcat-embed-core`, `tomcat-embed-el`, `tomcat-embed-websocket` → all **10.1.63**
- `jackson-bom`, `jackson-core`, `jackson-databind` (and datatype/module artifacts) → all **2.21.10**
- `postgresql` → **42.7.15**

No dependency crossed a major or minor boundary.

---

## 4. Per-advisory old → new version

- Tomcat advisories: `tomcat-embed-core 10.1.55 → 10.1.63` (all 7 Tomcat advisories: 5 critical + 1 high + 1 moderate).
- Jackson advisories: `jackson-core/databind 2.21.4 → 2.21.10` (5 high + 6 moderate).
- PostgreSQL JDBC: `42.7.11 → 42.7.15` (1 high).
- Spring Framework: unchanged at `6.2.19`; 2 critical + 1 moderate remain.

---

## 5. Why these versions

- **Spring Boot 3.5.16 is the latest 3.5.x release** (Maven Central metadata checked). There is no newer 3.5.x BOM to inherit, so the fixes require explicit overrides.
- **Tomcat 10.1.63** is the latest 10.1.x patch. OSV marks all seven Tomcat advisories fixed at ≤10.1.59; 10.1.63 was queried and returns **no advisories**. Keeping every Tomcat module on one version avoids mixed-module incompatibility.
- **Jackson 2.21.10** is the latest 2.21.x patch. The strictest Jackson fixes require 2.21.7 (and one 2.21.6); 2.21.10 was queried and returns **no advisories**. Using the Jackson BOM keeps core/databind/datatype/module artifacts aligned.
- **PostgreSQL JDBC 42.7.15** is the latest 42.7.x patch. The advisory is fixed at 42.7.12; 42.7.15 was queried and returns **no advisories**. It remains compatible with PostgreSQL 16 and the existing Hikari/Liquibase usage.
- The overrides use the Boot BOM property names (`tomcat.version`, `jackson-bom.version`, `postgresql.version`), verified in `spring-boot-dependencies-3.5.16.pom`, so Spring Boot's own dependency management applies them consistently.

---

## 6. Spring Boot 4.x migration decision

**Decision: not performed in C5.1.** A separate migration proposal is required.

Assessment:

| Area | Finding |
|---|---|
| Java | Boot 4 requires Java 17+; the project uses Java 21 → compatible. |
| Spring Framework | Boot 4 brings Spring Framework 7, which is the only fix for CVE-2026-47884 and CVE-2026-47890. |
| Spring Security | Major version change (6.5 → 7.x) with API and configuration changes; the custom JWT/CSRF filter chain must be re-validated. |
| Spring Data / JPA | Major change (Hibernate 6 → 7); entity mappings, specifications and transaction behaviour need regression testing. |
| Liquibase | Must be re-verified against the Boot 4 managed version and the existing changelog. |
| Testcontainers | Plugin/version alignment must be re-checked; integration tests depend on it. |
| Jakarta namespace / API changes | Boot 4 baseline moves to newer Jakarta EE APIs; deprecated Spring APIs used by the code must be migrated. |
| Regression risk | High: auth E2E, refresh rotation, CSRF, rate limiting, Liquibase and Testcontainers suites are all in scope. |

Because 5 of the 7 critical advisories are removed within Boot 3.5.x, a forced major migration was not justified in this phase. The two remaining criticals are recorded as a **migration blocker** for Public Production.

Proposed Boot 4 migration plan (separate phase): branch/worktree; bump Boot to the latest 4.0.x; migrate Spring Security configuration and custom filters; update Hibernate/JPA mappings; run Liquibase against a fresh database; run the full backend suite plus Playwright; only then remove the 6.2.x blocker.

---

## 7. SCA scan result

No CI pipeline existed in the repository (no `.github/`, no other CI config). A gate was added:

- `scripts/security/osv_scan.py` — queries OSV for the resolved runtime and test classpaths; production **CRITICAL/HIGH** findings fail the run; dev/test findings are reported separately and never block; HIGH suppressions require a written reason; **CRITICAL findings cannot be suppressed**.
- `scripts/security/osv-suppressions.txt` — empty, with the documented rules.
- `backend/build.gradle` tasks `runtimeDependencyCoordinates` and `testDependencyCoordinates`.
- `.github/workflows/backend-security.yml` — separate `tests` and `sca` jobs (the SCA job can block merge without preventing the tests from running).

Local SCA run after remediation:

```
=== PRODUCTION DEPENDENCIES ===
[BLOCK] CRITICAL GHSA-j9f9-w8pj-32f8 (CVE-2026-47890) :: org.springframework:spring-webmvc:6.2.19
[BLOCK] CRITICAL GHSA-pc63-qcmh-9cmg (CVE-2026-47884) :: org.springframework:spring-webmvc:6.2.19
[REPORT] MODERATE GHSA-549f-4rpc-3rw9 (CVE-2026-59281) :: org.springframework:spring-web:6.2.19
[REPORT] MODERATE GHSA-j288-q9x7-2f5v (CVE-2025-48924) :: org.apache.commons:commons-lang3:3.17.0
[REPORT] MODERATE GHSA-qv9r-c865-cp47 (CVE-2026-49844) :: org.apache.logging.log4j:log4j-api:2.24.3

=== DEVELOPMENT / TEST DEPENDENCIES (non-blocking) ===
[REPORT] CRITICAL GHSA-j9f9-w8pj-32f8 :: org.springframework:spring-webmvc:6.2.19
[REPORT] CRITICAL GHSA-pc63-qcmh-9cmg :: org.springframework:spring-webmvc:6.2.19
[REPORT] MODERATE GHSA-4265-ccf5-phj5 :: org.apache.commons:commons-compress:1.24.0
[REPORT] MODERATE GHSA-4g9r-vxhx-9pgx :: org.apache.commons:commons-compress:1.24.0
[REPORT] MODERATE GHSA-549f-4rpc-3rw9 :: org.springframework:spring-web:6.2.19
[REPORT] MODERATE GHSA-j288-q9x7-2f5v :: org.apache.commons:commons-lang3:3.17.0
[REPORT] MODERATE GHSA-qv9r-c865-cp47 :: org.apache.logging.log4j:log4j-api:2.24.3

SCA GATE FAILED: 2 blocking production advisories.
```

The gate is **expected to stay red** on exactly the two unfixable Spring 6.2.x criticals until the Boot 4 migration. This is intentional: the findings are real and must not be hidden.

---

## 8. Backend test result

Command: `./gradlew test --max-workers=1 --no-daemon`

```
BUILD SUCCESSFUL in 4m 13s
TOTAL tests=471 failures=0 errors=0 skipped=0
```

All 471 backend tests passed, including authentication, refresh-token rotation/reuse/concurrency, CSRF, rate limiting, Liquibase and Testcontainers-based integration tests. No assertion was removed, no test was skipped or deleted, and no production behaviour was changed for the build.

## 9. Architecture test result

`com.vetconnect.architecture.ModularArchitectureTest` (part of the same suite, no separate Gradle task exists):

```
tests=5 failures=0 errors=0 skipped=0
```

**PASS.**

---

## 10. Remaining dependency risks

1. **Spring WebMVC 6.2.19 (CRITICAL ×2):** CVE-2026-47890 (SSE fragment corruption) and CVE-2026-47884 (XsltView SSRF/RCE). OSV lists 6.2.19 as `last_affected`; the fix first appears in 7.0.9. C4 found no reachable code path in VetConnect (no SSE endpoint, no XsltView, `@RestController` only), but the advisories are not patched. **Blocker for Public Production; requires Boot 4.**
2. **Spring Web 6.2.19 (MODERATE):** `GHSA-549f-4rpc-3rw9`; same no-6.2.x-fix situation. The API returns JSON error envelopes only.
3. **commons-lang3 3.17.0 (MODERATE):** fixed at 3.18.0; only reached through Liquibase/opencsv internals. Not upgraded to keep the change set limited to Critical/High.
4. **log4j-api 2.24.3 (MODERATE):** fixed at 2.25.5; Logback is the actual logging backend. Not upgraded in this phase.
5. **Dev/test-only:** `commons-compress 1.24.0` (2 moderate) plus the Spring items above; not shipped in the runtime image and reported separately by the gate.

---

## 11. Changed files

Created by this phase:

- `backend/build.gradle` (modified: BOM security overrides + two coordinate-export tasks; the pre-existing `bootRun` block was preserved)
- `scripts/security/osv_scan.py`
- `scripts/security/osv-suppressions.txt`
- `.github/workflows/backend-security.yml`
- `docs/audit/PHASE_C5_1_DEPENDENCY_REMEDIATION_REPORT.md`

Not touched: all `frontend/**` changes, `docs/audit/PHASE_C3_AUTHENTICATION_E2E_REPORT.md`, `RateLimitRegistrationRefreshIntegrationTest.java`, `PHASE_C4_FINAL_RELEASE_AUDIT.md`, `.env`.

---

## 12. Final conclusion

**COMPLETE WITH LIMITATIONS.**

- Critical: **7 → 2** (5 resolved; 2 blocked on Spring Framework 7 / Boot 4).
- High: **7 → 0**.
- Moderate: **10 → 3**.
- Backend tests: **471 passed, 0 failed, 0 skipped**.
- Architecture tests: **5 passed**.
- SCA: gate added and executed; it reports exactly the two documented Spring criticals and fails by design until the Boot 4 migration.
- Remaining risk is confined to Spring Framework 6.2.x and is documented as a migration blocker. No compatibility regression was observed.
