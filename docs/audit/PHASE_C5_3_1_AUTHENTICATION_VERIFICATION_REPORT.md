# VetConnect — Phase C5.3.1 Independent Authentication Hardening Verification

- **Date:** 2026-12-14
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `552df46` ("c6")
- **Scope:** Independent verification of the C5.3 authentication hardening and the single failing backend test. No new feature phase, no dependency upgrade, no deployment, no staging or committing.
- **Verdict:** **PASS WITH LIMITATIONS** (see §9)

> Nothing was reset, checked out, stashed, cleaned or overwritten. Nothing was staged or committed. `.env` was never read or printed.

---

## 1. Initial repository state

`git status --short` at the start (16 modified tracked files + 6 untracked files, all preserved):

| Tracked modifications | Untracked |
|---|---|
| `identity/application/AuthService.java` | `identity/domain/AccountLoginThrottleTest.java` |
| `identity/domain/RefreshToken.java` | `integration/AuthHardeningIntegrationTest.java` |
| `identity/domain/RefreshTokenRepository.java` | `integration/C53AccountLoginThrottlingIntegrationTest.java` |
| `identity/infrastructure/persistence/RefreshTokenRepositoryAdapter.java` | `integration/C53LogoutFamilyRevocationIntegrationTest.java` |
| `identity/infrastructure/persistence/SpringDataRefreshTokenRepository.java` | `integration/C53SessionLifetimeAndCleanupIntegrationTest.java` |
| `resources/application.yml` | `docs/audit/PHASE_C5_3_AUTHENTICATION_HARDENING_REPORT.md` |
| `db/changelog/changes/009-refresh-token-family-expiry-and-login-throttles.yaml` | |
| `identity/application/AuthServiceTest.java`, `JwtServiceTest.java`, `support/IdentityTestFixtures.java` | |
| `integration/IdentityApiTestSupport.java`, `integration/ModerationMigrationRollbackTest.java` | |
| `shared/config/ProductionConfigurationGuardTest.java`, `shared/ratelimit/RateLimitFilterTest.java` | |
| `docs/audit/PHASE_C5_2_2_BACKUP_FINALIZATION_REPORT.md` (parallel stream) | |
| `frontend/src/shared/api/apiClient.test.ts` (parallel stream) | |

- `git diff --stat`: 16 files changed, 227 insertions(+), 215 deletions(−).
- `git diff --check`: exit 0.
- Toolchain present: Gradle 8.10.2 / JDK 21.0.13, Docker 29.1.5, Liquibase 4.31.1 (Spring Boot-managed).

---

## 2. C5.3 implementation verification matrix

