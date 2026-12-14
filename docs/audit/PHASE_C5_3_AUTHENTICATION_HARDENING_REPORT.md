# VetConnect — Phase C5.3 Authentication Hardening Report

- **Date:** 2026-12-13
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`, HEAD `552df46` ("c6")
- **Scope:** Authentication hardening only (logout family revocation, account-level login throttling, absolute session lifetime, refresh-token cleanup). No dependency upgrade, no Spring Boot 4 migration, no production deployment, no commit/push.
- **Verdict:** **COMPLETE WITH LIMITATIONS** (see §12/§15)

> **Parallel-workstream note.** Another agent worked in the same working tree during this phase. Its changes were preserved (advisory-lock redesign, cleanup `SKIP LOCKED`, `application.yml` config block, `AuthHardeningIntegrationTest`, logout test helper, frontend `apiClient` tests). Three defects introduced in that stream were corrected here: a `@ConfigurationProperties` constructor-binding regression, a stale-entity race in the refresh probe, and a non-rollbackable migration 009. Its earlier partial report draft (14:28) is preserved and reconciled in §16; this document supersedes it.

---

## 1. Preflight Git state

At the start of the phase:

| Check | Result |
|---|---|
| `git branch --show-current` | `main` |
| `git log -5 --oneline` | `552df46 c6`, `9a80d99 c3 complated`, `a5d7e62 m6.5`, `1c30953 milestone 6.03`, `535d9bf auth page refactored` |
| `git status --short` | clean |
| `git diff --stat` / `git diff --cached --stat` | empty |
| `git diff --check` | exit 0 |

The C5.3 implementation was already partly committed in `552df46` ("c6") but **did not compile**: `AuthService.issueSession` called the 5-argument `RefreshToken.issue` while the only overload took 6 arguments, and the initial family never received an absolute expiry. The unit tests were also stale against the new constructor/signatures. This was fixed first (see §3).

No `reset`, `checkout`, `restore`, `stash` or `clean` was used; nothing was staged or committed; `.env` was never read.

## 2. Prior security findings addressed

From `PHASE_C4_1_AUDIT_RECONCILIATION.md` §6 / §13:

| Finding | Prior risk | C5.3 response |
|---|---|---|
| Logout revokes only the presented token; logout/refresh race can leave a descendant alive (C4-004) | P1 | Whole-family revocation under a per-user lock, with concurrency tests (§3) |
| No account-level brute-force protection; only per-IP limits (C4-003) | P1 | Progressive account throttle in PostgreSQL (§4) |
| No refresh-token purge and no absolute session cap (C4-005) | P1 | `family_expires_at` + batched cleanup (§5, §6) |

## 3. Logout family revocation

**Implementation** (`AuthService.logout`):

1. Blank/missing token → no-op (`204` contract unchanged).
2. Look up the presented token by hash; unknown or already-revoked tokens are a no-op (idempotent).
3. Take a transaction-scoped PostgreSQL advisory lock keyed by `user_id` (`pg_advisory_xact_lock(hashtextextended(user_id::text, 0))`).
4. Bulk-revoke every still-active token of that token's `family_id` (`UPDATE ... SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL`).

The same per-user advisory lock is taken by `refresh` **before** row locks, so refresh, reuse handling, logout and blocked-account revocation all serialize in one order. Logout never touches other families and never touches another user's tokens. Other sessions of the same user remain usable.

**Stale-entity defect corrected:** the refresh path first read the token as an entity to learn its owner, then ran `SELECT ... FOR UPDATE`. Hibernate returned the already-managed (stale) entity, so concurrent refreshes could all observe `revokedAt = null` and mint multiple descendants (observed: 4 successes out of 5). The probe is now a scalar projection (`findUserIdByTokenHash`) that does not populate the persistence context; the locking query then reads committed state.

**Tests** (`C53LogoutFamilyRevocationIntegrationTest`, 7, all pass):

- whole-family revocation with a 2-token family; independent family of the same user survives;
- repeated logout + unknown-token logout are idempotent;
- logout without a cookie is a no-op (`204`);
- logout of user A does not affect user B;
- parallel refresh + logout: no 5xx, no active descendant survives;
- parallel double logout: both `204`, no active token;
- 5-way logout burst: no 5xx, all `204`.

The pre-existing `RefreshTokenConcurrencyIntegrationTest` and `RefreshTokenLifecycleE2ETest` also pass.

## 4. Account login throttling

**Design:** `LoginThrottlingService` + `AccountLoginThrottle` entity + PostgreSQL `login_throttles` table, keyed by `SHA-256(normalized phone)`. The raw identifier and the password are never stored or logged. Each operation runs in `REQUIRES_NEW` so a failure is recorded even when the authentication transaction rolls back, and a success clears state independently. Concurrent first failures converge via `INSERT ... ON CONFLICT DO NOTHING`, then a row lock serializes increments.

**Policy** (configurable in `application.yml`, all overridable by environment):

| Setting | Default | Env |
|---|---|---|
| `max-failures` | 5 | `LOGIN_THROTTLE_MAX_FAILURES` |
| `window` | 15 min | `LOGIN_THROTTLE_WINDOW` |
| `escalation-window` | 24 h | `LOGIN_THROTTLE_ESCALATION_WINDOW` |
| `first-lock-duration` | 5 min | `LOGIN_THROTTLE_FIRST_LOCK` |
| `second-lock-duration` | 15 min | `LOGIN_THROTTLE_SECOND_LOCK` |
| `subsequent-lock-duration` | 60 min | `LOGIN_THROTTLE_SUBSEQUENT_LOCK` |

Rationale: 5 failures in 15 minutes is generous for a human and expensive for a password guesser (BCrypt cost 12). Locks escalate 5 m → 15 m → 60 m cap and decay after 24 h without a lockout, so there is **no permanent account lock** and an attacker cannot turn the throttle into a denial-of-service. Attempts during an active lock neither extend the lock nor increment the counter. A successful login deletes the row and resets the counter. The per-IP `RateLimitFilter` (10 auth requests/min default, `429` + `Retry-After`) is unchanged and still applies first.

**Anti-enumeration:** unknown accounts, wrong passwords and locked accounts all return the same `401 INVALID_CREDENTIALS` body and pay the same BCrypt cost.

**Tests:**

- `AccountLoginThrottleTest` (domain, 4): lock threshold, no extension during lock, 5/15/60-minute escalation, window reset, escalation decay.
- `C53AccountLoginThrottlingIntegrationTest` (PostgreSQL, 5): five failures lock the account and the correct password is still rejected during cooldown; cooldown expiry restores login; successful login resets the counter; unknown vs existing accounts are indistinguishable (including when locked); five concurrent failures produce exactly one lockout with atomic counting.

## 5. Absolute session lifetime

- `refresh_tokens.family_expires_at` is set at login/registration to `now + JWT_ABSOLUTE_REFRESH_TTL` (default 30 days).
- The first token's sliding `expires_at` is capped by the family deadline; every rotation inherits `family_expires_at` unchanged and caps its own expiry at it (`AuthService.refresh`).
- A refresh past the family deadline revokes the family and is rejected. Replaying a token from an expired family cannot revive it.
- The refresh cookie's `Max-Age` is derived from the token's server-side expiry (`RefreshCookieFactory`), and `HttpOnly`, `SameSite`, `Secure` (profile-dependent) and the CSRF contract are unchanged.
- `JWT_ABSOLUTE_REFRESH_TTL` is the new configuration knob.

Tests (`C53SessionLifetimeAndCleanupIntegrationTest`, 5): rotation preserves the family deadline; absolute expiry rejects refresh and revokes the family; cleanup only deletes dead families and is idempotent; revoked ancestors of a live family are retained; cleanup concurrent with refresh leaves the session usable.

## 6. Cleanup mechanism

`RefreshTokenCleanupService` deletes tokens of **dead** families only (`family_expires_at < now - retention-grace`) in short per-batch transactions (`DELETE ... LIMIT :batch`, `FOR UPDATE SKIP LOCKED`). Properties: `retention-grace` (7 d), `batch-size` (500), `interval` (24 h), `initial-delay` (10 min). `RefreshTokenCleanupScheduler` is **disabled by default** (`REFRESH_CLEANUP_ENABLED=false`) and swallows/logs runtime failures so it can never break authentication. Active families are never touched, so reuse detection for live sessions is preserved. The operation is idempotent (second run deletes 0) and has an index on `family_expires_at`.

The scheduler was **not enabled** in this phase; the batch/concurrency safety is proven by the integration tests before any operator enables it.

## 7. Liquibase migration 009

`009-refresh-token-family-expiry-and-login-throttles.yaml`:

- adds `refresh_tokens.family_expires_at` (`timestamptz`), backfills `created_at + 30 days`, sets `NOT NULL`;
- creates `idx_refresh_tokens_family_expires_at`;
- creates `login_throttles` (`account_key` PK, counters, lock timestamps);
- **explicit rollback** added (drop throttle table, index, not-null constraint, column). Without it, Liquibase reported `No inverse to RawSQLChange` and the existing `ModerationMigrationRollbackTest` failed.
- `ModerationMigrationRollbackTest` was updated to roll back the two newest change sets and assert that 009's artifacts disappear and reappear on re-apply. It passes.

**Checksum caveat:** adding the explicit rollback changes 009's checksum. Any environment where 009 was already applied must run `liquibase clearChecksums` (or add a `validCheckSum`) before the next migrate. This is documented as a limitation (§12); no production deployment was performed.

No existing pre-C5.3 migration (001–008) was modified.

## 8. Concurrency test results

Real PostgreSQL 16 via Testcontainers, barrier-synchronized requests:

| Scenario | Result |
|---|---|
| Refresh + logout, same token | No 5xx; family fully revoked |
| Two parallel logouts | Both `204`; no active token |
| 5 parallel logouts | No 5xx; all `204`; no active token |
| Refresh rotation + family revocation | Existing 5-way burst: exactly 1 rotation, 4 reuse rejections, no 5xx |
| Multi-token family logout | All active descendants revoked |
| Two independent families | Only the logged-out family revoked |
| Repeated refresh/logout | Idempotent |
| 5 concurrent login failures | Exactly one lockout, `failed_attempts` reset, no 5xx |
| Cleanup concurrent with refresh | Refresh succeeds; only the dead family deleted |

Lock order is consistent: per-user advisory lock → row locks. No deadlock or 5xx was observed.

## 9. Backend full-suite result

Run in an isolated copy of the backend tree at `/tmp/opencode/c53-full` to avoid concurrent-Gradle XML contention (the same contention C4 documented):

```
classes=73  tests=503  failures=0  errors=0  skipped=0
BUILD SUCCESSFUL in 3m 53s
```

Baseline before C5.3 was 68 classes / 471 tests; the increase is the C5.3 test classes. `git diff --check` on the final tree: exit 0.

## 10. Frontend full-suite result

```
Test Files  52 passed (52)
     Tests  355 passed (355)
