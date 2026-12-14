# VetConnect — Phase C5.5 Spring Boot 4 Migration Feasibility & Security Assessment

- **Date:** 2026-12-14
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`, HEAD `1b51269` ("admin dashboard refactored")
- **Mode:** **AUDIT ONLY.** No dependency was upgraded, no `build.gradle`, production code, migration, CI policy or authentication behaviour was changed, and no advisory was suppressed. The only file created by this phase is this report.
- **Safety:** `.env` was not read or printed. Nothing was reset, checked out, stashed, cleaned, staged or committed.

**Evidence tags:** `[VERIFIED-C5.5]` executed/observed in this phase · `[OFFICIAL]` official upstream documentation · `[ARTIFACT]` resolved dependency metadata · `[SOURCE]` read directly in the VetConnect codebase · `[NOT VERIFIED]` no execution evidence yet.

---

## 1. Initial repository state

| Check | Result |
|---|---|
| Branch / HEAD | `main` / `1b51269 admin dashboard refactored` |
| `git status --short` | `?? docs/audit/PHASE_C5_4_1_FRONTEND_E2E_RELEASE_REPORT.md`, `?? frontend/e2e/admin-control-center.spec.ts` (preserved) |
| `git diff --stat` | empty (no tracked modifications) |
| `git diff --check` | exit 0 |
| Backend sources | 217 main Java files, 76 test Java files |
| Gradle wrapper | **8.10.2** (`backend/gradle/wrapper/gradle-wrapper.properties`) |
| JDK | 21.0.13 (project toolchain: Java 21) |

The two untracked files from C5.4.1 were left untouched.

---

## 2. Current dependency security baseline (independently reproduced)

**Method `[VERIFIED-C5.5]`:** resolved the current runtime and test classpaths with the repository's own tasks (`./gradlew -q runtimeDependencyCoordinates` → **88** artifacts; `testDependencyCoordinates` → **135** artifacts), then ran the repository's OSV gate (`python3 scripts/security/osv_scan.py --production … --dev …`). The suppressions file is empty. Exit code: **1** (the gate fails by design while CRITICAL production advisories remain).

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
[REPORT] MODERATE GHSA-4265-ccf5-phj5 (CVE-2024-26308) :: org.apache.commons:commons-compress:1.24.0
[REPORT] MODERATE GHSA-4g9r-vxhx-9pgx (CVE-2024-25710) :: org.apache.commons:commons-compress:1.24.0
[REPORT] MODERATE GHSA-549f-4rpc-3rw9 (CVE-2026-59281) :: org.springframework:spring-web:6.2.19
[REPORT] MODERATE GHSA-j288-q9x7-2f5v (CVE-2025-48924) :: org.apache.commons:commons-lang3:3.17.0
[REPORT] MODERATE GHSA-qv9r-c865-cp47 (CVE-2026-49844) :: org.apache.logging.log4j:log4j-api:2.24.3

SCA GATE FAILED: 2 blocking production advisories.
```

This reproduces the C5.1 register exactly: **production 2 CRITICAL / 0 HIGH / 3 MODERATE** (5 unique), and test-only adds 2 MODERATE commons-compress findings. Nothing was suppressed.

### 2.1 Production advisory register

| ID | CVE | Artifact (resolved) | Scope | OSV affected range | First fixed version | Severity |
|---|---|---|---|---|---|---|
| GHSA-j9f9-w8pj-32f8 | CVE-2026-47890 | `org.springframework:spring-webmvc:6.2.19` | production + test | 6.2.0 → 6.2.19 (`last_affected`); 7.0.0 → 7.0.9 | **7.0.9** | CRITICAL |
| GHSA-pc63-qcmh-9cmg | CVE-2026-47884 | `org.springframework:spring-webmvc:6.2.19` | production + test | 6.2.0 → 6.2.19; 7.0.0 → 7.0.9 (older 5.x/6.0/6.1 lines also affected) | **7.0.9** | CRITICAL |
| GHSA-549f-4rpc-3rw9 | CVE-2026-59281 | `org.springframework:spring-web:6.2.19` | production + test | 6.2.0 → 6.2.19; 7.0.0-M1 → 7.0.9 | **7.0.9** | MODERATE |
| GHSA-j288-q9x7-2f5v | CVE-2025-48924 | `org.apache.commons:commons-lang3:3.17.0` | production + test | 3.0 → <3.18.0 | **3.18.0** | MODERATE |
| GHSA-qv9r-c865-cp47 | CVE-2026-49844 | `org.apache.logging.log4j:log4j-api:2.24.3` | production + test | 2.13.1 → <2.25.5 | **2.25.5** | MODERATE |

