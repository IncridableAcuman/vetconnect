# M06.6A — Backend E2E Hardening Audit

Date: 2026-12-11
Scope: backend only (integration/E2E hardening). No new features, no frontend,
no migrations, no deployment changes.
Final status: **COMPLETE**

## 1. Initial repository state

| Item | Value |
|---|---|
| Branch / HEAD | `main` @ `1c30953` ("milestone 6.03") |
| Pre-existing working-tree change | `docs/audit/M06_5_ACTIVITY_LOG_AUDIT.md` (+136 lines) — preserved, never reverted |
| Pre-existing baseline | 49 suites, **387 tests, 0 failures, 0 errors, 0 skipped** (verified with `./gradlew cleanTest test`) |
| Safety rules | No `reset/checkout/clean/stash`, nothing staged or committed, no `.env` change, development database untouched, Gradle suites run sequentially |

During the work a parallel process also touched `frontend/package.json`,
`frontend/package-lock.json` and added `docker-compose.e2e.yml`. Those are not
part of this backend milestone and were left untouched.

## 2. Phase 0 — existing coverage audit

The pre-existing suite already covered per-module happy paths, authorization,
ownership/IDOR, validation, state transitions and most transaction/audit paths:

| Area | Existing coverage (verified) |
|---|---|
| Identity | `IdentityAuthIntegrationTest` (13): register/login/refresh rotation + reuse family revocation/logout/CSRF/blocked user/provider-application approval role grant |
| Provider applications | `AdminProviderApplicationIntegrationTest` (8), `AdminProviderApplicationAuditRollbackIntegrationTest` |
| Veterinary | `VeterinaryApiIntegrationTest` (11) + domain/service units |
| Pharmacy | `PharmacyApiIntegrationTest` (11) + domain/service units |
| Livestock | `LivestockApiIntegrationTest` (23) incl. photo ordering/primary/max-5/413/visibility, `LivestockPersistenceIntegrationTest` |
| Admin dashboard | `AdminDashboardIntegrationTest`, `AdminDashboardM06StatsIntegrationTest` |
| Admin user management | `AdminUserModerationIntegrationTest` (19) incl. concurrency, lock timeout, rollback, token revocation |
| Unified moderation | `ModerationAuditIntegrationTest`, `UnifiedModerationAuditRollbackIntegrationTest`, `AdminUserModerationAuditRollbackIntegrationTest` |
| Activity log | `AdminActivityLogIntegrationTest` (9) |
| Shared security | Identity suite + `GlobalExceptionHandlerTest` |
| File storage | Livestock API photo tests + `LocalLivestockPhotoStorageAdapterTest`, `LivestockPhotoOrphanCleanupTest`, `LivestockPhotoContentValidatorTest` |

Gaps identified were almost entirely cross-module: cross-module block/restore
narrative, exactly-once moderation audit + invalid transitions over HTTP for
vet/pharmacy/livestock, domain self-review for vet/pharmacy, audit rollback for
pharmacy/livestock, HTTP-level token security, photo empty-file / MIME-mismatch /
traversal / real-filesystem cleanup / admin preview, cross-module input
validation/error shape, and module-independence assertions.

## 3. Business journeys verified

| Journey | Status |
|---|---|
| A — Identity | Covered by existing suite + new token-security tests (HttpOnly/Path/SameSite cookie, expired/tampered/garbage/refresh-as-bearer/unknown-subject → 401) |
| B — Provider application | Existing suite: submit → admin list/detail → approve grants PROVIDER (USER retained) → audit; repeat approve 409; reject reason required; self-review 403; re-application after rejection |
| C — Veterinary | Existing lifecycle + new audit exactly-once, invalid transition, self-review |
| D — Pharmacy | Existing lifecycle + new audit exactly-once, invalid transition, self-review, audit rollback |
| E — Livestock | Existing lifecycle/photos/visibility + new audit exactly-once, audit rollback, cross-module restore rules |
| F — Admin user moderation | Existing suite (block revokes sessions, hides content, unblock restores, self/other-admin guards, audit, concurrency) + new cross-module block/restore |
| G — Activity log | Existing suite + new sort-by-action/targetType and page/size clamping; no mutation endpoint (405) |

## 4. Cross-module invariant results

| Invariant | Result | Covering test |
|---|---|---|
| PROVIDER role does not auto-approve vet/pharmacy profiles | PASS | `CrossModuleIndependenceE2ETest` |
| Provider-application approval and profile approval are separate | PASS | `CrossModuleIndependenceE2ETest` |
| Blocked owner's public content is hidden | PASS | `CrossModuleBlockingE2ETest` |
| Unblock does not restore REJECTED/SOLD/PENDING/DELETED content | PASS | `CrossModuleBlockingE2ETest` |
| Admin audit write is atomic with the business transaction | PASS | `PharmacyLivestockAuditRollbackIntegrationTest` + existing rollback suites |
| Client-supplied owner/reviewer IDs are not trusted | PASS | Existing per-module suites + self-review tests |
| No secrets in API responses or audit metadata | PASS | `AuthTokenSecurityE2ETest`, activity-log sanitization suite |
| No unauthorized tenant/owner access | PASS | Existing IDOR suites + photo access matrix |

## 5. New/extended tests (32 new tests; 41 in the nine touched classes)