```

## 11. Typecheck / build result

- `npm run typecheck` → exit 0.
- `npm run build` → success. Main chunk `756.24 kB` (gzip `207.72 kB`), still above the 500 kB warning threshold (pre-existing, out of C5.3 scope).

## 12. Open security risks / limitations

1. **009 checksum change** requires `clearChecksums` where 009 already ran (see §7).
2. **Cleanup scheduler is disabled by default**; an operator must enable it after reviewing this proof.
3. **Account throttle is per-identifier**, not per-IP-pair; a distributed attacker spreading guesses across many accounts is still bounded by the per-IP limiter, which is per-instance. Shared/edge limiting remains a Public-Production item.
4. **Advisory-lock key** is a 64-bit hash of the user id; a collision would only over-serialize two unrelated users, never corrupt state.
5. **The IP limiter is per backend instance** and uses epoch-aligned fixed windows (pre-existing C4 finding), unchanged here.
6. **C5.1 dependency advisories** (2 CRITICAL Spring WebMVC with no 6.2.x fix) are out of scope and unchanged.
7. No production deployment, monitoring or load test was performed; concurrency evidence is Testcontainers-scale (5–7 parallel requests).

## 13. Changed files

Production:
- `backend/src/main/java/com/vetconnect/identity/application/AuthService.java`
- `backend/src/main/java/com/vetconnect/identity/domain/RefreshToken.java`
- `backend/src/main/java/com/vetconnect/identity/domain/RefreshTokenRepository.java`
- `backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/RefreshTokenRepositoryAdapter.java`
- `backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/SpringDataRefreshTokenRepository.java`
- `backend/src/main/resources/application.yml`
- `backend/src/main/resources/db/changelog/changes/009-refresh-token-family-expiry-and-login-throttles.yaml`

Tests:
- `backend/src/test/java/com/vetconnect/identity/application/AuthServiceTest.java`
- `backend/src/test/java/com/vetconnect/identity/application/JwtServiceTest.java`
- `backend/src/test/java/com/vetconnect/identity/support/IdentityTestFixtures.java`
- `backend/src/test/java/com/vetconnect/integration/IdentityApiTestSupport.java`
- `backend/src/test/java/com/vetconnect/integration/ModerationMigrationRollbackTest.java`
- `backend/src/test/java/com/vetconnect/shared/config/ProductionConfigurationGuardTest.java`
- `backend/src/test/java/com/vetconnect/shared/ratelimit/RateLimitFilterTest.java`
- `frontend/src/shared/api/apiClient.test.ts`
- new: `backend/src/test/java/com/vetconnect/identity/domain/AccountLoginThrottleTest.java`
- new: `backend/src/test/java/com/vetconnect/integration/AuthHardeningIntegrationTest.java`
- new: `backend/src/test/java/com/vetconnect/integration/C53AccountLoginThrottlingIntegrationTest.java`
- new: `backend/src/test/java/com/vetconnect/integration/C53LogoutFamilyRevocationIntegrationTest.java`
- new: `backend/src/test/java/com/vetconnect/integration/C53SessionLifetimeAndCleanupIntegrationTest.java`

Docs:
- `docs/audit/PHASE_C5_3_AUTHENTICATION_HARDENING_REPORT.md` (this file)
- `docs/audit/PHASE_C5_2_2_BACKUP_FINALIZATION_REPORT.md` (parallel workstream, not authored here)

## 14. Git final state

- Branch `main`, HEAD `552df46`, **nothing staged**, **nothing committed**.
- 16 tracked files modified, 6 untracked files (5 test classes + this report).
- `git diff --check`: **exit 0**.

## 15. Verdict

**COMPLETE WITH LIMITATIONS**

All three C5.3 objectives are implemented, regression-tested against real PostgreSQL, and green in the full backend (503/503) and frontend (355/355) suites. The limitations are operational: a migration-checksum step for already-migrated databases, the cleanup scheduler being opt-in, and the absence of production-scale load/monitoring evidence.

## 16. Reconciliation of the earlier parallel draft

The earlier draft (14:28) stated: *"C5.3-focused integration tests pass. Full backend suite: 503 tests, 1 failure unrelated (ModerationMigrationRollbackTest liquibase raw SQL rollback), not auth-related."*

- The 503-test count is confirmed by this phase's isolated full run.
- The single failure was **not** unrelated: migration 009's raw-SQL change had no inverse. It was fixed by adding an explicit rollback and updating the rollback test; the full suite is now **503/503 with 0 failures**.
- The draft's verdict ("COMPLETE WITH LIMITATIONS") is retained.