Test-only: `commons-compress:1.24.0` (GHSA-4265-ccf5-phj5 / CVE-2024-26308 and GHSA-4g9r-vxhx-9pgx / CVE-2024-25710), both fixed at **1.26.0**; not shipped in the runtime image.

**Current production Spring stack `[VERIFIED-C5.5]`:** Spring Framework **6.2.19**, Spring Security **6.5.11**, Hibernate ORM **6.6.53.Final**, Liquibase **4.31.1**, Tomcat **10.1.63** (override), Jackson **2.21.10** (override), PostgreSQL JDBC **42.7.15** (override), Spring Boot **3.5.16**.

### 2.2 Build constraints and overrides (relevant to migration)

`backend/build.gradle` currently pins three Boot BOM properties:

```groovy
ext['tomcat.version']      = '10.1.63'
ext['jackson-bom.version'] = '2.21.10'
ext['postgresql.version']  = '42.7.15'
```

**These overrides are Boot-3-specific and must not survive into Boot 4 unchanged:**

- `tomcat.version=10.1.63` would force Tomcat **10.1** onto a Boot 4 stack that requires **Tomcat 11 / Servlet 6.1**.
- In Boot 4.2.0, `jackson-bom.version` is the **Jackson 3** BOM (3.1.8); the Jackson 2 BOM is a different property (`jackson-2-bom.version`, 2.21.8). Keeping the current override would force the Jackson 3 BOM to a Jackson 2 version.
- `postgresql.version=42.7.15` is only one patch above Boot 4.2's managed 42.7.14; it can be dropped or retained deliberately.

The Gradle wrapper is also **8.10.2**, below Boot 4's minimum (see §3).

---

## 3. Official compatibility evidence

All from the official Spring Boot documentation `[OFFICIAL]` (Boot 4.2.0 docs / 4.0 migration guide, fetched 2026-12-14):

| Requirement | Official statement | VetConnect today | Verdict |
|---|---|---|---|
| Java | Boot 4.2 requires Java 17+, compatible through Java 27 | Java 21 toolchain | **Compatible** |
| Gradle | Gradle 8.x (**8.14 or later**) and 9.x | **8.10.2** | **BLOCKER until wrapper upgrade** |
| Spring Framework | Boot 4.2 requires Spring Framework **7.1.0+** | 6.2.19 | Migration brings 7.1.0 |
| Servlet container | Tomcat 11.0.x / Jetty 12.1.x, **Servlet 6.1** | Tomcat 10.1.63, Servlet 6.0 | Migration brings Tomcat 11.0.27 |
| Jakarta EE | Boot 4 is based on **Jakarta EE 11**; Servlet 6.1 baseline | Jakarta EE 10-era APIs | Package names (`jakarta.*`) are stable; APIs must be tested |
| Starters | `spring-boot-starter-web` is deprecated in favour of `spring-boot-starter-webmvc`; Liquibase now needs `spring-boot-starter-liquibase` | Uses `starter-web` + bare `liquibase-core` | **Build change required** |
| JSON | **Jackson 3 is preferred** (`tools.jackson`); Jackson 2 remains managed via `spring-boot-jackson2` compatibility module | Jackson 2 `ObjectMapper` | **Code change required** (§5) |
| Testing | `@SpringBootTest` no longer provides `TestRestTemplate`/`WebClient`/MockMvc; `TestRestTemplate` moved to `org.springframework.boot.resttestclient.TestRestTemplate` and requires `spring-boot-resttestclient` + `@AutoConfigureTestRestTemplate` | **35 test files** inject `TestRestTemplate` | **Largest source-level change** |
| MockMvc | Requires `@AutoConfigureMockMvc` | Not used (0 files) | No impact |
| Spring Security | Spring Security 7 (Jackson 3 migration; Access API moved to `spring-security-access`) | Uses `@PreAuthorize`, `authorizeHttpRequests`, custom filters; no Access API | Low–medium |
| Test stack | Boot 4.2.0 BOM: JUnit Jupiter **6.1.3**, Testcontainers **2.0.5** | JUnit 5.12.2, Testcontainers 1.21.4 | **Major-version test risk** |

