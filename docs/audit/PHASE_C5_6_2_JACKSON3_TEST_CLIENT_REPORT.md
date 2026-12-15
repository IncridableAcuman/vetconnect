# VetConnect — Phase C5.6.2 Jackson 3 & Test Client Migration

- **Date:** 2026-12-15
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`, HEAD `b90bb2b` ("admin and phramacy refactored")
- **Scope:** C5.6.2 only (Jackson 3 migration, `TestRestTemplate` → `RestTestClient`, HTTP 422 constant cleanup, dependency cleanup, verification). No Spring Security 7 migration, Hibernate audit or Docker deployment work.
- **Verdict:** **COMPLETE** (§11), with the documented limitations in §10.

**Safety:** `.env` was not read or modified. Nothing was reset, checked out, stashed, cleaned, staged or committed. Pre-existing and parallel-agent work was preserved. Gradle runs were serialized against other agents' builds.

---

## 1. Initial repository state

`[VERIFIED-C5.6.2]` at phase start:

| Check | Result |
|---|---|
| Branch / HEAD | `main` / `b90bb2b` |
| `git diff --stat` | 48 modified files, 2 untracked files |
| Working tree | An in-progress C5.6.2 migration was already present (Jackson 3 `JsonMapper` injection, `spring-boot-jackson2` removal, `ApiTestClient`/`ApiTestClientConfig`, 422 constant updates) |
| Gradle | 9.3.0, Java 21 |
| Spring Boot | 4.2.0 (Spring Framework 7.1.0) |

The pre-existing changes were treated as another workstream's work: they were inspected, preserved and verified rather than reverted or rewritten. Other agents continued working in parallel during this phase (adding `CorsSecurityE2ETest`, `RbacAuthorizationMatrixE2ETest` and editing the C5.6.1 report); their work is intact and is not reverted.

`docs/audit/PHASE_C5_6_1_BOOT4_PLATFORM_MIGRATION_REPORT.md` was read before starting; it defined the three stop-gaps this phase closes (Jackson 2 compatibility, `TestRestTemplate`, deprecated 422 alias).

---

## 2. Jackson 3 migration (R-1)

### 2.1 Dependency

`spring-boot-jackson2` was removed from `backend/build.gradle`. Boot 4's own Jackson 3 stack is used: `spring-boot-starter-jackson` / `spring-boot-jackson` 4.2.0 with `tools.jackson.core:jackson-core` / `jackson-databind` **3.1.8**.

### 2.2 Production code

Five production classes changed from Jackson 2 `com.fasterxml.jackson.databind.ObjectMapper` to Jackson 3 `tools.jackson.databind.json.JsonMapper` (Boot 4 auto-configuration supplies the bean):

- `identity/infrastructure/security/JwtAuthenticationFilter`
- `identity/infrastructure/security/CookieAuthCsrfFilter`
- `shared/ratelimit/RateLimitFilter`
- `shared/security/RestAuthenticationEntryPoint`
- `shared/security/RestAccessDeniedHandler`

No `ObjectMapper` customizer, `JavaTimeModule`, `TypeReference`, `JsonNode` or custom serializer/deserializer existed in application code, so none had to be ported. Java Time handling, unknown-field behaviour, null handling, enum serialization and date formats are provided by Boot 4's Jackson 3 auto-configuration and are exercised by the API integration tests (all green).

### 2.3 Test code

`CookieAuthCsrfFilterTest` and `RateLimitFilterTest` now build `JsonMapper.builder().findAndAddModules().build()` instead of `new ObjectMapper().findAndRegisterModules()`.

### 2.4 Residual Jackson 2

Jackson 2 is **not** referenced by any source file (`grep -rn "com.fasterxml.jackson" backend/src --include=*.java` → no matches). It remains only on the runtime graph as a transitive dependency of `io.jsonwebtoken:jjwt-jackson:0.12.6`:

```
com.fasterxml.jackson.core:jackson-annotations:2.21
com.fasterxml.jackson.core:jackson-core:2.21.8
com.fasterxml.jackson.core:jackson-databind:2.21.8   (via jjwt-jackson)
```

`./gradlew dependencyInsight --dependency jackson-databind` confirms `io.jsonwebtoken:jjwt-jackson:0.12.6` is the only requesting consumer (2.12.7.1 → 2.21.8 by the Boot-managed Jackson 2 BOM). Removing it would mean replacing jjwt's JSON backend, which is a JWT-library decision outside C5.6.2. It is runtime-only and does not affect application JSON parsing.

---

## 3. TestRestTemplate → RestTestClient (R-2)

- Before: **35 test files** used `org.springframework.boot.resttestclient.TestRestTemplate` and `@AutoConfigureTestRestTemplate`.
- After: **0 files** reference `TestRestTemplate` or `@AutoConfigureTestRestTemplate`.

Design:

- `@AutoConfigureRestTestClient` replaces `@AutoConfigureTestRestTemplate` in `AbstractPostgresIntegrationTest` (base of 32 subclasses) and in `ProdProfileCookieSecurityE2ETest`.
- New `ApiTestClient` is a thin adapter over Spring Framework 7's `RestTestClient`. It preserves only the convenience surface the tests already used (`exchange`, `getForEntity`, `postForEntity`); URI templating, header handling, body conversion and status handling are delegated to `RestTestClient`.
- New `ApiTestClientConfig` (`@TestConfiguration`) exposes the adapter bean.
- Requests still go over real HTTP against `RANDOM_PORT`; tests were **not** converted to mocks or unit tests.

PostgreSQL Testcontainers, Spring Security filter chain, JWT authentication/authorization, CSRF, cookies/refresh tokens, rate limiting and Liquibase migration/rollback are all still covered by the same test classes.

---

## 4. HTTP 422 cleanup (R-3)

Production references to the deprecated `HttpStatus.UNPROCESSABLE_ENTITY` were replaced with the canonical `HttpStatus.UNPROCESSABLE_CONTENT`:

- `livestock/domain/LivestockErrors` (3)
- `pharmacy/domain/PharmacyErrors` (1)
- `veterinary/domain/VeterinaryErrors` (1)

The wire status stays **422** (asserted by the API and cross-module tests). Response bodies, error codes (`INVALID_STATE_TRANSITION`, `TOO_MANY_PHOTOS`, `INVALID_PHOTO`) and API contracts are unchanged.

The same canonical rename was applied to the 413 alias (`PAYLOAD_TOO_LARGE` → `CONTENT_TOO_LARGE`) in `LivestockErrors` and `GlobalExceptionHandler`; HTTP 413 and the `PAYLOAD_TOO_LARGE` error-code string are unchanged.

`grep` for `UNPROCESSABLE_ENTITY` in `backend/src` → no matches.

---

## 5. Dependency cleanup (R-4)

| Metric | C5.6.1 | C5.6.2 |
|---|---|---|
| Production runtime coordinates | 112 | **108** |
| Test runtime coordinates | 161 | **157** |

- `spring-boot-jackson2` removed (4 fewer artifacts: the compatibility module plus its Jackson 2 wiring).
- No duplicate or obsolete Boot-3-era modules remain on the graph.
- `spring-boot-resttestclient` + `spring-boot-restclient` are retained because `RestTestClient`/`@AutoConfigureRestTestClient` live there.
- `io.spring.dependency-management` 1.1.7 is retained (Boot 4 native dependency management could replace it later; out of scope).

---

## 6. Changed files

50 modified + 4 untracked files in the working tree (of which 1 modified file is the C5.6.1 report touched by a parallel workstream):

- **Build:** `backend/build.gradle`
- **Production (9):** `JwtAuthenticationFilter`, `CookieAuthCsrfFilter`, `RateLimitFilter`, `RestAuthenticationEntryPoint`, `RestAccessDeniedHandler`, `LivestockErrors`, `PharmacyErrors`, `VeterinaryErrors`, `GlobalExceptionHandler`
- **Tests (39 modified + 4 new):** the 35 former `TestRestTemplate` users plus filter unit tests; new `ApiTestClient`, `ApiTestClientConfig`; parallel workstream's `CorsSecurityE2ETest`, `RbacAuthorizationMatrixE2ETest`
- **Docs:** this report; the C5.6.1 report edit is a parallel workstream's

No frontend/M08 file was touched by C5.6.2.

---

## 7. Test results

Commands were run from `backend/` with `--no-daemon --max-workers=1`, after checking that no other Gradle build was running.

| Step | Result |
|---|---|
| `./gradlew compileJava --no-daemon` | **PASS** |
| `./gradlew compileTestJava --no-daemon` | **PASS** (no `[removal]` TestRestTemplate warnings) |
| Representative integration tests (`ApplicationContextIntegrationTest`, `IdentityAuthIntegrationTest`, `CsrfE2ETest`) | **PASS** (1 m 16 s) |
| Auth/refresh/logout/throttling/rate-limit/CSRF/unit + Liquibase migration/rollback + architecture (23 classes) | **PASS** (1 m 22 s) |
| Full suite (first run, before the parallel CORS/RBAC tests) | **PASS** — `classes=73 tests=506 failures=0 errors=0 skipped=0` (3 m 14 s) |
| Full suite (final tree, includes CORS/RBAC tests) | **PASS** — `classes=75 tests=520 failures=0 errors=0 skipped=0` |
| `./gradlew bootJar --no-daemon` | **PASS** |

No test was deleted, skipped or weakened; the suite grew from 506 to 520 tests.

**Concurrency note:** parallel agents ran Gradle simultaneously. One run was stopped by another agent's `gradlew --stop`, another hit a `NoSuchFileException` in `build/test-results` because a concurrent build deleted the binary result file. Both were infrastructure races, not product failures; the runs above were completed in quiet windows. One full run of the parallel workstream showed a single failure in `RateLimitRegistrationRefreshIntegrationTest` (`expected 429 but was 201`); the focused rerun passed and the final full run is green, so it is treated as timing flakiness in the shared auth rate-limit bucket, not a regression from this phase.

---

## 8. OSV scan results

Coordinates generated with `runtimeDependencyCoordinates` (108) and `testDependencyCoordinates` (157), then:

```
python3 scripts/security/osv_scan.py --production prod.txt --dev test.txt
```

```
=== PRODUCTION DEPENDENCIES ===
No known advisories.