| File | Tests | Focus |
|---|---:|---|
| `integration/AuthTokenSecurityE2ETest` | 5 | Cookie attributes, no secret leakage, expired/tampered/garbage/refresh-as-bearer/unknown-subject tokens, registration validation |
| `integration/CrossModuleModerationAuditE2ETest` | 4 | Exactly-one audit for vet/pharmacy/livestock approve+reject, invalid transitions, self-review |
| `integration/CrossModuleBlockingE2ETest` | 1 | Block hides all modules incl. photo; unblock restores only eligible content |
| `integration/CrossModuleIndependenceE2ETest` | 2 | Provider approval vs module moderation independence; plain USER livestock approval |
| `integration/PhotoStorageSecurityE2ETest` | 5 | Empty file 422, declared-MIME mismatch 415, traversal filename discarded, guest/other/admin photo access, binary cleanup on metadata failure (real filesystem snapshot) |
| `integration/PharmacyLivestockAuditRollbackIntegrationTest` | 4 | Audit-port failure rolls back pharmacy/livestock approve+reject |
| `integration/CrossModuleInputValidationE2ETest` | 7 | Malformed UUID, invalid enum/status filters, pagination clamping, sort fallback, oversized input without side effects, no stack-trace leakage |
| `integration/AdminActivityLogIntegrationTest` (extended) | +2 | Sort by `action`/`targetType`; negative page / zero size clamping |
| `moderation/application/ActivityLogQueryServiceTest` (unit) | 2 | Unknown-actor fallback (FK-unreachable E2E) and known actor resolution |

Test isolation: one Testcontainers PostgreSQL 16 container per Gradle run,
random phone numbers/UUID titles, target-scoped audit assertions, storage keys
are server-generated UUIDs, and the cleanup test snapshots the storage tree
around the forced failure instead of deleting anything.

## 6. Production defects found and fixed

**None.** No production code was changed. Initial failures of the new tests
were contract mismatches in the new test code (error envelope nesting,
livestock create field names, 201 statuses, endpoint paths) and were corrected
against the source contracts without weakening assertions.

## 7. Provider-application invalid-transition contract (409 vs 422)

`docs/API_DESIGN.md` states that reviewing an application twice returns
`409 INVALID_STATE_TRANSITION`. The implementation returns `409 CONFLICT`
(verified by `AdminProviderApplicationIntegrationTest`). **No mismatch and no
documentation change required.** Module moderation (vet/pharmacy/livestock)
uses `422` for invalid transitions, which is separately documented and
asserted.

## 8. Commands and exact results

All backend commands from `backend/`, sequential, with `cleanTest`:

```
./gradlew cleanTest test \
  --tests '...AuthTokenSecurityE2ETest' \
  --tests '...CrossModuleModerationAuditE2ETest' \
  --tests '...CrossModuleBlockingE2ETest' \
  --tests '...CrossModuleIndependenceE2ETest' \
  --tests '...PhotoStorageSecurityE2ETest' \
  --tests '...PharmacyLivestockAuditRollbackIntegrationTest' \
  --tests '...CrossModuleInputValidationE2ETest' \
  --tests '...AdminActivityLogIntegrationTest' \
  --tests '...ActivityLogQueryServiceTest'
# → BUILD SUCCESSFUL, 41 tests, 41 passed, 0 failed, 0 skipped

./gradlew cleanTest test --tests '...ModularArchitectureTest'
# → BUILD SUCCESSFUL, 5 tests, 5 passed

./gradlew cleanTest test
# → BUILD SUCCESSFUL in 3m 22s
```

## 9. Final backend test summary vs baseline

| Run | Suites | Tests | Passed | Failed | Errors | Skipped |
|---|---:|---:|---:|---:|---:|---:|
| Baseline (before M06.6A) | 49 | 387 | 387 | 0 | 0 | 0 |
| **Final (after M06.6A)** | **57** | **419** | **419** | **0** | **0** | **0** |

`git diff --check` → exit 0 (clean).

## 10. Remaining risks and limitations

- Unknown-actor fallback is unit-tested only; it is unreachable over HTTP
  because `moderation_actions.moderator_id` is `ON DELETE RESTRICT`.
- `Secure` cookie attribute is environment-driven (`false` in the test profile)
  and therefore not asserted.
- Absolute refresh-token expiry is not time-travelled in HTTP tests; access-token
  expiry is covered.
- A rejected veterinary profile is not re-narrated in the block/unblock test;
  its non-restoration follows from the same APPROVED-only public predicate and
  is covered by the veterinary lifecycle suite.
- Concurrent block/unblock is covered by the pre-existing admin moderation
  suite and was not duplicated.
- Documented contract variances (per-module error codes; public sort fallback
  vs admin sort rejection) are pinned by tests as-is; harmonising them is a
  product decision.
- Tests share one container/database per JVM run by design; isolation relies on
  unique fixtures and target-scoped assertions.

## 11. Acceptance

**COMPLETE** — all critical backend business journeys and cross-module
invariants have passing integration coverage, the full backend suite is green
(419/419, 0 skipped), architecture tests pass, and `git diff --check` is clean.
Remaining items are documented non-critical nuances.

---

## 12. Addendum 2026-12-12 — current repository state (reconciliation)

The initial repository state recorded in §1 says HEAD `main @ 1c30953`. Verified current HEAD is `a5d7e62` (`m6.5`). Nothing is staged; no commits were created by the later phases.

The test counts in §9 (baseline 387, final 419, 0 skipped) remain the historically correct values for the time of this report; they were not re-run. The working tree since then contains uncommitted changes from later phases (M06.4.1, Phase A, Phase B, Phase C1, and the M06.6B frontend E2E files). Backend production source files have since been modified by Phase C1 (identity auth/refresh/CSRF hardening, `application*.yml`, and new `ProductionConfigurationGuard` and ratelimit classes); the backend production files recorded as untouched in the original report remain untouched for the M06.6A phase itself.