### 3.1 Boot 3.5.16 → Boot 4.2.0 managed version deltas `[ARTIFACT]`

From the resolved current classpaths and `spring-boot-dependencies-4.2.0.pom`:

| Artefact | Now | Boot 4.2.0 manages | Change |
|---|---|---|---|
| Spring Framework (`spring-webmvc`/`spring-web`) | 6.2.19 | **7.1.0** | major |
| Spring Security | 6.5.11 | **7.2.0** | major |
| Hibernate ORM | 6.6.53.Final | **7.4.15.Final** | major |
| Liquibase | 4.31.1 | **5.0.4** | major |
| Tomcat Embed | 10.1.63 (override) | **11.0.27** | major |
| Jackson (primary BOM) | 2.21.10 (override) | **3.1.8** (Jackson 2 BOM: 2.21.8) | major + compat module |
| Jakarta Persistence API | 3.1.0 | **3.2.0** | minor |
| Jakarta Validation API | 3.0.2 | **3.1.1** | minor |
| Servlet API | 6.0 (Tomcat 10.1) | **6.1.0** | minor |
| Hibernate Validator | (current) | **9.1.6.Final** | major-ish |
| JUnit Jupiter | 5.12.2 | **6.1.3** | major |
| Testcontainers | 1.21.4 | **2.0.5** | major |
| Micrometer | 1.15.12 | **1.18.0** | minor |
| Logback / SLF4J | 1.5.34 / 2.0.18 | **1.6.6 / 2.0.20** | minor |
| PostgreSQL JDBC | 42.7.15 (override) | **42.7.14** | keep override or accept BOM |

Spring Boot 4.x is now at the **4.2.0** release line on Maven Central (`<release>4.2.0`), and Spring Framework is at 7.1.0. Boot 4.1/4.0 lines also exist; the target should be the latest 4.x maintenance release.

---

## 4. Critical advisory analysis (the two Spring WebMVC findings)

Both are in `spring-webmvc`, fixed only in Spring Framework **7.0.9+**; there is no 6.2.x fix (`last_affected = 6.2.19`). They therefore cannot be resolved while staying on Boot 3.5.x.

| Advisory | Nature | Affected feature | VetConnect reachability `[SOURCE]` |
|---|---|---|---|
| CVE-2026-47890 (GHSA-j9f9-w8pj-32f8) | SSE stream corruption while rendering fragments | Server-Sent Events / streaming response rendering | **No SSE or streaming MVC endpoints.** Grep for `SseEmitter`, `ServerSentEvent`, `text/event-stream`, `ResponseBodyEmitter`, `StreamingResponseBody` → none. All 20 controllers are `@RestController` (0 `@Controller`). |
| CVE-2026-47884 (GHSA-pc63-qcmh-9cmg) | Improper path limitation in `XsltView` | XSLT view rendering | **No XSLT/View usage.** Grep for `XsltView`, `XSLT`, `TransformerFactory`, `ModelAndView`, `ViewResolver`, `AbstractView`, `.xsl` → none; no XML/XSL resources exist. JSON-only REST API. |

**Assessment:** reachability is currently absent by source inspection, so the practical exploit risk at the current HEAD is low. That is a *mitigation*, not a fix: the vulnerable artifact remains on the production classpath, the SCA gate stays red, and any future SSE/XSLT endpoint (or a library that registers such a view) would reopen exposure. The advisories remain a **Public Production blocker** until the Spring Framework 7 migration is done. The related MODERATE CVE-2026-59281 (`spring-web`, `EscapedErrors` XSS) is likewise fixed at 7.0.9; VetConnect returns JSON error envelopes from `@RestControllerAdvice` and does not use `EscapedErrors` or HTML rendering of binding errors.

---

## 5. Source-level compatibility findings

### 5.1 High-impact items (confirmed)

