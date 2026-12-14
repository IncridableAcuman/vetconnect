# VetConnect — Phase C5.6.1 Spring Boot 4 Platform Migration Foundation

- **Date:** 2026-12-14
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`, HEAD `1b51269` ("admin dashboard refactored")
- **Scope:** First incremental Boot 4 checkpoint only. No business-logic refactor, no database migration change, no frontend change, no CI policy change, no advisory suppression.
- **Verdict:** **FOUNDATION COMPLETE WITH LIMITATIONS** (§10)

**Safety:** `.env` was not read or printed. Nothing was reset, checked out, stashed, cleaned, staged or committed. All pre-existing and parallel-agent work was preserved.

---

## 1. Initial Git state

At phase start `[VERIFIED-C5.6.1]`:

| Check | Result |
|---|---|
| Branch / HEAD | `main` / `1b51269` |
| `git status --short` | only untracked: `docs/audit/PHASE_C5_4_1_FRONTEND_E2E_RELEASE_REPORT.md`, `docs/audit/PHASE_C5_5_SPRING_BOOT_4_MIGRATION_ASSESSMENT.md`, `frontend/e2e/admin-control-center.spec.ts`, `image.png` |
| `git diff --stat` | empty |
| `git diff --check` | exit 0 |
| Java | 21.0.13 (toolchain Java 21) |
| Gradle wrapper | 8.10.2 |
| Spring Boot | 3.5.16 |

The four untracked files were preserved untouched.

**Parallel work observed during the phase:** a separate M08 veterinarian-directory workstream modified `frontend/src/pages/veterinarians/VeterinariansPage.tsx`, `VeterinariansPage.test.tsx`, `frontend/src/widgets/veterinarian-card/VeterinarianCard.tsx`, `frontend/tsconfig.app.tsbuildinfo`, and created `docs/audit/M08_VETERINARIAN_DIRECTORY_REDESIGN_REPORT.md`. None of it was authored, reverted or overwritten by C5.6.1.

---

## 2. Selected exact versions

Verified against Maven Central metadata and the official Spring Boot 4.2.0 documentation before changing anything:

| Component | Selected | Evidence |
|---|---|---|
| Spring Boot | **4.2.0** | `spring-boot-dependencies` / `spring-boot-gradle-plugin` metadata: `<release>4.2.0` |
| Gradle | **9.3.0** | Official requirement: Gradle 8.x **8.14+** or 9.x; 9.3.0 is the complete cached 9.x distribution in this environment |
| Java | **21** | Official: Boot 4.2 supports Java 17–27 |
| Spring Framework | **7.1.0** | Managed by the Boot 4.2.0 BOM (official minimum 7.1.0) |
| Spring Security | **7.2.0** | Managed by the Boot 4.2.0 BOM |
| Hibernate ORM | **7.4.15.Final** | Managed by the Boot 4.2.0 BOM |
| Liquibase | **5.0.4** | Managed by the Boot 4.2.0 BOM |
| Tomcat Embed | **11.0.27** | Managed by the Boot 4.2.0 BOM (Servlet 6.1) |
| Jackson (primary) | **3.1.8** | `jackson-bom.version` in the Boot 4.2.0 BOM |
| Jackson 2 (compatibility) | **2.21.8** | `jackson-2-bom.version`; required by jjwt-jackson and the existing `ObjectMapper` injections |
| PostgreSQL JDBC | **42.7.14** | Managed by the Boot 4.2.0 BOM |
| JUnit Jupiter | **6.1.3** | Managed by the Boot 4.2.0 BOM |
| Testcontainers | **2.0.5** | Managed by the Boot 4.2.0 BOM |

No Spring Framework, Spring Security or Hibernate version was forced independently; all come from the Boot 4.2.0 BOM.

---

## 3. Dependency and build changes

`backend/build.gradle`:

| Change | Before | After |
|---|---|---|
| Boot plugin | `3.5.16` | **`4.2.0`** |
| Web starter | `spring-boot-starter-web` | **`spring-boot-starter-webmvc`** |
| Liquibase | `org.liquibase:liquibase-core` | **`spring-boot-starter-liquibase`** |
| Jackson | Boot 3 default (Jackson 2) | **`spring-boot-jackson2`** compatibility module alongside Boot 4's Jackson 3 default |
| Test HTTP | `TestRestTemplate` from Boot's core test starter | **`spring-boot-resttestclient` + `spring-boot-restclient`** |
| Testcontainers modules | `org.testcontainers:junit-jupiter`, `org.testcontainers:postgresql` | **`org.testcontainers:testcontainers-junit-jupiter`, `org.testcontainers:testcontainers-postgresql`** (2.0 module rename) |

Unchanged deliberately: jjwt 0.12.6, ArchUnit 1.3.0, `io.spring.dependency-management` 1.1.7, the two coordinate-export tasks, the `bootRun` local-profile task, Java toolchain, repositories and all existing test settings.

### 3.1 Removed obsolete overrides

All three C5.1 overrides were removed after checking the Boot 4.2 BOM:

```groovy
ext['tomcat.version']      = '10.1.63'  // REMOVED
ext['jackson-bom.version'] = '2.21.10'  // REMOVED
ext['postgresql.version']  = '42.7.15'  // REMOVED
```

Justification:

- **Tomcat:** Boot 4 requires Tomcat 11 / Servlet 6.1. The Boot 4.2 BOM resolves **11.0.27**; retaining a 10.1 pin would have been an unsupported downgrade.
- **Jackson:** in Boot 4.2 `jackson-bom.version` is the **Jackson 3** BOM (3.1.8); the Jackson 2 BOM is a different property (2.21.8). The old override would have forced Jackson 3 to a Jackson 2 version.
- **PostgreSQL JDBC:** the BOM resolves **42.7.14**, already above the advisory's fixed version 42.7.12; the extra 42.7.15 pin is no longer needed.

No override was replaced with another hard pin.

---

## 4. Gradle changes

`backend/gradle/wrapper/gradle-wrapper.properties`:

```diff
-distributionUrl=https\://services.gradle.org/distributions/gradle-8.10.2-bin.zip
+distributionUrl=https\://services.gradle.org/distributions/gradle-9.3.0-bin.zip
```

- Chosen because Boot 4.2 explicitly supports Gradle 9.x, and 9.3.0 is a complete locally cached distribution (the 9.0.0 cache was incomplete; no network dependency on services.gradle.org was needed).
- `validateDistributionUrl=true` is retained; the cached distribution carries Gradle's `.ok` integrity marker, and `./gradlew --version` reports Gradle **9.3.0** with JVM 21.0.13.
- `gradle.properties` was not changed.
- The Gradle wrapper jar/scripts were not regenerated; the existing wrapper successfully bootstrapped 9.3.0.

Gradle configuration: `./gradlew help` → **BUILD SUCCESSFUL** (exit 0).
Dependency resolution: `runtimeDependencyCoordinates` → **112 artifacts**, `testDependencyCoordinates` → **161 artifacts** (up from 88/135 due to Boot 4's modular starters).

---

## 5. Compatibility changes

### 5.1 Production code

**No production Java source was changed.** `compileJava` succeeded unchanged against Spring Framework 7.1 / Security 7.2 / Hibernate 7.4 / Jakarta EE 11.

The Jackson 2 `ObjectMapper` injections in five production classes (`JwtAuthenticationFilter`, `CookieAuthCsrfFilter`, `RateLimitFilter`, `RestAuthenticationEntryPoint`, `RestAccessDeniedHandler`) keep working through the `spring-boot-jackson2` compatibility module. This is an explicit stop-gap, not the final Jackson 3 design.

### 5.2 Test code

- **35 test files:** `TestRestTemplate` import moved to `org.springframework.boot.resttestclient.TestRestTemplate`.
- **`AbstractPostgresIntegrationTest`:** added `@AutoConfigureTestRestTemplate` (covers the 32 subclasses).
- **`ProdProfileCookieSecurityE2ETest`:** added `@AutoConfigureTestRestTemplate` (it declares `@SpringBootTest` directly).
- **5 test files:** `HttpStatus.UNPROCESSABLE_ENTITY` → `HttpStatus.UNPROCESSABLE_CONTENT` for the same HTTP 422 assertion. Spring Framework 7 renamed the canonical constant; the client maps code 422 to `UNPROCESSABLE_CONTENT`. This changed no status code and removed no assertion.
- `IdentityApiTestSupport` (utility, not a test context) only received the import change.

Deprecation warnings remain by design: Boot 4 marks `TestRestTemplate` and `@AutoConfigureTestRestTemplate` for removal in favour of `RestTestClient`.

---

## 6. Compilation results

| Task | Result |
|---|---|
| `compileJava` | **PASS** (exit 0; deprecation notes only) |
| `compileTestJava` | **PASS** (exit 0; `[removal]` warnings for `TestRestTemplate` / `@AutoConfigureTestRestTemplate`) |
| `bootJar` | **PASS** (exit 0) |

---

## 7. Test results

### 7.1 Focused tests

Command: `./gradlew test` with `--tests` for:
`ApplicationContextIntegrationTest`, `IdentityAuthIntegrationTest`, `RefreshTokenConcurrencyIntegrationTest`, `C53LogoutFamilyRevocationIntegrationTest`, `C53AccountLoginThrottlingIntegrationTest`, `CsrfE2ETest`, `RateLimitIntegrationTest`, `ModerationMigrationRollbackTest`, `AdminDashboardIntegrationTest`.

- Application context first: **PASS** (36 s) — Boot 4.2 + Hibernate 7 + Liquibase 5 starts against real PostgreSQL.
- Focused set: **PASS**, exit 0 (1 m 11 s).
- Architecture: `ModularArchitectureTest` **5/5 PASS**, exit 0.

### 7.2 Full backend suite

First full run: **506 tests completed, 8 failed, exit 1**. Every failure had the same single cause:

```
expected: 422 UNPROCESSABLE_ENTITY
 but was: 422 UNPROCESSABLE_CONTENT
