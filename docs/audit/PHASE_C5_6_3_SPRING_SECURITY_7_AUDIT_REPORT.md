# VetConnect — Phase C5.6.3 Spring Security 7 Audit & Regression Report

- **Date:** 2026-12-15
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`, HEAD `b90bb2b` ("admin and phramacy refactored")
- **Scope:** Spring Security 7.2.0 configuration audit, JWT authentication regression, RBAC/authorization matrix, CSRF/CORS/cookie audit, authentication lifecycle, filter order and error handling, security regression tests, dependency scan. No Hibernate 7 migration, no Liquibase 5 audit, no Docker change, no frontend change, no new authentication feature.
- **Verdict:** **COMPLETE WITH LIMITATIONS** (§14)

**Safety:** `.env` was not read or printed. Nothing was reset, checked out, stashed, cleaned, staged or committed. All parallel-agent work was preserved. No test was deleted, skipped or weakened; two tests were strengthened with extra assertions.

---

## 1. Initial repository state

| Check | Result |
|---|---|
| Branch / HEAD | `main` / `b90bb2b` |
| `git status --short` | 48 modified backend files + 2 untracked (`ApiTestClient.java`, `ApiTestClientConfig.java`) — pre-existing C5.6.2 work, preserved |
| `git diff --stat` | 48 files, 75 insertions, 109 deletions |
| `git diff --check` | exit 0 |
| Java | OpenJDK 21.0.13 (toolchain 21) |
| Gradle wrapper | 9.3.0 |
| Spring Boot | 4.2.0 |
| Spring Framework (resolved) | **7.1.0** |
| Spring Security (resolved) | **7.2.0** (`spring-security-config`, `-core`, `-crypto`, `-web`) |

### 1.1 C5.6.2 report status

`docs/audit/PHASE_C5_6_2_JACKSON3_TEST_CLIENT_REPORT.md` **does not exist**. Per the phase instruction, the C5.6.2 baseline was reconstructed from the working tree and from `PHASE_C5_6_1_BOOT4_PLATFORM_MIGRATION_REPORT.md`:

- Jackson 3 migration is **already applied** in the five production writers (`JwtAuthenticationFilter`, `CookieAuthCsrfFilter`, `RateLimitFilter`, `RestAuthenticationEntryPoint`, `RestAccessDeniedHandler` now inject `tools.jackson.databind.json.JsonMapper`). `spring-boot-jackson2` is no longer declared in `backend/build.gradle`.
- `TestRestTemplate` was replaced by `RestTestClient` behind a new `ApiTestClient` adapter (`@AutoConfigureRestTestClient` + `ApiTestClientConfig`).
- `HttpStatus.UNPROCESSABLE_ENTITY` → `UNPROCESSABLE_CONTENT` in tests.
- Testcontainers 2.0 module imports were already in place.

**Baseline test count:** C5.6.1 reported **506** tests. The pre-change count in this phase was also **506** (520 after this phase's 14 new tests), so C5.6.2 changed no test count. 506 is used as the baseline.

**Parallel work observed:** `docs/audit/PHASE_C5_6_1_BOOT4_PLATFORM_MIGRATION_REPORT.md` was rewritten by another workstream during this phase (146 insertions / 197 deletions). It was not touched, reverted or overwritten here.

---

## 2. Spring Security 7 configuration audit (R-1)

### 2.1 Inventory

| Element | Location | State |
|---|---|---|
| `SecurityFilterChain` | `shared/config/SecurityConfig` | Single chain, `@EnableWebSecurity` |
| `HttpSecurity` DSL | `SecurityConfig` | `authorizeHttpRequests`, `csrf(AbstractHttpConfigurer::disable)`, `cors(Customizer.withDefaults())`, `sessionManagement(STATELESS)`, `httpBasic/formLogin/logout` disabled, `exceptionHandling` |
| `AuthenticationManager` / `AuthenticationProvider` | — | **Not used.** No second authentication system; JWT bearer is the only path |
| `UserDetailsService` | `SecurityConfig` | Empty `InMemoryUserDetailsManager` (suppresses Boot's generated password; provisions no users) |
| `PasswordEncoder` | `SecurityConfig` | `BCryptPasswordEncoder(12)` |
| `SecurityContext` / `SecurityContextHolder` | `JwtAuthenticationFilter`, `SecurityContextCurrentUserProvider` | Set from the verified token + DB re-read; cleared on every filter error path |
| `OncePerRequestFilter` | `JwtAuthenticationFilter`, `CookieAuthCsrfFilter`, `RateLimitFilter` | All three |
| `AuthenticationEntryPoint` | `RestAuthenticationEntryPoint` | 401 `UNAUTHORIZED` envelope |
| `AccessDeniedHandler` | `RestAccessDeniedHandler` | 403 `FORBIDDEN` envelope |
| Method security | `@EnableMethodSecurity` | `@PreAuthorize` on 11 controllers; **no `@Secured`** |
| Request matchers | `SecurityConfig` | Explicit method+path allowlist, `/api/v1/admin/**` → `hasRole('ADMIN')`, `anyRequest().authenticated()` |

### 2.2 Deprecated / changed API scan

Compiled with `-Xlint:deprecation` (temporary Gradle init script, no repository change):

| Scope | Result |
|---|---|
| `src/main/java` (production) | **0 deprecation warnings** — no deprecated Spring Security 7 API is used |
| `src/test/java` | 3 warnings, all `org.testcontainers.containers.PostgreSQLContainer` (Testcontainers 2.0 moved it to `org.testcontainers.postgresql`) |

Not present (all removed/deprecated in Security 7): `WebSecurityConfigurerAdapter`, `antMatchers`, `and()`, `AccessDecisionManager`/`AccessDecisionVoter`, `@Secured`, `NoOpPasswordEncoder`, `WebSecurityConfigurer`.

**Action taken:** the 3 Testcontainers deprecation warnings were removed by switching `AbstractPostgresIntegrationTest` and `ModerationMigrationRollbackTest` to `org.testcontainers.postgresql.PostgreSQLContainer` (same API, non-generic type). No Spring Security code was changed — nothing needed changing.

### 2.3 Matcher fail-closed review

- `anyRequest().authenticated()` is the terminal rule: any new endpoint is protected by default.
- Public surface is an explicit allowlist: `POST /api/v1/auth/{register,login,refresh,logout}`, `GET /api/v1/health`, `/api/v1/locations/**`, `/actuator/health(/**)`, and read-only `GET` on `/api/v1/veterinarians`, `/api/v1/pharmacies`, `/api/v1/livestock` (including `/{id}` and `/{id}/photos/{photoId}`).
- `OPTIONS /**` is `permitAll` for CORS preflight; the CORS filter runs before authorization, so a foreign origin is still rejected (verified in §5).
- `/api/v1/admin/**` → `hasRole('ADMIN')` **and** class-level `@PreAuthorize("hasRole('ADMIN')")` on every admin controller (defense in depth).
- No matcher uses a wildcard that could accidentally expose a mutation endpoint: every public rule is `HttpMethod.GET`.

### 2.4 Finding F-1 — security filters are registered twice (low severity, documented, not changed)

`JwtAuthenticationFilter`, `CookieAuthCsrfFilter` and `RateLimitFilter` are `@Component` `Filter` beans **and** are added to the security chain via `http.addFilterBefore(...)`. Spring Boot therefore also registers each one as a plain servlet filter (`/*`). Verified at runtime by listing `ServletContext.getFilterRegistrations()`:

```
jwtAuthenticationFilter  class=...JwtAuthenticationFilter  mappings=[/*]
cookieAuthCsrfFilter     class=...CookieAuthCsrfFilter     mappings=[/*]
rateLimitFilter          class=...RateLimitFilter          mappings=[/*]
springSecurityFilterChain class=DelegatingFilterProxyRegistrationBean$1 mappings=[/*]
```

Impact: **no security weakening.** `OncePerRequestFilter` sets its "already filtered" attribute for the whole nested chain, so the inner copy is a no-op and each filter executes exactly once per request. The effective order is:

1. `RateLimitFilter` (servlet registration, `@Order(HIGHEST_PRECEDENCE+10)`) — before the security chain,
2. `springSecurityFilterChain` (`-100`): CORS → CSRF → authorization → `JwtAuthenticationFilter` → `CookieAuthCsrfFilter` → controller.

This is the intended order (rate limiting first, then authentication, then authorization). The smell is that the effective order comes from Spring Boot's servlet registration rather than the security chain, so a future refactor could change it silently. **Recommendation for C5.6.4:** register the three filters with `FilterRegistrationBean#setEnabled(false)` (or drop `@Component` and expose them as `@Bean`s used only by the contributor list) and re-run the security suite. Not done here because it changes the effective filter order, which this phase must preserve.

**Regression pin added:** `RateLimitIntegrationTest` now asserts `X-RateLimit-Remaining` is `1` after the first request and `0` after the second (limit 2). A double execution would make the first request report `0` and fail the test.

---

## 3. JWT authentication regression (R-2)

All cases are exercised over real HTTP through Tomcat, the Spring Security chain and PostgreSQL 16 (Testcontainers), not mocks.

| Case | Test | Result |
|---|---|---|
| Valid access token | `AuthLifecycleE2ETest`, `IdentityAuthIntegrationTest` | PASS (200) |
| Missing token | `AuthLifecycleE2ETest`, `RbacAuthorizationMatrixE2ETest` | PASS (401) |
| Expired token | `AuthTokenSecurityE2ETest.expiredAccessTokenIsRejectedWith401AndNoStackTrace` | PASS (401) |
| Tampered payload (role escalated to ADMIN) | `AuthLifecycleE2ETest` | PASS (401) |
| Wrong signing key | `AuthLifecycleE2ETest` | PASS (401) |
| Wrong issuer | `AuthLifecycleE2ETest` | PASS (401) |
| Unsupported algorithm (`RS256` header on an HMAC token) | **new** `AuthLifecycleE2ETest.unsupportedAlgorithmAndMalformedTokenFormatsAreRejectedWithoutInternalDetail` | PASS (401) |
| Algorithm confusion (`HS512` header, HS256 signature) | **new**, same test | PASS (401) |
| `alg=none` | `AuthLifecycleE2ETest` | PASS (401) |
| Refresh token used as Bearer access token | `AuthTokenSecurityE2ETest.invalidTamperedAndRefreshTokensAreRejectedAsAccessTokens` | PASS (401) |
| Invalid token format (`not-a-jwt`, `a.b`, `a.b.c`, `...`, empty) | **new**, same test | PASS (401) |
| Blocked user (existing token) | `IdentityAuthIntegrationTest.blockedUserCannotLoginOrReuseAnExistingAccessToken` | PASS (403 `ACCOUNT_BLOCKED`) |
| Deleted / unknown user (validly signed token) | `AuthTokenSecurityE2ETest.validlySignedTokenForUnknownUserIsRejected` | PASS (401) |

### 3.1 Guarantees verified

- **32-byte secret minimum:** `JwtService` fails fast on a blank or short secret; `JwtServiceTest.missingOrShortSigningSecretFailsFastSoProductionNeverStartsInsecurely` proves it.
- **Fail-closed validation:** signature, issuer and expiry are all required (`verifyWith` + `requireIssuer`); every failure path returns 401 and clears the security context.
- **Identity comes from the server, not the token:** `JwtAuthenticationFilter` parses the token only for the user id, then re-reads the account and roles from the database (`IdentityQueryPort.findUserSummary`). The token's `roles` claim is **not** used for authorities, so a client cannot choose its own role even with a valid signature, and role changes/blocking take effect immediately.
- **No internal detail leak:** the new test asserts the 401 body contains no `io.jsonwebtoken`, no `Exception` and no `at com.vetconnect` text.

---

## 4. RBAC and authorization matrix (R-3)

New `RbacAuthorizationMatrixE2ETest` (6 tests) plus the existing module suites.

| Endpoint | GUEST | USER | PROVIDER | ADMIN |
|---|---|---|---|---|
| `GET /api/v1/health`, `/api/v1/locations/**` | 200 | 200 | 200 | 200 |
| `GET /api/v1/livestock`, `/veterinarians`, `/pharmacies` | 200 | 200 | 200 | 200 |
| `POST /api/v1/auth/{register,login,refresh,logout}` | public (CSRF header + Origin required for refresh/logout) | | | |
| `GET/PUT /api/v1/users/me` | 401 | 200 | 200 | 200 |
| `POST /api/v1/users/me/provider-applications` | 401 | 201 | 403 | 403 |
| `GET /api/v1/users/me/provider-applications` | 401 | 200 | 200 | 200 (authenticated, own records) |
| `/api/v1/my/livestock/**` | 401 | 200 | 200 | **403** |
| `/api/v1/provider/veterinary-profile/**` | 401 | 403 | 200 / 404 (no profile) | **403** |
| `/api/v1/provider/pharmacies/**` | 401 | 403 | 200 | **403** |
| `/api/v1/admin/**` | 401 | 403 | 403 | 200 |

**ADMIN does not inherit business permissions.** `ADMIN` is rejected (403) on `/api/v1/my/livestock`, `/api/v1/provider/veterinary-profile/me` and `/api/v1/provider/pharmacies`, because those endpoints require `USER`/`PROVIDER` explicitly. This is the contract the phase asked to verify.

### 4.1 Ownership / IDOR

| Area | Test | Result |
|---|---|---|
| Livestock listing ownership | `LivestockApiIntegrationTest.onlyOwnerCanManageAndNoClientModerationFields`, `ownerListIsScopedToAuthenticatedOwner`, `invalidPhotoContentAndUnauthorizedOwnersRejected` | PASS |
| Veterinary profile ownership | `VeterinaryApiIntegrationTest.providerCannotReadOrModifyAnotherProvidersProfile` | PASS |
| Pharmacy branch ownership | `PharmacyApiIntegrationTest.providerCannotReadOrModifyAnotherProvidersBranch` | PASS |
| Photo access | `PhotoStorageSecurityE2ETest` (guest 401, other user cannot read pending photo, admin can) | PASS |
| Client-set moderation fields | `providerCannotChangeModerationFieldsViaUpdate` / `...ViaPayload` (vet + pharmacy), livestock owner DTO | PASS |

### 4.2 Moderation and self-moderation limits

| Rule | Test | Result |
|---|---|---|
| Guest / USER / PROVIDER cannot moderate | `AdminUserModerationIntegrationTest`, `LivestockApiIntegrationTest`, `VeterinaryApiIntegrationTest`, `PharmacyApiIntegrationTest`, new matrix test | PASS (401/403) |
| Admin cannot block self | `adminCannotBlockThemselves` | PASS |
| Admin cannot block another admin | `adminCannotBlockAnotherAdmin` | PASS |
| Admin cannot review own provider application | `AdminProviderApplicationIntegrationTest.adminCannotReviewOwnApplication` | PASS |
| Admin cannot self-review own vet profile / pharmacy branch | `CrossModuleModerationAuditE2ETest.adminCannotSelfReviewOwnVeterinaryProfileOrPharmacyBranch` | PASS |
| Owner cannot approve own listing | `LivestockApiIntegrationTest.ownerCannotApproveOwnListing` | PASS |

**Role escalation:** a tampered token that claims `ADMIN` is rejected by signature verification (401), and a valid token's `roles` claim is ignored in favour of the database (§3.1). Registration always assigns `USER` only (`registrationPersistsNormalizedActiveUserWithUserRole`).

---

## 5. CSRF, CORS and cookie audit (R-4)

### 5.1 CSRF (custom filter, Spring CSRF disabled by design)

| Case | Test | Result |
|---|---|---|
| Missing CSRF header | `CsrfE2ETest`, `CookieAuthCsrfFilterTest` | PASS (403 `CSRF_VALIDATION_FAILED`) |
| Invalid CSRF header value | same | PASS (403) |
| Missing Origin and Referer | `CsrfE2ETest` | PASS (403) |
| Invalid / foreign Origin | `CsrfE2ETest`, `CookieAuthCsrfFilterTest` | PASS (403) |
| Foreign Referer (no Origin) | `CsrfE2ETest` | PASS (403) |
| Allowed Referer fallback | `CsrfE2ETest` | PASS (200) |
| Path parameter bypass (`;x=1`) | `CsrfE2ETest`, `CookieAuthCsrfFilterTest` | PASS (4xx, token not revoked) |
| Encoded path bypass (`%72efresh`, `%6cogout`) | same | PASS (4xx) |
| Trailing slash | same | PASS (4xx) |
| Context path stripped | `CookieAuthCsrfFilterTest.contextPathIsStrippedBeforeMatching` | PASS |
| Logout CSRF | `CsrfE2ETest.logoutEnforcesCsrfProtectionAndDoesNotRevokeTokenOnFailure` | PASS (403, token not revoked) |
| Refresh CSRF | `CsrfE2ETest.refreshEnforcesCsrfHeaderAndOriginOrRefererOverRealHttp` | PASS (403, token not revoked) |

### 5.2 CORS — **new coverage** (`CorsSecurityE2ETest`, 7 tests)

| Case | Result |
|---|---|
| Preflight from allowed origin | PASS (200, `Access-Control-Allow-Origin` echo, `Allow-Credentials: true`, methods GET/POST/PUT/PATCH/DELETE/OPTIONS, `Vary: Origin`) |
| Preflight header allowlist (`Authorization`, `Content-Type`, `X-CSRF-Protection`, `X-Correlation-Id`) | PASS |
| Preflight from unknown origin | PASS (403, no CORS headers) |
| Preflight requesting a non-allowlisted header (`X-Evil-Header`) | PASS (403) |
| Preflight without authentication on a protected path | PASS (200 — CORS runs before authorization) |
| Actual request from allowed origin | PASS (200 + CORS headers + `Access-Control-Expose-Headers: X-Correlation-Id`) |
| Actual request from unknown origin | PASS (403 before the controller) |
| Credentialed cookie request (refresh) from allowed origin | PASS (200, rotates) |
| Credentialed cookie request from unknown origin | PASS (403, token stays usable afterwards) |
| CORS headers on a 429 rejection | `RateLimitFilterTest.rejectionIncludesCorsHeadersForAllowedOrigin` PASS |

### 5.3 Refresh cookie

| Attribute | Requirement | Evidence |
|---|---|---|
| `HttpOnly` | always | `AuthLifecycleE2ETest`, `RefreshTokenLifecycleE2ETest`, `ProdProfileCookieSecurityE2ETest` |
| `Secure` | only in production | absent in `test` profile, present under `prod` (`ProdProfileCookieSecurityE2ETest`) |
| `SameSite=Lax` | required | all cookie assertions |
| `Path=/api/v1/auth` | required | all cookie assertions |
| `Max-Age` / `Expires` | derived from server-side expiry | `RefreshTokenLifecycleE2ETest.rotationPersistsHashedChainSameFamilyAndExactCookieAttributes` |
| Logout clears cookie | `Max-Age=0`, same attributes | `AuthLifecycleE2ETest.logoutRevokesTokenInDatabaseClearsCookieAndIsIdempotent` |

`ProductionConfigurationGuard` still fails startup when the prod cookie is not `Secure`, `SameSite` is not Lax/Strict, the path is not absolute, or a CORS origin is wildcard/localhost (`ProductionConfigurationGuardTest` PASS). **The production `Secure` attribute was not removed or weakened.**

---

## 6. Authentication lifecycle (R-5)

| Process | Test | Result |
|---|---|---|
| Registration | `AuthLifecycleE2ETest`, `IdentityAuthIntegrationTest` | PASS |
| Login | same | PASS |
| Refresh rotation | `RefreshTokenLifecycleE2ETest`, `RefreshTokenConcurrencyIntegrationTest` | PASS |
| Refresh reuse detection (family revocation) | `RefreshTokenLifecycleE2ETest.reuseDetectionRevokesEntireFamilyWithoutAffectingOtherSessions` | PASS |
| Logout | `AuthLifecycleE2ETest` | PASS |
| Logout family revocation | `C53LogoutFamilyRevocationIntegrationTest` (7) | PASS |
| Concurrent refresh (5-way burst) | `RefreshTokenConcurrencyIntegrationTest`, `RefreshTokenLifecycleE2ETest` | PASS (exactly one rotation) |
| Concurrent logout + refresh | `C53LogoutFamilyRevocationIntegrationTest.concurrentRefreshAndLogoutLeaveNoActiveDescendantAndNoServerError` | PASS |
| Concurrent double / 5-way logout | same class | PASS |
| Blocked account | `IdentityAuthIntegrationTest`, `AdminUserModerationIntegrationTest`, `CrossModuleBlockingE2ETest` | PASS |
| Progressive account lockout | `C53AccountLoginThrottlingIntegrationTest` (5), `AccountLoginThrottleTest` (4) | PASS |
| Absolute session expiration | `C53SessionLifetimeAndCleanupIntegrationTest` | PASS |
| Expired refresh family cleanup | same class (idempotent, keeps live families) | PASS |

**Lock order unchanged:** per-user advisory lock → row lock, in refresh, logout, reuse handling and blocked-account revocation. No deadlock or 5xx was observed in any concurrency test. No lock code was modified in this phase.

---

## 7. Filter order and error handling (R-6)

| Question | Answer |
|---|---|
| Where is the JWT filter? | Inside the security chain, before `UsernamePasswordAuthenticationFilter` (and also servlet-registered; see F-1) |
| Where is the CSRF filter? | Inside the security chain, before `UsernamePasswordAuthenticationFilter`, after the JWT filter |
| Where is the rate-limit filter? | Effectively before the security chain (servlet registration, `HIGHEST_PRECEDENCE+10`) |
| Exception handling inside the chain? | `RestAuthenticationEntryPoint` (401) and `RestAccessDeniedHandler` (403) for the chain; `GlobalExceptionHandler` for controller/method-security exceptions |
| Authentication failure → 401 | PASS (`UNAUTHORIZED` envelope) |
| Authorization failure → 403 | PASS (`FORBIDDEN` envelope) |
| Validation failure → contract | PASS (`VALIDATION_ERROR` 400 with field details) |
| 429 keeps `Retry-After` and rate-limit headers | PASS (`Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, CORS headers) |
| Internal exception / SQL / stack trace leak | None observed. `GlobalExceptionHandler.handleUnexpected` logs server-side and returns `INTERNAL_SERVER_ERROR` with a generic message; the new JWT test asserts no parser/stack detail in 401 bodies |

---

## 8. New or changed tests

**New (13 tests):**

| File | Tests | Purpose |
|---|---|---|
| `integration/CorsSecurityE2ETest.java` | 7 | CORS preflight, origin allowlist, credentials, header allowlist, expose headers, cookie request |
| `integration/RbacAuthorizationMatrixE2ETest.java` | 6 | GUEST/USER/PROVIDER/ADMIN matrix, ADMIN excluded from business endpoints, non-admin excluded from moderation |

**Strengthened (no assertion removed):**

| File | Change |
|---|---|
| `integration/AuthLifecycleE2ETest.java` | +1 test: unsupported algorithm, algorithm confusion, malformed formats, no internal detail leak |
| `integration/RateLimitIntegrationTest.java` | +2 assertions: `X-RateLimit-Remaining` is `1` then `0` (pins single filter execution, F-1) |

**Deprecation cleanup (no behaviour change):**

| File | Change |
|---|---|
| `integration/AbstractPostgresIntegrationTest.java` | `org.testcontainers.containers.PostgreSQLContainer` → `org.testcontainers.postgresql.PostgreSQLContainer` |
| `integration/ModerationMigrationRollbackTest.java` | same |

No test was deleted, disabled or skipped. All tests run against PostgreSQL 16 via Testcontainers and the real Spring Security filter chain; no mock-only test replaces an integration test.

---

## 9. Full test results

Command: `./gradlew test --no-daemon --max-workers=1` (single Gradle run, no parallel builds).

```
classes=75  tests=520  failures=0  errors=0  skipped=0
BUILD SUCCESSFUL in 3m 1s   (exit 0)
```

- Baseline: **506** (C5.6.1 / pre-change). Added: **14** (13 new + 1 new method). 506 + 14 = **520** ✔
- Focused security runs: `CorsSecurityE2ETest` 7/7, `RbacAuthorizationMatrixE2ETest` 6/6, `AuthLifecycleE2ETest` 10/10, `RateLimitIntegrationTest` + `RateLimitRegistrationRefreshIntegrationTest` 3/3.

### 9.1 One observed flake (reported, not hidden)

The **first** full run reported `520 tests completed, 1 failed`:

```
RateLimitRegistrationRefreshIntegrationTest.registrationSharesAuthBucketWithLoginAndIsThrottled()
expected: 429 TOO_MANY_REQUESTS  but was: 201 CREATED
```

- The class was re-run alone: **PASS** (2/2).
- The full suite was re-run: **PASS** (520/520).
- Cause: the limiter uses epoch-aligned fixed windows (`floorDiv(now, windowMillis)`). The test sends three requests inside one 1-minute window; if the window boundary falls between request 2 and 3, the third request starts a fresh window and is allowed. The test took 0.89 s, so the boundary must have fallen inside that interval. This is a **test-timing flake, not a security regression** — the limiter behaved exactly as designed.
- Not fixed here (it would change the limiter's window semantics). **Recommendation for C5.6.4:** inject a controllable `Clock` into `InMemoryRateLimiter` for the integration test, or align the test to a fresh window before the burst.

---

## 10. Dependency and security scan (R-8)

Resolved classpaths: **108** production artifacts, **157** test artifacts. No duplicate `group:artifact` entries (no duplicate Security dependencies).

| Component | Resolved | Expected |
|---|---|---|
| `spring-security-config/core/crypto/web` | **7.2.0** | 7.2.0 ✔ |
| `spring-web`, `spring-webmvc`, `spring-core`, `spring-context`, `spring-beans`, `spring-tx`, `spring-aop`, `spring-jdbc`, `spring-orm` | **7.1.0** | 7.1.0 ✔ |
| Spring Boot | 4.2.0 | 4.2.0 ✔ |

OSV gate (`scripts/security/osv_scan.py`, anonymous OSV API):

```
=== PRODUCTION DEPENDENCIES ===
No known advisories.

=== DEVELOPMENT / TEST DEPENDENCIES (non-blocking) ===
No known advisories.

SCA GATE PASSED: no unsuppressed CRITICAL/HIGH production advisories.
```

Exit code **0**. No advisory was suppressed; `scripts/security/osv-suppressions.txt` is still empty. There is no CRITICAL or HIGH advisory to report.

`./gradlew bootJar --no-daemon` → **BUILD SUCCESSFUL**, `backend/build/libs/vetconnect-backend-0.1.0-SNAPSHOT.jar` (68.9 MB).

---

## 11. Remaining risks

1. **F-1 double filter registration** (low): correct behaviour today, but the effective filter order depends on Spring Boot's servlet registration rather than the security chain. Fix in C5.6.4 with `FilterRegistrationBean#setEnabled(false)`.
2. **Rate-limit test flake** (§9.1): the fixed-window boundary can make `RateLimitRegistrationRefreshIntegrationTest` fail intermittently. Test-only.
3. **Rate limiting is per instance** and uses epoch-aligned fixed windows (pre-existing C4 finding). A multi-instance deployment multiplies the effective limit; edge limiting remains required.
4. **Refresh-token cleanup scheduler is disabled by default** (`REFRESH_CLEANUP_ENABLED=false`), so dead families accumulate until an operator enables it.
5. **Account throttle is per identifier**, not per IP pair; a distributed attacker spreading guesses is bounded only by the per-IP limiter.
6. **No production deployment, TLS, load or DAST evidence.** All evidence is Testcontainers-scale (5–7 parallel requests).
7. **Docker image was not rebuilt** in this phase (out of scope).
8. **Frontend was not re-verified** (no frontend change in this phase; M08 work is a separate workstream).
9. **C5.6.2 report is missing**, so the Jackson 3 / RestTestClient baseline is reconstructed from the working tree (§1.1), not from a signed-off report.

---

## 12. Changed files

**Tests (this phase only):**

- `backend/src/test/java/com/vetconnect/integration/CorsSecurityE2ETest.java` (new)
- `backend/src/test/java/com/vetconnect/integration/RbacAuthorizationMatrixE2ETest.java` (new)
- `backend/src/test/java/com/vetconnect/integration/AuthLifecycleE2ETest.java` (one test added)
- `backend/src/test/java/com/vetconnect/integration/RateLimitIntegrationTest.java` (two assertions added)
- `backend/src/test/java/com/vetconnect/integration/AbstractPostgresIntegrationTest.java` (deprecated import)
- `backend/src/test/java/com/vetconnect/integration/ModerationMigrationRollbackTest.java` (deprecated import)

**Docs:**

- `docs/audit/PHASE_C5_6_3_SPRING_SECURITY_7_AUDIT_REPORT.md` (this file)

**No production source, build file, migration, configuration or frontend file was changed.** The 48 modified backend files and the 2 untracked `ApiTestClient*` files in `git status` are pre-existing C5.6.2 work and were preserved.

---

## 13. Known limitations

1. No production deployment, TLS termination, load test or DAST was performed; all evidence is local Testcontainers HTTP.
2. The Docker image and Compose health-check path were not exercised.
3. The frontend and Playwright suites were not run (no frontend change).
4. F-1 was documented and pinned, not fixed, because fixing it changes the effective filter order.
5. The rate-limit flake was diagnosed but not eliminated.
6. C5.6.2 has no report; its baseline is reconstructed.
7. Spring Security 7's new `SecurityContextHolderStrategy`/`SecurityContextRepository` extension points were reviewed but not adopted — the current stateless design does not need them, and adopting them would change authentication behaviour.

---

## 14. Final verdict

**COMPLETE WITH LIMITATIONS**

Spring Security 7.2.0 on Spring Framework 7.1.0 is correctly configured: no deprecated Security API remains in production code, the chain is stateless and fail-closed, JWT validation rejects every negative case (including unsupported algorithms, algorithm confusion, `alg=none`, malformed formats, wrong key/issuer, tampered payload, refresh-token-as-bearer, blocked and deleted users) without leaking internal detail, roles and identity come from the database rather than the token, the RBAC matrix is proven for GUEST/USER/PROVIDER/ADMIN with ADMIN explicitly excluded from business endpoints, CSRF bypass variants and CORS origin rules are enforced, cookie attributes are unchanged (including production `Secure`), and the C5.3 lifecycle hardening still holds. The full backend suite passes (**520 tests, 0 failures, 0 skipped**) and the OSV gate is green with no advisories.

The limitations are explicit and non-blocking: one documented filter-registration smell (F-1), one test-timing flake, per-instance rate limiting, a disabled cleanup scheduler, and no deployment/Docker/frontend evidence in this phase.

**C5.6.4 can proceed**, with F-1 and the rate-limit test clock as the first two items.