1. **`TestRestTemplate` in 35 test files** `[SOURCE]`+`[OFFICIAL]`
   - Files include `IdentityApiTestSupport` and most `integration/*IntegrationTest` classes.
   - Boot 4: the class moves to `org.springframework.boot.resttestclient.TestRestTemplate`; `@SpringBootTest` no longer provides the bean; tests need `@AutoConfigureTestRestTemplate` and `spring-boot-resttestclient` (+ `spring-boot-restclient`).
   - This is mechanical but touches the majority of backend test classes.

2. **Jackson 2 `ObjectMapper` injected in 5 production classes** `[SOURCE]`+`[OFFICIAL]`
   - `JwtAuthenticationFilter`, `CookieAuthCsrfFilter`, `RateLimitFilter`, `RestAuthenticationEntryPoint`, `RestAccessDeniedHandler`; two tests construct `new ObjectMapper()`.
   - Boot 4 auto-configures a Jackson 3 `JsonMapper`; a Jackson 2 `ObjectMapper` bean is not the default. Either migrate these writers to Jackson 3 (`tools.jackson.databind.json.JsonMapper` / `ObjectMapper`) or add `spring-boot-jackson2` and an explicit Jackson 2 bean.
   - `jjwt-jackson:0.12.6` still requires Jackson 2, so Jackson 2 will remain on the classpath regardless.

3. **Boot-specific test imports** `[SOURCE]`
   - `TestRestTemplate` (35 files), `org.springframework.boot.test.web.server.LocalServerPort` (1 file, `CsrfE2ETest`) — verified unchanged in the Boot 4.2.0 jar, and `@ServiceConnection` (1 file, `AbstractPostgresIntegrationTest`) — verified unchanged in the Boot 4.2.0 `spring-boot-testcontainers` jar.

4. **Toolchain and overrides** (§2.2, §3): Gradle wrapper 8.10.2 must become ≥8.14 (or 9.x), and the Tomcat/Jackson BOM overrides must be removed/reworked before resolving Boot 4.

### 5.2 Medium-impact items (verified source facts, behaviour needs testing)

- **Spring Security** `[SOURCE]`: one `SecurityConfig` using `authorizeHttpRequests`, `requestMatchers`, `csrf(AbstractHttpConfigurer::disable)`, stateless sessions, custom entry point/denied handler, `@EnableMethodSecurity`, `BCryptPasswordEncoder(12)`, and a `SecurityFilterContributor` extension point. No `AccessDecisionManager`, no `@WithMockUser`/`spring-security-test` usage, no form/basic login. The official Security 7 migration focuses on Jackson 3 and the legacy Access API (not used), so the expected code impact is small; filter-chain ordering and CORS/CSRF behaviour must still be regression-tested.
- **Hibernate 7** `[SOURCE]`: only three Hibernate-specific imports in one entity (`@Immutable`, `@JdbcTypeCode`, `SqlTypes.JSON`); all three classes exist in Hibernate 7.4.18 `[ARTIFACT]`. The risk is behavioural, not import-level: JSONB mapping, enum handling, `@Lock(PESSIMISTIC_WRITE)`, `@Modifying` bulk updates, native `Object[]` projections and `ddl-auto: validate` against existing schemas.
- **Liquibase 4.31.1 → 5.0.4** `[ARTIFACT]`: a major jump over 9 YAML change sets (001–009) including raw SQL, JSONB, explicit rollback, and a Java-API rollback test (`liquibase.rollback(2, null)`, `JdbcConnection`, `ClassLoaderResourceAccessor`). Must be validated on a fresh database and on an already-migrated database.
- **Testcontainers 1.21.4 → 2.0.5 / JUnit 5 → 6** `[ARTIFACT]`: `PostgreSQLContainer`, `@Testcontainers`, `@Container`, `@ServiceConnection` and ArchUnit 1.3.0 must be verified against the new majors.
- **Spring Framework 7 / Servlet 6.1** `[SOURCE]`: custom filters extend `OncePerRequestFilter` and use `jakarta.servlet.*`; `UrlPathHelper` is still present in `spring-web-7.1.0` `[ARTIFACT]`. The CSRF filter relies on normalized paths and the rate limiter on the same helper, so path-matching behaviour must be tested explicitly.
- **Actuator/observability** `[SOURCE]`: only `/actuator/health` is exposed; probes are already configured. Boot 4 enables probes by default (harmless). Structured logging (`logging.structured.format.console: logstash`) may be renamed; run the properties migrator.
- **Docker health checks** `[SOURCE]`: `backend/Dockerfile` and both Compose files call `http://127.0.0.1:8080/actuator/health` and grep `"status":"UP"`. The endpoint contract is unchanged in Boot 4, but the image must be rebuilt and smoke-tested.
- **Validation** `[SOURCE]`: uses Jakarta Validation annotations and `@RestControllerAdvice` handling of `MethodArgumentNotValidException`/`ConstraintViolationException`; Jakarta Validation 3.1 / Hibernate Validator 9 must preserve message and field-error contracts.