| Area | Claim to verify | Evidence (file → method / constraint) | Test | Result |
|---|---|---|---|---|
| Logout family revocation | Logout revokes the whole family, not just the presented token | `AuthService.logout` → `lockUser(userId)` then `revokeFamily(familyId, now)`; `SpringDataRefreshTokenRepository.revokeFamily` = `UPDATE ... WHERE family_id=? AND revoked_at IS NULL` | `C53LogoutFamilyRevocationIntegrationTest` (7), `AuthHardeningIntegrationTest` logout tests | PASS |
| Logout/refresh serialization | Both use the same advisory→row lock order | `AuthService.refresh` → `findUserIdByTokenHash` (scalar) → `lockUser` → `findByTokenHashForUpdate`; `AuthService.logout` → `findByTokenHash` → `lockUser` → bulk revoke | concurrent refresh/logout + double logout + 5-way burst tests | PASS |
| Independent families | Other sessions/user unaffected | `revokeFamily` is scoped by `family_id`; advisory lock is per user | `logoutRevokesWholeFamilyButLeavesOtherSessionsActive`, `logoutDoesNotAffectAnotherUser` | PASS |
| Stale-entity race | Refresh must not mint two descendants from a stale first-level cache | `RefreshTokenRepository.findUserIdByTokenHash` is a JPQL scalar projection, so the later `FOR UPDATE` loads committed state | existing `RefreshTokenConcurrencyIntegrationTest`, C5.3 concurrency tests | PASS |
| Account throttling atomicity | Concurrent failures cannot bypass the limit | `LoginThrottlingService.recordFailure` (`REQUIRES_NEW`) → `insertIfAbsent` (`INSERT ... ON CONFLICT DO NOTHING`) → `findByAccountKeyForUpdate` (`PESSIMISTIC_WRITE`) → `AccountLoginThrottle.recordFailure` | `concurrentFailuresAreCountedAtomically` (5 threads → exactly 1 lockout, `failed_attempts=0`) | PASS |
| Cross-instance state | Shared through PostgreSQL | `login_throttles` table, PK `account_key` = SHA-256 hex (64); no in-memory state in `LoginThrottlingService` | `C53AccountLoginThrottlingIntegrationTest` | PASS |
| Anti-enumeration | Existence cannot be inferred | `AuthService.login`: locked, unknown and wrong-password paths all pay one BCrypt check and throw `INVALID_CREDENTIALS` | `unknownAndExistingAccountsAreIndistinguishable` | PASS |
| No permanent lockout | Locks escalate then decay | `AccountLoginThrottle.recordFailure`: 5 m → 15 m → 60 m cap, escalation memory decays after 24 h, failures during a lock are ignored | `AccountLoginThrottleTest` (4) | PASS |
| Absolute session lifetime | Rotation never extends the family deadline | `AuthService.issueSession` sets `familyExpiresAt = now + absoluteRefreshTtl` and caps `expiresAt`; `AuthService.refresh` inherits `current.getFamilyExpiresAt()` and caps the replacement | `rotationPreservesFamilyAbsoluteExpiry`, `rotationInheritsFamilyExpiryAndAnExpiredFamilyCannotRefresh` | PASS |
| Expired family cannot refresh | Refresh past the deadline revokes the family | `AuthService.refresh`: `isExpired` → revoke token; `isFamilyExpired` → `revokeFamily` + `INVALID_REFRESH_TOKEN` | `absoluteExpiryRejectsRefreshAndRevokesFamily` | PASS |
| Cleanup only removes dead families | Live sessions preserved, reuse detection intact | `SpringDataRefreshTokenRepository.deleteExpiredFamilies`: `family_expires_at < :cutoff ... FOR UPDATE SKIP LOCKED`; `RefreshTokenCleanupService` batches via `TransactionTemplate` | `cleanupDeletesOnlyDeadFamiliesAndIsIdempotent`, `cleanupKeepsRevokedAncestorsOfLiveFamilies`, `cleanupConcurrentWithRefreshKeepsActiveSessionUsable` | PASS |
| Migration / index | Column, index and throttle table are correct | `009-...yaml`: `family_expires_at timestamptz NOT NULL`, `idx_refresh_tokens_family_expires_at`, `login_throttles` (PK `account_key`), explicit `rollback` | `ModerationMigrationRollbackTest` | PASS |

---

## 3. Logout / refresh concurrency findings

- **Lock order is consistent**: per-user PostgreSQL transaction advisory lock (`pg_advisory_xact_lock(hashtextextended(user_id::text, 0))`, `SpringDataRefreshTokenRepository.lockUser`) is always taken before any token row lock or bulk revoke. `refresh`, reuse handling, `logout` and blocked-account revocation all follow it.
- **No surviving descendant**: a logout that wins the advisory lock bulk-revokes the family; a refresh that wins rotates first, and the following logout revokes the new descendant because the bulk update is family-scoped. A refresh that arrives after logout sees the committed `revoked_at` and is handled as reuse.
- **No deadlock / 5xx observed**: 2-way refresh+logout, 2-way double logout, 5-way logout burst and 5-way mixed burst all completed without server errors.
- **Independent families**: a second login family of the same user and another user's family remain active (asserted from `refresh_tokens`).
- **Note (not a defect):** the advisory key is per *user*, so unrelated families of one user serialize. This is over-serialization only, never incorrect state.

