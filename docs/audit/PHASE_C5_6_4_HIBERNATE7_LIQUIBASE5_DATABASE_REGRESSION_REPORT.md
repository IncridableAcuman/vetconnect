# VetConnect — Phase C5.6.4 Hibernate 7 & Liquibase 5 Database Regression

- **Date:** 2026-12-16
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`, HEAD `38b0c78` ("c5_6_1 complated")
- **Scope:** C5.6.4 only (Hibernate 7.4.15, Liquibase 5.0.4, PostgreSQL 16 audit and regression). No Spring Security 7 re-audit, no frontend rework, no Docker change, no new business feature.
- **Verdict:** **COMPLETE WITH LIMITATIONS** (§12)

**Safety:** `.env` was not read or printed. Nothing was reset, checked out, stashed, cleaned, staged or committed. Gradle builds were run one at a time. Concurrent workstreams were active in the same working tree; their files (including `PHASE_C5_6_3_SPRING_SECURITY_7_AUDIT_REPORT.md` and `PHASE_C5_6_5_DOCKER_DEPLOYMENT_COMPATIBILITY_REPORT.md`) were preserved.

---

## 1. Preflight and repository state

| Check | Result |
|---|---|
| Branch / HEAD | `main` / `38b0c78` |
| `git status --short` (start) | Clean — no modified or untracked files |
| `git diff --stat` (start) | Empty |
| `git diff --check` (start) | Empty, exit 0 |
| Java | OpenJDK 21.0.13.1 (toolchain 21) |
| Gradle wrapper | 9.3.0 |
| Spring Boot | 4.2.0 |
| Docker | Available (Testcontainers PostgreSQL 16 used) |

Resolved database stack (from `dependencyInsight` on `runtimeClasspath`):

| Component | Resolved version |
|---|---|
| Hibernate ORM (`hibernate-core`) | **7.4.15.Final** (via `hibernate-platform` / Boot BOM) |
| Liquibase (`liquibase-core`) | **5.0.4** |
| PostgreSQL JDBC | **42.7.14** |
| Test database | `postgres:16-alpine` (Testcontainers) |

Prior-phase reports read: `PHASE_C5_6_1_BOOT4_PLATFORM_MIGRATION_REPORT.md`, `PHASE_C5_6_2_JACKSON3_TEST_CLIENT_REPORT.md`, `PHASE_C5_6_3_SPRING_SECURITY_7_AUDIT_REPORT.md`. The C5.6.3 report's F-1 finding and its rate-limit flake were carried into §7 and §8 below.

**Concurrent work observed:** during this phase another workstream ran `./gradlew cleanTest test` and rewrote the C5.6.3 report. That build deleted this phase's in-progress test-result binary, so one full-suite run failed with `NoSuchFileException: .../in-progress-results-*.bin` (infrastructure race, not a product failure). After the other build finished, the suite was re-run from scratch and passed. Its other outputs were left untouched.

---

## 2. Hibernate 7.4.15 audit

### 2.1 Entity inventory and mappings

12 `@Entity` classes plus one `@MappedSuperclass`:

| Entity | Table | Mapping notes |
|---|---|---|
| `User` | `users` | UUID id; `@ManyToMany(fetch = EAGER)` to `Role` via `user_roles`; `@Enumerated(STRING)` status |
| `Role` | `roles` | UUID id; `@Enumerated(STRING)` name |
| `RefreshToken` | `refresh_tokens` | UUID id; `Instant` expiry/revocation fields; no associations |
| `ProviderApplication` | `provider_applications` | UUID id; enum status |
| `AccountLoginThrottle` | `login_throttles` | **`String` id** (`account_key`, SHA-256 hex); `Instant` lock fields |
| `ModerationActionJpaEntity` | `moderation_actions` | `@Immutable`; `@JdbcTypeCode(SqlTypes.JSON)` `Map<String,String>` → `jsonb` |
| `VeterinaryProfile` | `veterinarian_profiles` | UUID id; enum approval status; soft delete |
| `PharmacyBranch` | `pharmacy_branches` | UUID id; enum approval status; soft delete |
| `LivestockListing` | `livestock_listings` | UUID id; enums; `BigDecimal` precision; soft delete |
| `LivestockPhoto` | `livestock_listing_photos` | UUID id; raw `listing_id` FK (no JPA association) |
| `Region` | `regions` | UUID id; `@MappedSuperclass` audit fields |
| `District` | `districts` | UUID id; `@ManyToOne(fetch = LAZY)` to `Region` |
| `BaseAuditableEntity` (`@MappedSuperclass`) | — | `Instant createdAt/updatedAt`, Spring Data auditing |

Relationship surface is deliberately small: **one `@ManyToMany` (User↔Role, EAGER)** and **one `@ManyToOne` (District→Region, LAZY)**. There are no `@OneToMany`/`@OneToOne`, no cascade and no orphan removal anywhere (`grep` for `cascade`/`orphanRemoval` → no matches). Cross-aggregate references are raw UUID columns.

### 2.2 Lazy/eager loading and transaction boundaries

- `spring.jpa.open-in-view: false` is set, so all loading happens inside the service transaction.
- `User.roles` is EAGER. The admin user directory avoids the resulting N+1 by using `searchIds(...)` then `findAllWithRolesByIdIn(...)` with `@EntityGraph(attributePaths = "roles")`; provider-application pages batch applicants through `findAllWithRolesByIds(...)`. The JWT filter loads one user (+ roles) per request, which is constant.
- `District.region` is LAZY. `LocationQueryService.toDistrictDto` calls only `district.getRegion().getId()`; Hibernate returns the identifier from the proxy without initializing it, so the district list does not trigger one query per row (no measured N+1 there).

### 2.3 Flush and dirty checking

- Spring Data repositories plus `@Transactional` service methods; `@Transactional(readOnly = true)` on read paths.
- JPA `@Modifying(clearAutomatically = true, flushAutomatically = true)` bulk updates for token family/user revocation, so the persistence context cannot retain stale entities.
- `AuthService.refresh()` uses `noRollbackFor = BusinessException` so a detected token reuse still commits the family revocation.
- `hibernate.ddl-auto: validate`: Liquibase owns the schema; Hibernate only validates mappings at startup. Every integration test context starts against a fresh migrated PostgreSQL 16 database and passed validation.

### 2.4 Optimistic and pessimistic locking

- **Optimistic locking: not used.** No `@Version` field exists on any entity. Owner edits are last-write-wins.
- **Pessimistic write locks** (`SELECT ... FOR UPDATE`):
  - `SpringDataRefreshTokenRepository.findByTokenHashForUpdate`
  - `SpringDataUserRepository.findByIdForUpdate` (admin moderation of a user)
  - `SpringDataAccountLoginThrottleRepository.findByAccountKeyForUpdate` (login throttle)
- **Advisory lock** for refresh/logout authentication: `pg_advisory_xact_lock(hashtextextended(CAST(:userId AS text), 0))`, transaction-scoped and always acquired **before** the row lock. Lock order is consistent in refresh, logout, reuse handling and blocked-account revocation; concurrency tests (`RefreshTokenConcurrencyIntegrationTest`, `C53LogoutFamilyRevocationIntegrationTest`) pass with no deadlock or 5xx observed.

### 2.5 Dialect, generated SQL and type mapping

- Spring Boot auto-configures `PostgreSQLDialect`; no explicit dialect override. All 522 tests execute real SQL against PostgreSQL 16.
- **UUID:** `uuid` columns, `java.util.UUID`, IDs generated in Java (`UUID.randomUUID()`); no `@GeneratedValue` and no sequence.
- **Enum:** `@Enumerated(EnumType.STRING)` against `varchar(16/32)` columns with matching CHECK constraints.
- **Timestamp/timezone:** `Instant` ↔ `timestamptz`, `hibernate.jdbc.time_zone: UTC`, audit fields via Spring Data auditing. Timezone round-trip is exercised by the API/migration suites.
- **Numeric precision:** `weight_kg numeric(10,2)` ↔ `precision = 10, scale = 2`; `price numeric(15,2)` ↔ `precision = 15, scale = 2`.
- **JSON:** `metadata jsonb` ↔ `@JdbcTypeCode(SqlTypes.JSON) Map<String,String>` on the immutable audit entity. It works on this classpath because jjwt still brings Jackson 2; this is the one mapping whose JSON provider is not explicitly configured (see §11).

### 2.6 Pagination, sorting, dynamic queries

- Custom page objects (`LivestockListingPage`, `VeterinaryProfilePage`, `PharmacyBranchPage`) and `PageResponse`; page index clamped at 0, size clamped (`MAX_PAGE_SIZE = 50` for livestock).
- Every sorted query adds a unique `id` tiebreaker, so pages are stable.
- Specifications are built only from present filters (`ModerationActionRepositoryAdapter`), avoiding untyped `? IS NULL` parameters.
- Provider-application and admin-user search use `LIKE ... ESCAPE '!'` with escaped user input.

### 2.7 Constraints, indexes, delete semantics

- Migrations define primary keys, named foreign keys, unique constraints/indexes, CHECK constraints and partial indexes for public search, moderation queues and owner lookups.
- Soft delete (`deletedAt`) for users and the three moderated aggregates; photos are hard-deleted with their listing (`deleteCascade` FK); moderation audit rows are append-only, protected by a database trigger and mapped `@Immutable`.
- No `@Version`, so concurrent edits of the same row are not detected; the only high-contention paths (auth/moderation) use the pessimistic/advisory locks above.

### 2.8 Hibernate 7 findings

No Hibernate 7 regression was found. All mappings use stable Jakarta Persistence APIs, schema validation passes on PostgreSQL 16, and the full suite is green. Two pre-existing characteristics remain: EAGER `User.roles`, and no optimistic locking on owner-editable aggregates.

---

## 3. Liquibase 5.0.4 audit

### 3.1 Changelog inventory

`db.changelog-master.yaml` includes 9 files with **20 changesets**:

| File | ChangeSets | Objects |
|---|---|---|
| `001-create-geo-tables.yaml` | 2 | `regions`, `districts` |
| `002-seed-uzbekistan-geo.yaml` | 1 | Geo seed data (SQL) |
| `003-create-identity-tables.yaml` | 5 | `roles`, `users`, `user_roles`, `refresh_tokens`, `provider_applications` |
| `004-seed-identity-roles.yaml` | 1 | Role seed |
| `005-create-veterinary-tables.yaml` | 2 | `veterinarian_profiles` + indexes |
| `006-create-pharmacy-branches.yaml` | 2 | `pharmacy_branches` + indexes |
| `007-create-livestock-tables.yaml` | 4 | listings, photos, photo-order unique constraint/index |
| `008-create-moderation-actions.yaml` | 2 | table + immutable audit trigger/function |
| `009-refresh-token-family-expiry-and-login-throttles.yaml` | 1 | `family_expires_at` backfill + `login_throttles` |

All changesets are additive; no historical changeset was modified in this phase. Checksums are computed by the installed Liquibase version.

### 3.2 Fresh PostgreSQL 16 migration

Every integration test context starts on a disposable `postgres:16-alpine` container and runs the whole master changelog before Hibernate validation. All migration-specific tests passed:

| Test class | Tests | Result |
|---|---|---|
| `GeoReferenceMigrationIntegrationTest` | 2 | PASS |
| `LivestockMigrationIntegrationTest` | 7 | PASS |
| `ModerationMigrationIntegrationTest` | 6 | PASS |
| `PharmacyMigrationIntegrationTest` | 6 | PASS |
| `VeterinaryMigrationIntegrationTest` | 9 | PASS |
| `ModerationMigrationRollbackTest` | 1 | PASS |
| `ApplicationContextIntegrationTest` | 2 | PASS |

Total: **33 migration/context tests, 0 failures** in one Gradle run (42 s).

### 3.3 Upgrade path

`ModerationMigrationRollbackTest` applies the full changelog, rolls back the two newest changesets (009 and 008), asserts that `login_throttles` and `refresh_tokens.family_expires_at` are gone while earlier schema is intact, then re-applies them. That proves the 008→009 upgrade and 009→008 downgrade on a real PostgreSQL 16 database.

A checksum-compatibility check against a **pre-existing** database created by Liquibase 4 could not be performed: no such database is available locally and production databases must not be touched. No changeset was edited, so a checksum mismatch is not expected, but this remains a staging-validation item (§11).

### 3.4 Rollback

- 005–008 have explicit rollbacks (DROP table/index/trigger/function).
- 009 has an explicit reverse-order rollback: drop `login_throttles`, drop index, drop NOT NULL, drop column. The backfill `UPDATE` needs no inverse because the column is dropped last.
- 001–004 (foundational schema and seed data) have no explicit rollback. This is pre-existing and acceptable for a fresh-install path, but a full down-migration to an empty database is not supported by the changelog.

### 3.5 Liquibase 5 findings

No Liquibase 5 regression was observed: YAML parsing, `sql` changes, `defaultValueComputed`, `addNotNullConstraint`, indexes and rollback all execute successfully. No changelog or checksum was modified.

---

## 4. Integration and regression coverage

All tests use Testcontainers PostgreSQL 16 (`postgres:16-alpine`) and the real Spring context; PostgreSQL behaviour is not simulated with H2.

| Requirement | Existing/new coverage |
|---|---|
| Fresh migration | Every `AbstractPostgresIntegrationTest` context + migration suites |
| Schema integrity after migration | `hibernate.ddl-auto: validate` at context startup |
| Repository CRUD | `LivestockPersistenceIntegrationTest`, API/moderation suites |
| Transaction rollback | `AdminProviderApplicationAuditRollbackIntegrationTest`, `AdminUserModerationAuditRollbackIntegrationTest`, `PharmacyLivestockAuditRollbackIntegrationTest`, `UnifiedModerationAuditRollbackIntegrationTest` |
| Concurrent update / locking | `RefreshTokenConcurrencyIntegrationTest`, `C53LogoutFamilyRevocationIntegrationTest` |
| Pagination and sorting | Livestock/veterinary/pharmacy/admin API suites; `LivestockSortTest`, `LivestockListingPageTest` |
| Entity relationships | Location and identity suites (User↔Role, District→Region) |
| Foreign keys / unique constraints | Migration suites + API duplicate/invalid-location tests |
| Timestamp/timezone | API responses and `timestamptz` round-trips in the suites above |
| Liquibase rollback | `ModerationMigrationRollbackTest` (009 + 008) |

---

## 5. N+1 and query performance

### 5.1 Measurement method

New `LivestockQueryCountIntegrationTest` enables `hibernate.generate_statistics=true` and reads Hibernate's real `Statistics.getPrepareStatementCount()` around one `GET /api/v1/my/livestock?size=50` request. The owner endpoint maps listings through the same `preload()` path as the public and moderation pages. A unique owner isolates the data.

### 5.2 Measured result

```
N+1 measurement (owner page, Hibernate Statistics):
2 listings = 6 statements
6 listings = 6 statements
```

The statement count is constant as the number of listings triples. The test asserts `sixListings <= twoListings + 1` and `sixListings <= 10`.

### 5.3 What was found and fixed

Before the change, every mapped listing issued one photo query, and the public page additionally issued two location queries per listing. By code-path inspection that is `3N` extra statements for a public page (not a measured pre-fix number; the pre-fix tree was no longer runnable once the fix landed). The measured post-fix path is constant.

Fix in `LivestockListingService.preload(...)`:

1. **Photos:** one `findByListingIds(listingIds)` query, grouped by listing id in Java (new port/adapter/Spring Data method).
2. **Region names:** one `findAllRegions()` query into a map.
3. **District names:** districts are fetched once per distinct region on the page (bounded by the 14 Uzbek regions, not by the number of listings).

Single-item mappings reuse the same path, so no separate mapping logic can drift.

### 5.4 Modules checked

| Module | Result |
|---|---|
| Livestock catalog / owner / moderation | N+1 found and fixed; measured constant statement count |
| Veterinary catalog | Flat aggregate, no associations → content + count queries only |
| Pharmacy catalog | Flat aggregate, no associations → content + count queries only |
| Admin dashboard | Aggregate `count*` queries, constant number per request |
| Admin user directory | `searchIds` + `@EntityGraph` batch + count, no per-row user load |
| Provider application queue | Batched applicant loading via `findAllWithRolesByIds` |

No other N+1 was confirmed, so nothing else was changed.

---

## 6. Hibernate/Liquibase compatibility with the rest of the stack

- Spring Boot 4.2.0 / Spring Framework 7.1.0 / Hibernate 7.4.15 / Liquibase 5.0.4 / PostgreSQL 16 all coexist on the runtime classpath without version overrides in `backend/build.gradle`.
- `bootJar` succeeds: `vetconnect-backend-0.1.0-SNAPSHOT.jar` (66 MB).
- No dependency was added or removed in this phase.

---

## 7. F-1 filter registration result

**Fixed for the two filters that were actually double-registered.**

Re-reading the code corrected the C5.6.3 description: only `JwtAuthenticationFilter` and `CookieAuthCsrfFilter` implement `SecurityFilterContributor` and are added to the security chain. `RateLimitFilter` does **not** implement it; it is a servlet filter only, ordered `HIGHEST_PRECEDENCE + 10`, which is what makes rate limiting run before authentication.

New `IdentityFilterRegistrationConfig` registers `FilterRegistrationBean` for the JWT and CSRF filters with `setEnabled(false)`, so each executes only inside the Spring Security chain. The chain position is unchanged (`addFilterBefore(..., UsernamePasswordAuthenticationFilter)`), and no filter order was altered.

New `FilterRegistrationIntegrationTest` asserts:

- `jwtAuthenticationFilter` → no servlet registration
- `cookieAuthCsrfFilter` → no servlet registration
- `rateLimitFilter` → registered on `/*` (intentional)
- `springSecurityFilterChain` → registered

Existing CSRF, CORS, auth lifecycle, RBAC and rate-limit tests all still pass, proving the filters still run exactly once.

---

## 8. Rate-limit test flake result

**Fixed in tests only; production semantics unchanged.**

Root cause (from C5.6.3): `InMemoryRateLimiter` uses epoch-aligned fixed windows. A burst that straddles a one-minute boundary starts a new window and the last request is allowed instead of throttled.

Change:

- `InMemoryRateLimiter(Clock)` is now public (it already existed as a package-private test seam); the production no-argument constructor still uses `Clock.systemUTC()`.
- `RateLimitIntegrationTest` and `RateLimitRegistrationRefreshIntegrationTest` import a `@TestConfiguration` that supplies a `@Primary` limiter backed by `Clock.fixed(2026-01-01T00:00:00Z)` — an epoch-aligned instant. Every request in a test now shares one window, so the result no longer depends on wall-clock timing.

Both classes pass, including repeated runs.

---

## 9. Changed files

**Modified (9):**

- `backend/src/main/java/com/vetconnect/livestock/application/LivestockListingService.java`
- `backend/src/main/java/com/vetconnect/livestock/domain/LivestockPhotoRepository.java`
- `backend/src/main/java/com/vetconnect/livestock/infrastructure/persistence/LivestockPhotoRepositoryAdapter.java`
- `backend/src/main/java/com/vetconnect/livestock/infrastructure/persistence/SpringDataLivestockPhotoRepository.java`
- `backend/src/main/java/com/vetconnect/shared/ratelimit/InMemoryRateLimiter.java`
- `backend/src/test/java/com/vetconnect/integration/RateLimitIntegrationTest.java`
- `backend/src/test/java/com/vetconnect/integration/RateLimitRegistrationRefreshIntegrationTest.java`
- `backend/src/test/java/com/vetconnect/livestock/application/LivestockListingServiceTest.java`
- `backend/src/test/java/com/vetconnect/livestock/infrastructure/storage/LivestockPhotoOrphanCleanupTest.java`

**New (3 tests/config):**

- `backend/src/main/java/com/vetconnect/identity/infrastructure/security/IdentityFilterRegistrationConfig.java`
- `backend/src/test/java/com/vetconnect/integration/FilterRegistrationIntegrationTest.java`
- `backend/src/test/java/com/vetconnect/integration/LivestockQueryCountIntegrationTest.java`

**Docs:** this report. Concurrent workstream files (`PHASE_C5_6_3...`, `PHASE_C5_6_5...`) were not modified by this phase.

No file was staged or committed. `git diff --check` exits 0.

---

## 10. Test results

Commands were run from `backend/` with `--no-daemon --max-workers=1`, one Gradle build at a time.

| Step | Result |
|---|---|
| `./gradlew compileJava compileTestJava` | PASS |
| Targeted new/changed tests (filter registration, rate limit ×2, query count, livestock unit/fake) | PASS (1 m 15 s) |
| Migration/context suites (33 tests) | PASS (42 s) |
| `./gradlew cleanTest test` (full suite) | **PASS** (4 m 36 s) |
| `./gradlew bootJar` | PASS |
| OSV scan | PASS (exit 0) |
| `git diff --check` | PASS (exit 0) |

**Final full-suite counts:**

| Metric | Value |
|---|---|
| Test classes | **77** |
| Tests | **522** |
| Failures | **0** |
| Errors | **0** |
| Skipped | **0** |

Baseline was 520 tests (C5.6.3). Two tests were added (`FilterRegistrationIntegrationTest`, `LivestockQueryCountIntegrationTest`): 520 + 2 = 522. No test was deleted, disabled, skipped or weakened.

---

## 11. OSV scan result

Coordinates: **108** production artifacts, **157** test artifacts.

```
=== PRODUCTION DEPENDENCIES ===
No known advisories.

=== DEVELOPMENT / TEST DEPENDENCIES (non-blocking) ===
No known advisories.

SCA GATE PASSED: no unsuppressed CRITICAL/HIGH production advisories.
```

Exit code **0**. No advisory was suppressed; `scripts/security/osv-suppressions.txt` remains empty.

---

## 12. Remaining risks, limitations and next steps

1. **Checksum compatibility with an existing Liquibase 4 database was not tested.** No changeset was edited, but a staging upgrade against a copy of the real schema should be run before deployment.
2. **No optimistic locking.** No entity has `@Version`; concurrent owner edits are last-write-wins. Auth and moderation paths are protected by pessimistic/advisory locks, but high-contention owner edits are not.
3. **`User.roles` is EAGER.** It is batched where lists are loaded, but every single-user load still fetches roles. Changing it to LAZY would be a behavioural change and was not done.
4. **Hibernate JSON mapping depends on Jackson 2 brought by `jjwt-jackson`.** If jjwt's JSON backend is ever replaced, `ModerationActionJpaEntity.metadata` needs an explicit JSON format mapper.
5. **Rate limiting is per instance** and uses fixed windows; a multi-instance deployment multiplies the effective limit (edge limiting still required).
6. **Refresh-token cleanup is disabled by default** (`REFRESH_CLEANUP_ENABLED=false`).
7. **Full down-migration is not supported** for 001–004 (no rollback blocks); 005–009 roll back cleanly.
8. **No production deployment, TLS, load or DAST evidence.** All database evidence is disposable Testcontainers PostgreSQL 16.
9. **Concurrent workstreams share the working tree**, so any build can be disturbed by another Gradle run; the final green run was made in a quiet window.

**Verdict: COMPLETE WITH LIMITATIONS.** The Hibernate 7.4.15 and Liquibase 5.0.4 combination is verified on PostgreSQL 16: fresh migration, schema validation, rollback/reapply of 009, repository and locking behaviour, the documented N+1 fix, F-1, the rate-limit flake, 522/522 tests, `bootJar` and a clean OSV gate. The remaining items are environmental or pre-existing design limitations, not regressions.