### 5.3 Low-impact items

- `javax.*` imports are only `javax.crypto.SecretKey` (2) and `javax.imageio.ImageIO` (1) — JDK APIs, unaffected by Jakarta EE.
- No `@MockBean`/`@SpyBean` (4 `@MockitoBean` already), no MockMvc, no `org.springframework.lang.Nullable` usage, no Spring Retry, no Undertow, no JSP/Jersey.
- `@ConfigurationProperties` records (`AppProperties`, `RateLimitProperties`, `RefreshTokenCleanupProperties`) are standard constructor binding; the Boot 4 property-mapper changes are not expected to break them, but binding tests must run.

---

## 6. Security regression risks

| Area | Where | Migration risk | Why / required check |
|---|---|---|---|
| JWT authentication | `JwtService`, `JwtAuthenticationFilter` (jjwt 0.12.6) | **Medium** | jjwt uses Jackson 2; a Jackson 3 switch must not remove Jackson 2 from the runtime classpath. Verify claims, expiry, signature and 401/403 envelopes. |
| Refresh-token rotation | `AuthService.refresh`, `SpringDataRefreshTokenRepository` (`FOR UPDATE`, advisory lock) | **High** | Hibernate 7 changes entity lifecycle/flush behaviour; the stale-entity race was fixed once already. Re-run concurrency tests. |
| Logout family revocation | `AuthService.logout`, bulk `revokeFamily`, per-user advisory lock | **High** | Native `pg_advisory_xact_lock(hashtextextended(...))` and bulk JPQL update must behave identically; re-run the 5-way burst tests. |
| Account-level throttling | `LoginThrottlingService`, native `INSERT … ON CONFLICT`, `PESSIMISTIC_WRITE` | **High** | Native upsert + row lock semantics under Hibernate 7; verify atomic-count test and no permanent lockout. |
| CSRF protection | `CookieAuthCsrfFilter` (custom, path-normalized) | **High** | Depends on `UrlPathHelper` normalization; any change in path matching is security-relevant. All bypass variants (`;x=1`, `%72efresh`, trailing slash, context path) must stay rejected. |
| CORS | `SecurityConfig.corsConfigurationSource`, `RateLimitFilter.applyCorsHeaders`, `CookieAuthCsrfFilter.resolveOrigin` | **Medium** | Spring Security 7 CORS integration must keep exact-origin allowlisting and credentials; verify a foreign Origin is rejected. |
| Rate limiting | `RateLimitFilter`, `InMemoryRateLimiter`, per-IP fixed window | **Medium** | Filter runs before Security; verify ordering, trusted-proxy behaviour, `429` + `Retry-After`, and CORS headers on rejection. |
| Error response contracts | `GlobalExceptionHandler`, custom entry point/denied handler | **Medium** | Jackson 3 serialization can change null/empty fields, date formats and escaping. Assert exact `ApiErrorResponse` JSON. |
| Transaction boundaries | `@Transactional` services, `REQUIRES_NEW` throttle writes, audit rollback tests | **High** | Hibernate 7/Spring 7 propagation and flush changes; rollback tests must prove audit rows roll back with business transactions. |
| PostgreSQL advisory locks | `lockUser`, refresh/logout/blocked-account serialization | **High** | Same native SQL, but transaction-scoped lock lifetime depends on Spring transaction management. |
| Liquibase migrations | 001–009, including raw SQL and rollback 009 | **High** | Liquibase 5 may change YAML parsing, checksums or the Java rollback API. Test fresh migrate, upgrade from existing DB and rollback. |
| Admin moderation audit | `ModerationActionJpaEntity` (`@Immutable`, JSONB), adapters | **Medium** | Hibernate 7 JSONB mapping and immutable-entity behaviour; verify audit entries are write-once and visible in activity log/analytics. |
| Analytics aggregation | native `countByDayAndAction`, `DailyCount` mapping | **Medium** | Native tuple types (`java.sql.Date`, `Long`/`BigInteger`) may change in Hibernate 7; verify day buckets and totals against the date filter. |
| File upload / photo access | `MultipartFile`, `LocalLivestockPhotoStorageAdapter`, orphan cleanup | **Medium** | Servlet 6.1 multipart limits and `MaxUploadSizeExceededException` contract; verify 5 MB limit, 413 envelope, path traversal protection. |
| Docker health checks | Dockerfile + Compose `wget /actuator/health` | **Low** | Rebuild the image and confirm `"status":"UP"`; probes enabled by default do not change the top-level status. |
| Production config guard | `ProductionConfigurationGuard`, prod cookie rules | **Medium** | Property binding changes could skip or break the fail-fast checks; re-run the guard tests and a prod-profile startup. |