=== DEVELOPMENT / TEST DEPENDENCIES (non-blocking) ===
No known advisories.

SCA GATE PASSED: no unsuppressed CRITICAL/HIGH production advisories.
```

Exit code **0**. Suppressions file is still empty of suppressions.

---

## 9. Remaining compatibility issues

- Jackson 2 remains transitively through `jjwt-jackson` (§2.4). It is isolated to JWT token (de)serialization.
- `ApiTestClient` intentionally keeps the old convenience method names so the migration stayed reviewable; it is an adapter, not a new abstraction layer.

---

## 10. Known limitations

1. **jjwt Jackson 2 runtime dependency** cannot be removed without changing the JWT JSON backend (e.g. `jjwt-gson`), which is outside C5.6.2.
2. **Docker image was not rebuilt** in this phase (out of C5.6.2 scope; `bootJar` succeeded).
3. **Parallel workstream activity:** other agents were editing tests and audit docs during this phase. Their work is preserved; final numbers reflect the tree at the final run. The working tree is inherently a moving target until those agents stop.
4. **Frontend/Playwright and deployment/TLS/DAST** verification are outside this backend phase.

---

## 11. Final verdict

**COMPLETE**

All C5.6.2 requirements are satisfied on the current tree: application code uses Jackson 3 (`tools.jackson`) and the `spring-boot-jackson2` compatibility module is gone; all 35 `TestRestTemplate` users now run through `RestTestClient`; production code no longer uses the deprecated 422 constant; the full backend suite (75 classes, 520 tests) passes against PostgreSQL Testcontainers; `bootJar` succeeds; and the OSV gate reports no production or test advisories. The only residual Jackson 2 is jjwt's documented runtime dependency, and the remaining limitations are outside this phase's scope.

---

## 12. Final repository checks

`git status --short` (summary): 50 modified, 4 untracked. No commit, no staging.

```
 M backend/build.gradle
 M backend/src/main/java/... (9 production files)
 M backend/src/test/java/... (39 test files)
 M docs/audit/PHASE_C5_6_1_BOOT4_PLATFORM_MIGRATION_REPORT.md   <- parallel workstream
?? backend/src/test/java/com/vetconnect/integration/ApiTestClient.java
?? backend/src/test/java/com/vetconnect/integration/ApiTestClientConfig.java
?? backend/src/test/java/com/vetconnect/integration/CorsSecurityE2ETest.java          <- parallel workstream
?? backend/src/test/java/com/vetconnect/integration/RbacAuthorizationMatrixE2ETest.java <- parallel workstream
```

All changes are left in the working tree as required.