## 4. Account throttle findings

- Counters are persisted in PostgreSQL and incremented under a row lock, so parallel failures converge on one lockout (verified: 5 concurrent wrong passwords → `consecutive_lockouts=1`, `failed_attempts=0`).
- Policy defaults (`application.yml`): 5 failures / 15 min window, 5 m → 15 m → 60 m escalating locks, 24 h escalation decay. A success deletes the row.
- Unknown, existing-wrong-password and locked accounts all return the same `401 INVALID_CREDENTIALS` body and pay one BCrypt verification.
- **Residual (bounded) DoS:** an attacker who knows an identifier can deliberately lock it for up to 60 minutes. This is inherent to account lockout; it is capped, decays, and never permanent. A distributed attack across many accounts is still bounded only by the per-IP limiter, which is per instance.

## 5. Absolute session lifetime and cleanup findings

- `family_expires_at` is set once at family creation (`issueSession`) and inherited unchanged by every rotation; a replacement's own `expires_at` is capped at the family deadline. The refresh cookie `Max-Age` derives from the server-side expiry (`RefreshCookieFactory`), so it also shrinks near the absolute deadline (asserted ≤ 60 s when 60 s remain).
- Refresh past the family deadline revokes the family; replaying any ancestor afterwards cannot revive it.
- Cleanup deletes only families already past `family_expires_at + retention-grace`, in short `DELETE ... LIMIT` transactions with `FOR UPDATE SKIP LOCKED`. It is idempotent (second run returns 0), keeps revoked ancestors of live families (reuse detection), and does not disturb a concurrent refresh.
- Scheduler is disabled by default (`REFRESH_CLEANUP_ENABLED=false`).

---

## 6. Liquibase failure root cause

**Symptom:** `liquibase.exception.RollbackImpossibleException: No inverse to liquibase.change.core.RawSQLChange created`.

| Question | Finding |
|---|---|
| Existed before C5.3? | **No.** The newest changeSet before C5.3 was `008`, which already had an explicit `rollback`. `009` was added in `552df46` (C5.3). |
| Could C5.3 cause it indirectly? | **Directly.** Appending `009` to `db.changelog-master.yaml` meant the test's `liquibase.rollback(1, null)` now targeted `009` instead of `008`. |
| Which changeSet? | `009-refresh-token-family-expiry-and-login-throttles`, the `<sql>` backfill `UPDATE refresh_tokens SET family_expires_at = created_at + INTERVAL '30 days' WHERE family_expires_at IS NULL`. |
| Did the test wrongly assume auto-reversal? | The test did not target `009` deliberately; it assumed "one changeSet = 008". `RawSQLChange` has no automatic inverse, so rolling back `009` was impossible without an explicit rollback. |
| Correct fix location? | **Both** the migration (explicit `rollback`) and the test (target the two newest changeSets and assert `009` artifacts). The test was not disabled and its original `008` assertions were kept. |

**Current state (verified):** `009` declares an explicit `rollback` (`dropTable login_throttles` → `dropIndex` → `dropNotNullConstraint` → `dropColumn`), and `ModerationMigrationRollbackTest` rolls back 2 changeSets and asserts `login_throttles` and `refresh_tokens.family_expires_at` disappear and reappear. Liquibase 4.31.1 executes explicit rollback changes in declaration order (`ChangeSet.rollback` iterates `rollback.getChanges()`), so the order above is safe.

**Correction to the C5.3 report:** §7/§12.1 state that adding the rollback changes `009`'s checksum and requires `clearChecksums`. In Liquibase 4.31.1 `ChangeSet.generateCheckSum` hashes only `getChanges()` and SQL visitors, **not** `rollback` changes. The forward changeSet is unchanged, so its checksum is unchanged and no `clearChecksums` step is needed.

---