No security finding was suppressed or downgraded in this assessment.

---

## 7. Migration strategy comparison

| Criterion | **A. Stay on Boot 3.5.x with compensating controls** | **B. Direct migration to latest Boot 4.x (4.2.0)** | **C. Incremental migration with checkpoints** |
|---|---|---|---|
| Risk | **Low change risk, permanent security debt** | **High** — 8+ major components change at once | **Medium** — staged, each stage testable |
| Effort | Low (documentation, reachability tests, WAF/edge rules, periodic re-scan) | High (~1–2 weeks of focused work + full regression) | Medium–high (same total work, more orchestration) |
| Breaking changes | None | All at once: Boot 4 modular starters, Security 7, Hibernate 7, Jackson 3, Liquibase 5, Tomcat 11/Servlet 6.1, Testcontainers 2, JUnit 6, Gradle ≥8.14 | Same total, but each checkpoint isolates one class of breakage |
| Test requirements | Reachability/negative tests for SSE/XSLT; continuous OSV monitoring | Full backend (503+), frontend (364), full Playwright (67), prod compose, image build | Same full regression at the end, plus focused suites per checkpoint |
| Security benefits | **None against the advisories**; only reduced exploitability | Removes both Spring CRITICALs and the Spring MODERATE; moves to the supported generation | Same end state as B; intermediate states still carry the CRITICALs |
| Operational impact | Unchanged; permanent red SCA gate and risk acceptance | New Tomcat 11/Servlet 6.1 runtime, new BOM; one cutover | Same final runtime; can validate the Docker image and health checks before the cutover |

### Recommendation: **Strategy C** (incremental), targeting **Boot 4.2.x**

Evidence for this choice:

1. The security objective cannot be met by A: OSV shows no 6.2.x fix for either CRITICAL (`last_affected = 6.2.19`, fixed 7.0.9).
2. The codebase is structurally favourable for C: Jakarta namespaces already in place, one small `SecurityConfig`, no MockMvc, no `@MockBean`, no JSP/Jersey/Undertow, only three Hibernate-specific imports, and `UrlPathHelper`/`LocalServerPort`/`ServiceConnection` are verified to still exist in the target versions.
3. The breakages are concentrated and known: 35 `TestRestTemplate` files, 5 Jackson 2 injections, the Liquibase starter, the Gradle wrapper, the three BOM overrides, and the Testcontainers 2/JUnit 6 test stack. That is exactly the profile where a staged migration beats a big-bang cutover.
4. Strategy B is still the end state; C is the execution order that keeps each major change independently testable.

---

## 8. Estimated implementation phases