```

Affected classes: `CrossModuleModerationAuditE2ETest` (3), `LivestockApiIntegrationTest` (2), `PharmacyApiIntegrationTest` (1), `PhotoStorageSecurityE2ETest` (1), `VeterinaryApiIntegrationTest` (1). Classification: **Spring Framework 7 API rename**, not a business-logic or security regression (the server still returns HTTP 422).

After updating the canonical constant (§5.2), the five affected classes were re-run: **PASS**, exit 0 (1 m 29 s).

Final full run:

```
classes=73  tests=506  failures=0  errors=0  skipped=0
BUILD SUCCESSFUL in 3m 59s   (exit 0)
```

The suite includes authentication, refresh rotation/reuse/concurrency, logout family revocation, account throttling, CSRF, rate limiting, Liquibase rollback, moderation audit, analytics and file-upload security tests against real PostgreSQL 16 via Testcontainers 2.

---

## 8. Dependency security result

The repository's own OSV gate was re-run on the Boot 4.2 classpaths (112 production / 161 test artifacts):

```
=== PRODUCTION DEPENDENCIES ===
No known advisories.

=== DEVELOPMENT / TEST DEPENDENCIES (non-blocking) ===
No known advisories.

SCA GATE PASSED: no unsuppressed CRITICAL/HIGH production advisories.
```

Exit code **0**. This supersedes the C5.1/C5.5 register: the two Spring WebMVC CRITICALs, the Spring Web MODERATE, commons-lang3, log4j-api and the test-only commons-compress findings no longer resolve. No advisory was suppressed; the suppressions file is still empty.

---

## 9. Remaining migration blockers / limitations

1. **TestRestTemplate is deprecated for removal** in Boot 4; 35 test files still use it. Next checkpoint should migrate to `RestTestClient`.
2. **Jackson 2 compatibility module is a stop-gap.** Five production classes still inject Jackson 2 `ObjectMapper`; jjwt-jackson also needs Jackson 2. Migrating the application writers to Jackson 3 (`JsonMapper`) and isolating Jackson 2 to jjwt remains.
3. **Production code still uses deprecated `HttpStatus.UNPROCESSABLE_ENTITY`** (5 references); tests now assert the canonical `UNPROCESSABLE_CONTENT`. Same 422 semantics; cleanup pending.
4. **Docker image was not rebuilt.** `bootJar` succeeded and Dockerfiles/Compose were unchanged, but the container build/health-check path was not exercised in this environment.
5. **Frontend was not re-verified in this phase** (no frontend change by C5.6.1; parallel M08 work is outside this verification).
6. **No production deployment, TLS, load or DAST evidence**; Testcontainers-scale verification only.
7. **`io.spring.dependency-management` 1.1.7 retained**; Boot 4's native dependency management may allow removing it later.
8. **Gradle 9.3.0** was chosen from the available complete 9.x distributions; any 9.x within Boot's supported range is acceptable.

---

## 10. Security implications

- No security filter was disabled, reordered or bypassed.
- Authentication semantics are unchanged: JWT validation, refresh rotation, logout family revocation, account throttling, CSRF, CORS and rate limiting are all exercised by the final 506-test suite.
- Role authorization and PostgreSQL advisory-lock concurrency tests pass under Hibernate 7.
- The two CRITICAL advisories are now absent from the resolved graph (SCA exit 0) rather than suppressed.
- Using the Jackson 2 compatibility module does not weaken JSON parsing defaults; it preserves the existing configured mapper behaviour until the Jackson 3 checkpoint.
- No database migration file was modified.

---

## 11. Recommended next checkpoint

**C5.6.2 — Jackson 3 and test-client modernization:**

1. Migrate the five production `ObjectMapper` writers to Jackson 3 `JsonMapper` while keeping Jackson 2 only for jjwt.
2. Migrate `TestRestTemplate` → `RestTestClient` across the 35 test files and remove the deprecated `@AutoConfigureTestRestTemplate`.
3. Replace deprecated `HttpStatus.UNPROCESSABLE_ENTITY` in production code.
4. Re-run the full backend suite + SCA gate, then rebuild the Docker image and verify `/actuator/health`.
5. Re-run the frontend and Playwright suites before the release checkpoint.

---

## 12. Final verdict

**FOUNDATION COMPLETE WITH LIMITATIONS**

The platform foundation is proven: Spring Boot 4.2.0 with Spring Framework 7.1.0, Security 7.2.0, Hibernate 7.4.15, Liquibase 5.0.4 and Tomcat 11 compiles, packages and passes the complete 506-test backend suite against PostgreSQL, and the OSV gate reports no production or test advisories. The limitations are explicit stop-gaps (Jackson 2 compatibility, deprecated TestRestTemplate/422 aliases) and the un-exercised Docker image path, all scheduled for later checkpoints.

---

## 13. Final repository checks

`git status --short`:

```
 M backend/build.gradle
 M backend/gradle/wrapper/gradle-wrapper.properties
 M backend/src/test/java/com/vetconnect/integration/AbstractPostgresIntegrationTest.java
 ... (35 test files: TestRestTemplate import; 5 of them also the 422 constant)
 M frontend/src/pages/veterinarians/VeterinariansPage.test.tsx      <- parallel M08, not C5.6.1
 M frontend/src/pages/veterinarians/VeterinariansPage.tsx           <- parallel M08, not C5.6.1
 M frontend/src/widgets/veterinarian-card/VeterinarianCard.tsx      <- parallel M08, not C5.6.1
 M frontend/tsconfig.app.tsbuildinfo                                <- parallel M08, not C5.6.1
?? docs/audit/M08_VETERINARIAN_DIRECTORY_REDESIGN_REPORT.md         <- parallel M08, not C5.6.1
?? docs/audit/PHASE_C5_4_1_FRONTEND_E2E_RELEASE_REPORT.md
?? docs/audit/PHASE_C5_5_SPRING_BOOT_4_MIGRATION_ASSESSMENT.md
?? docs/audit/PHASE_C5_6_1_BOOT4_PLATFORM_MIGRATION_REPORT.md
?? frontend/e2e/admin-control-center.spec.ts
?? image.png
```

`git diff --check`:

```
(no output, exit 0)
```

C5.6.1 changed **38 backend files** (`build.gradle`, the wrapper properties and 36 test files). It did not touch frontend files; the frontend changes above are a parallel workstream and were preserved. Nothing was staged or committed.