## 7. Minimal repair performed

- The substantive repair (explicit `009` rollback + rollback-test update) was already present in the working tree and was **independently verified**, not re-authored here.
- One narrow cleanup was made: `ModerationMigrationRollbackTest.functionExists` had its body on the `throws Exception {` line. It was split onto its own line (whitespace only, no assertion or logic change) and the test was re-run.

## 8. Exact verification commands and results

Run sequentially; no concurrent Gradle test processes.

| # | Command (from `backend/`) | Result |
|---|---|---|
| 1 | `./gradlew cleanTest test --tests 'com.vetconnect.integration.ModerationMigrationRollbackTest' --max-workers=1` (baseline, run first) | **PASS** — 1 test, 0 failures, 0 errors, 0 skipped; exit 0 |
| 2 | `./gradlew cleanTest test --tests '...AccountLoginThrottleTest' --tests '...AuthServiceTest' --tests '...C53LogoutFamilyRevocationIntegrationTest' --tests '...C53AccountLoginThrottlingIntegrationTest' --tests '...C53SessionLifetimeAndCleanupIntegrationTest' --tests '...AuthHardeningIntegrationTest' --max-workers=1` | **PASS** — 45 tests / 6 classes, 0 failures: AuthServiceTest 13, AccountLoginThrottleTest 4, AuthHardeningIntegrationTest 11, C53AccountLoginThrottling 5, C53LogoutFamilyRevocation 7, C53SessionLifetimeAndCleanup 5; exit 0 |
| 3 | `./gradlew cleanTest test --max-workers=1` (full backend) | **PASS** — 73 classes, **503 tests, 0 failures, 0 errors, 0 skipped**; `BUILD SUCCESSFUL in 4m 9s`; exit 0 |
| 4 | `./gradlew cleanTest test --tests 'com.vetconnect.architecture.ModularArchitectureTest' --max-workers=1` | **PASS** — 5 tests, 0 failures, 0 errors, 0 skipped; exit 0 |
| 5 | `./gradlew cleanTest test --tests 'com.vetconnect.integration.ModerationMigrationRollbackTest' --max-workers=1` (after whitespace fix) | **PASS** — 1 test, 0 failures; exit 0 |
| 6 | `git diff --check` | exit 0 |

All commands completed; none timed out and every result above is from an executed run (the first rollback invocation was cached `UP-TO-DATE` and was discarded, then re-run with `cleanTest`).

---

## 9. Remaining risks and final verdict

1. **Bounded account-lockout DoS** (up to 60 min per identifier) — inherent, capped, non-permanent.
2. **Per-IP limiter is per instance**, so distributed attacks across accounts rely on the account throttle plus edge limiting (a Public-Production item).
3. **Cleanup scheduler is opt-in** (`REFRESH_CLEANUP_ENABLED=false`); concurrency safety is proven only by tests.
4. **Concurrency evidence is Testcontainers-scale** (2–7 parallel requests); no production load test was performed.
5. The rollback test rolls back by *count* (2), coupled to changelog ordering; a future changeSet inserted between would require updating it.
6. The C5.3 report's `009` checksum caveat is inaccurate (see §6); no action is required.
7. C5.1 dependency advisories and the frontend bundle-size warning are out of scope and unchanged.

**Final verdict: PASS WITH LIMITATIONS.** All three C5.3 objectives were independently verified against the implementation and real-PostgreSQL tests, the previously failing `ModerationMigrationRollbackTest` now passes, and the full backend suite is 503/503 with 0 failures. The limitations are operational (opt-in cleanup, bounded lockout DoS, per-instance IP limiting, no production-scale evidence), not code-correctness defects.

---

## 10. Final repository state

- Branch `main`, HEAD `552df46`; nothing staged, nothing committed.
- 16 tracked files modified, 6 untracked files (5 test classes + the C5.3 report); the C5.3.1 report is the only new file added by this task.
- `git diff --check`: **exit 0**.