| Phase | Work | Exit criteria | Estimate |
|---|---|---|---|
| **0. Baseline & branch** | Record current 503-test backend / 364 frontend / 67 Playwright baseline; branch or worktree; keep the OSV register | Baseline green and saved; no working-tree loss | 0.5 day |
| **1. Toolchain** | Gradle wrapper ≥8.14 (or 9.x); remove/rework `tomcat.version`, `jackson-bom.version`, `postgresql.version`; decide `io.spring.dependency-management` usage | Build resolves with Boot 4 BOM | 0.5–1 day |
| **2. Boot 4 skeleton (classic starters)** | Boot 4.2.x plugin; `spring-boot-starter-classic` + `spring-boot-starter-test-classic`; add `spring-boot-starter-liquibase`; keep Jackson 2 module if needed | Backend compiles and context starts against a fresh Postgres | 1–2 days |
| **3. Test infrastructure** | 35 `TestRestTemplate` imports + `@AutoConfigureTestRestTemplate` + `spring-boot-resttestclient`/`spring-boot-restclient`; JUnit 6 / Testcontainers 2 / ArchUnit compatibility | Focused integration test starts and passes | 1–2 days |
| **4. Jackson 3** | Migrate the 5 `ObjectMapper` injections and 2 test constructions to Jackson 3 (or isolate Jackson 2 for jjwt); assert exact JSON envelopes | Error/401/403/429 payload tests byte-equivalent | 1 day |
| **5. Security 7** | `SecurityConfig`, filter ordering, CSRF/CORS, entry point/denied handler; prod guard | Auth, CSRF, CORS, rate-limit suites green | 1–2 days |
| **6. Data layer** | Hibernate 7 mappings, native queries/projections, JPQL, locks/advisory locks; Liquibase 5 fresh migrate + upgrade + rollback | Full backend suite green on real PostgreSQL | 2–3 days |
| **7. Modularization** | Remove classic starters; adopt `starter-webmvc`, `starter-data-jpa`, `starter-security`, `starter-validation`, `starter-actuator`, `starter-liquibase`, modular test starters; fix package moves | Build and tests green without classic starters | 1 day |
| **8. Full regression & release evidence** | Backend + frontend + Playwright + build + Docker image + Compose health check + OSV gate | SCA gate green, all suites green, image healthy | 1–2 days |

Total focused estimate: **9–15 engineer-days**, excluding production deployment and any Hibernate/Liquibase surprises. The data layer is the largest unknown.

---

## 9. Required regression test matrix

| Layer / area | Existing coverage to re-run | Additional migration check |
|---|---|---|
| JWT auth | `JwtServiceTest`, `IdentityAuthIntegrationTest`, `AuthLifecycleE2ETest`, `AuthTokenSecurityE2ETest`, Playwright `auth.spec.ts` | Token claims/expiry/signature unchanged; 401/403 envelopes identical |
| Refresh rotation | `RefreshTokenConcurrencyIntegrationTest`, `RefreshTokenLifecycleE2ETest`, `C53*` concurrency tests | 5-way burst: exactly one rotation, no 5xx; family expiry preserved |
| Logout family revocation | `C53LogoutFamilyRevocationIntegrationTest`, `AuthHardeningIntegrationTest`, Playwright logout test | Parallel refresh+logout, double logout, 5-way burst; other families survive |
| Account throttling | `AccountLoginThrottleTest`, `C53AccountLoginThrottlingIntegrationTest` | 5 concurrent failures → one lockout; anti-enumeration body; lock decay |
| CSRF | `CsrfE2ETest`, `CookieAuthCsrfFilterTest` | All normalization/bypass variants still 403; foreign Origin rejected |
| CORS | CORS integration assertions, `RateLimitFilterTest` | Allowed origin + credentials; disallowed origin rejected; CORS headers on 429 |
| Rate limiting | `InMemoryRateLimiterTest`, `RateLimitFilterTest`, `RateLimitIntegrationTest`, `RateLimitRegistrationRefreshIntegrationTest` | Filter ordering before Security; trusted-proxy behaviour; `Retry-After` |
| Error contracts | `GlobalExceptionHandler` integration assertions | Exact `ApiErrorResponse` JSON (codes, details, null/empty fields, dates) |
| Transactions / audit rollback | `AdminUserModerationAuditRollbackIntegrationTest`, `PharmacyLivestockAuditRollbackIntegrationTest`, `UnifiedModerationAuditRollbackIntegrationTest`, `AdminProviderApplicationAuditRollbackIntegrationTest` | Audit row rolls back with the business transaction; no partial state |
| Advisory locks | `C53*`, refresh concurrency tests | No deadlock; consistent advisory → row lock order |
| Liquibase | `ModerationMigrationRollbackTest` | Fresh DB migrate 001–009; upgrade an existing 009 DB; rollback 2 change sets; checksum stability |
| Admin moderation / activity log | `AdminActivityLogIntegrationTest`, moderation audit tests, Playwright `admin.spec.ts`, M07 admin Vitest | Activity entries and filters unchanged |
| Analytics aggregation | `AdminDashboardIntegrationTest`, `AdminDashboardM06StatsIntegrationTest`, M07 Vitest | Native day buckets, totals, date filters, >366-day rejection |
| File upload / photos | `PhotoStorageSecurityE2ETest`, `LivestockApiIntegrationTest`, Playwright `livestock.spec.ts` | 5 MB limit, 413 envelope, traversal rejection, SOLD visibility |
| Prod configuration | `ProductionConfigurationGuardTest`, `ProdProfileCookieSecurityE2ETest` | Prod profile starts with valid env; fails closed on insecure config |
| Architecture | `ModularArchitectureTest` (5 tests) | Module boundaries unchanged |
| Frontend | Vitest 53 files/364 tests; Playwright full suite (67 tests, 5 viewports) | Admin charts, filters, sidebar, logout |
| Packaging / ops | `docker compose config`, backend image build, `/actuator/health` | Container becomes healthy; startup time acceptable |

---

## 10. Remaining blockers

1. **Security blockers until migration:** the two Spring WebMVC CRITICALs (and one Spring Web MODERATE) have no 6.2.x fix; the SCA gate is red by design. Reachability is currently mitigated by the absence of SSE/XSLT, but that is not a fix.
2. **Gradle wrapper 8.10.2** is below the Boot 4 minimum of 8.14.
3. **Boot-3 BOM overrides** (Tomcat 10.1, Jackson 2 BOM property) are incompatible with Boot 4 and must be removed/reworked first.
4. **35 test files use `TestRestTemplate`** and require import, annotation and dependency changes.
5. **Jackson 2 → 3** in 5 production classes, with `jjwt-jackson` still needing Jackson 2.
6. **Liquibase 5.0.4, Testcontainers 2.0.5 and JUnit 6.1.3** are major jumps with no execution evidence in this repository yet.
7. **Hibernate 7.4** behaviour on JSONB, native projections, locks and `ddl-auto: validate` is unproven.
8. **No migration spike was performed** in this audit-only phase; all estimates are feasibility estimates, not measured migration results.
9. **No operator risk acceptance** for the residual Spring advisories is recorded in the repository.
10. Unrelated release blockers from earlier audits (live TLS, backup operations, monitoring, per-account/distributed rate limiting, CSP) remain outside this migration's scope.

---

## 11. Final verdict

**MIGRATION RECOMMENDED WITH LIMITATIONS**

The migration is technically feasible and is the only path that removes the two CRITICAL Spring WebMVC advisories. VetConnect's Jakarta-based, REST-only codebase avoids most historically painful Boot 4 changes (no JSP, no MockMvc, no `@MockBean`, no Undertow, minimal Hibernate-specific API use). The limitations are real and must be scheduled: Gradle must be upgraded, the Boot-3 BOM overrides must be removed, 35 test classes need `TestRestTemplate` rework, Jackson 2/3 must be reconciled, and Liquibase 5/Hibernate 7/Testcontainers 2/JUnit 6 require a full regression against real PostgreSQL before any cutover. Execute as **Strategy C** with the phase checkpoints in §8 and the matrix in §9.

---

## 12. Final repository checks

`git status --short`:

```
?? docs/audit/PHASE_C5_4_1_FRONTEND_E2E_RELEASE_REPORT.md
?? docs/audit/PHASE_C5_5_SPRING_BOOT_4_MIGRATION_ASSESSMENT.md
?? frontend/e2e/admin-control-center.spec.ts
?? image.png
```

`image.png` appeared in the working tree during the session from an unrelated process; it was not created by this phase and was preserved untouched.

`git diff --check`:

```
(no output, exit 0)
```

No dependency, build file, production code, migration, CI policy or authentication behaviour was changed; no advisory was suppressed. Nothing was staged or committed.
