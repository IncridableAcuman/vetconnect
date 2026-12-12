# VetConnect — M06.6 Backend E2E Testing Report

**Milestone:** M06.6 Backend E2E (integration between existing modules)
**Scope:** Backend only. No new product features, no frontend/browser E2E, no deployment changes, no new dependencies, no production-code changes.
**Date:** 2026-12-11
**Final status:** **COMPLETE** — all critical backend E2E acceptance criteria are satisfied (see §12). Minor non-critical nuances are listed in §10–§11 and do not block acceptance.

---

## 1. Initial repository state

| Item | Value |
|---|---|
| Branch / HEAD | `main` @ `e9a1132` ("M06.5 Activity Log Admin API & Frontend Integration") |
| Working tree at start | 1 pre-existing uncommitted modification: `docs/audit/M06_5_ACTIVITY_LOG_AUDIT.md` (+136 lines, M06.5 addendum by another agent). **Preserved untouched** throughout this milestone. |
| Safety rules honoured | No `git reset/checkout/clean/stash`, nothing staged or committed, no `.env` changes, development database untouched. |
| Baseline (before any M06.6 change) | `./gradlew cleanTest test` → **BUILD SUCCESSFUL, 387 tests / 49 classes, 0 failures, 0 errors, 0 skipped** (2m 36s). Fresh Testcontainers PostgreSQL + full Liquibase chain from an empty database succeeded. |

### Existing test infrastructure (Stage 2 verification)

- **Harness:** `AbstractPostgresIntegrationTest` — one static PostgreSQL 17 Testcontainer (`ryuk` disabled) shared by all integration classes in the JVM, `@SpringBootTest(webEnvironment = RANDOM_PORT)` + `@ActiveProfiles("test")`, `@ServiceConnection` datasource.
- **Test profile:** `application-test.yml` — Hikari pool capped (max 5 / min-idle 0), Liquibase `test` context, JWT secret/issuer test-only, refresh cookie `secure=false`, `SameSite=Lax`, path `/api/v1/auth`, photo orphan sweeper disabled.
- **HTTP:** real servlet container via `TestRestTemplate` (no MockMvc shortcuts); real security filter chain, real JPA repositories, real Liquibase migrations.
- **Storage:** `livestock.storage-root` defaults to `${java.io.tmpdir}/vetconnect-livestock-photos`; tests never touch developer uploads (see §7).
- **Fixtures:** `IdentityApiTestSupport` (`register`/`login`/`refresh`/`bearer`/random Uzbek phone numbers); role grants seeded via JDBC `user_roles` inserts followed by a fresh login (the established pattern in the pre-existing suites).
- No infrastructure changes were necessary; no new dependencies were introduced (JJWT was already on the compile/runtime classpath and is used only to craft expired/unknown-subject tokens with the test-profile secret).

## 2. Existing integration test inventory (before M06.6)

22 integration classes, 165 `@Test` methods, plus unit/domain/architecture suites (387 tests total at baseline).

| Class | @Test | Area |
|---|---:|---|
| `LivestockApiIntegrationTest` | 23 | Listing lifecycle, photos, visibility, filters, moderation |
| `AdminUserModerationIntegrationTest` | 19 | Block/unblock, session revocation, audit, rollback paths |
| `IdentityAuthIntegrationTest` | 13 | Register/login/refresh rotation/reuse/logout, provider approval role grant |
| `VeterinaryApiIntegrationTest` | 11 | Vet profile lifecycle + sensitive-edit reapproval |
| `PharmacyApiIntegrationTest` | 11 | Branch lifecycle + sensitive-edit reapproval |
| `AdminActivityLogIntegrationTest` | 9 | Activity log reads/filters/sanitization (11 after M06.6) |
| `LivestockPersistenceIntegrationTest` | 10 | Persistence adapter behaviour |
| `AdminUserReadApiIntegrationTest` | 9 | Admin user directory |
| `AdminProviderApplicationIntegrationTest` | 8 | Provider applications admin workflow |
| Migration suites (`Veterinary/Pharmacy/Livestock/Moderation/GeoReference`) | 31 | Schema/Liquibase contracts |
| `ModerationAuditIntegrationTest` | 6 | Provider-approval audit exactly-once |
| `AdminDashboardIntegrationTest` + `AdminDashboardM06StatsIntegrationTest` | 9 | Dashboard aggregates |
| Audit-rollback suites (provider-app / user-moderation / unified-vet) | 3 | Transaction rollback on audit failure |
| `ApplicationContextIntegrationTest` | 2 | Context load |

**Inventory conclusion:** per-module workflows were already well covered. The gaps were almost entirely **cross-module**: (a) blocking/restore across all modules in one flow, (b) moderation audit exactly-once + invalid-transition behaviour for vet/pharmacy/livestock over HTTP, (c) domain self-review for vet/pharmacy, (d) audit rollback for pharmacy & livestock, (e) expired/invalid/unknown-subject access tokens at HTTP level, (f) photo empty-file / declared-MIME-mismatch / traversal-filename / E2E binary cleanup / admin-preview access, (g) cross-module input validation and error-shape guarantees, (h) module-independence assertions.

## 3. Workflow coverage matrix (spec §4–§6)

Legend: **EX** = covered by pre-existing suite, **NEW** = added in M06.6, **EX+NEW** = both.

| Spec | Workflow | Coverage |
|---|---|---|
| §4A.1–2 | Register USER; duplicate phone rejected | EX (`IdentityAuthIntegrationTest`) |
| §4A.3–4 | Login valid / invalid credentials | EX |
| §4A.5–6 | No-token 401 / valid-token 200 on protected endpoints | EX |
| §4A.7–9 | Refresh, rotation, reuse detection (family revocation) | EX |
| §4A.10–11 | Logout revokes session; refresh after logout fails; cookie cleared | EX |
| §4A.12 | Blocked users cannot operate | EX + NEW (cross-module) |
| §4A | JWT validation, HttpOnly cookie attributes, no secret leakage in bodies | **NEW** (`AuthTokenSecurityE2ETest`) |
| §4A/§5 | Expired token, tampered/garbage token, refresh-token-as-bearer, signed token for unknown user → 401 | **NEW** |
| §4B.1–12 | Provider application submit→list→detail→approve (USER retained + PROVIDER granted)→audit, repeat approve 409, reject-reason required, reject→approve forbidden, re-application after rejection, self-review 403, audit-failure rollback | EX (`AdminProviderApplication*`, `ModerationAuditIntegrationTest`, `IdentityAuthIntegrationTest`) |
| §4C.1–12 | Vet profile create PENDING→hidden→queue→approve→public; update→reapproval; reject+resubmit; cross-owner 404; moderation audit events | EX lifecycle; audit exactly-once + self-review **NEW** |
| §4D.1–12 | Pharmacy branch equivalent incl. invalid region/district, cross-owner 404 | EX lifecycle; audit exactly-once + self-review **NEW** |
| §4E.1–20 | Livestock full lifecycle incl. photos, reorder/primary/delete, max-5, visibility, SOLD contract, filters, deleted-listing rules | EX (`LivestockApiIntegrationTest`, 23 tests); audit exactly-once **NEW** |
| §4F | Photo security (see §4 below) | EX core + **NEW** gaps |
| §4G.1–15 | Admin users: pagination/search/filters/detail, block (session revocation, content suspension), unblock, self/other-admin block guards, non-admin 403, exactly-one audit, failed-action rollback | EX; **cross-module block/restore NEW** |
| §4H | Unified moderation via separate domain APIs; queues/details/approve/reject/invalid transitions/non-admin/self-review/audit/rollback | EX per-module + **NEW** audit-exactly-once, self-review (vet/pharmacy), pharmacy+livestock rollback |
| §4I.1–14 | Activity log filters (actor/action/target type/target ID/date), pagination, sort whitelist (createdAt), metadata sanitization, actor display, unknown-actor fallback, non-admin 403, no mutation endpoints, append-only | EX + **NEW** (action/targetType sort ordering, negative-page clamp, unknown-actor unit test) |
| §5 IDOR/authz | USER/PROVIDER cannot access ADMIN APIs; cross-owner modification 404; owner identity from principal (client ids ignored); reviewer = principal | EX per-module + NEW cross-owner photo/self-review |
| §5 Input validation | Malformed UUID, invalid enum/status filters, pagination, sorts, oversized text, invalid region/district, invalid date range, missing/invalid fields | EX per-module + **NEW** (`CrossModuleInputValidationE2ETest`) |
| §5 Error shape | No stack traces/framework leakage in 400/401/403/404/409 bodies | **NEW** explicit assertions |
| §6.1–2 | Provider approval grants expected role; PROVIDER required for provider ops | EX |
| §6.3–5 | Independence: app approval ≁ module moderation; vet ≁ pharmacy; livestock ≁ provider status | **NEW** (`CrossModuleIndependenceE2ETest`) |
| §6.6–7 | Blocking affects all modules; unblock restores only eligible content | **NEW** (`CrossModuleBlockingE2ETest`) |
| §6.8–9 | Every moderation action auditable exactly once; audit failure rolls back | EX (provider-app/user/vet) + **NEW** (pharmacy/livestock exactly-once + rollback) |
| §6.10 | Public endpoints never expose pending/rejected/blocked/deleted | EX per-module + NEW cross-module |

## 4. New test classes and scenarios (32 new tests)

8 new files (419 − 387 = 32 new tests; no production code touched):

| File | Tests | Scenarios |
|---|---:|---|
| `integration/AuthTokenSecurityE2ETest` | 5 | HttpOnly/`Path=/api/v1/auth`/`SameSite=Lax` cookie on register/login/refresh; no password/hash/refresh-token in any body; expired JWT (crafted with test secret) → 401; garbage + signature-tampered + refresh-as-bearer → 401; validly-signed token for unknown user → 401; weak password / invalid phone / oversized first name → 400 |
| `integration/CrossModuleModerationAuditE2ETest` | 4 | Vet/pharmacy/livestock approve+reject each write **exactly one** audit row (actor, target type, previous→new status in metadata, reject reason persisted); repeated approve → 422 `INVALID_STATE_TRANSITION` with no new audit row; approve-after-reject → 422; blank reject reason → 400 with zero audit rows; ADMIN-owner self-review (approve vet, approve+reject pharmacy) → 403 with status unchanged and zero audit rows |
| `integration/CrossModuleBlockingE2ETest` | 1 | Full-flow block narrative: approved vet + pharmacy + livestock (+photo) public → admin block → all hidden (incl. guest photo bytes 404), login 403, existing access token 403 `ACCOUNT_BLOCKED`, refresh 401, exactly one `BLOCK_USER` audit → admin unblock → approved content restored, REJECTED pharmacy / SOLD / PENDING / deleted livestock **not** restored, exactly one `UNBLOCK_USER`, owner can log in again |
| `integration/CrossModuleIndependenceE2ETest` | 2 | Provider approval grants USER+PROVIDER but creates/approves no vet profile or branch; vet rejection keeps PROVIDER role and leaves pharmacy PENDING; pharmacy approval publishes branch while vet stays rejected. Plain USER (zero provider applications) gets listing approved/public with roles unchanged (`[USER]` only) |
| `integration/PhotoStorageSecurityE2ETest` | 5 | Empty file → 422 `INVALID_PHOTO`; valid PNG signature declared as JPEG → 415 (declared MIME never trusted); filename `../../evil.png` discarded — DB `storage_key` matches `livestock/{listingId}/{uuid}.png`, file exists inside storage root, URL contains no traversal/original name; guest upload → 401; other USER reading pending photo → 404; ADMIN moderator preview → 200 `private` cache + `nosniff`; metadata-save failure (repository spy at the DB boundary) → 500, zero photo rows, **filesystem snapshot unchanged** (no orphan binary) |
| `integration/PharmacyLivestockAuditRollbackIntegrationTest` | 4 | Audit-port failure rolls back pharmacy approve & reject and livestock approve & reject: HTTP 500 `INTERNAL_SERVER_ERROR` (no stack trace), DB status stays PENDING, `reviewed_by`/`rejection_reason` remain null, zero audit rows |
| `integration/CrossModuleInputValidationE2ETest` | 7 | Malformed UUIDs → 400 across vet/pharmacy/livestock/photo paths; invalid moderation `status=BOGUS` → 400; invalid enum filters (`livestockType`, `gender`, `regionId`) → 400; public pagination clamped (`page=-1&size=0`→0/1, `size=10000`→50); unsupported public sorts fall back to whitelisted default (200); oversized listing title (161) and block reason (2001) → 400 with zero side effects/audit; error bodies for 401/403/404/400/409 contain no stack traces, `java.lang.`, Spring class names or `Exception` |
| `integration/AdminActivityLogIntegrationTest` (extended) | +2 | Sort by `action` asc/desc and `targetType` asc/desc is applied (whitelisted fields added in M06.5 but previously untested); negative `page` clamped to 0, `size=0` clamped to 1 |
| `moderation/application/ActivityLogQueryServiceTest` (unit) | 2 | Unknown-actor fallback renders `Noma'lum` with empty last name; known actor resolves display name. Unit-level because the FK makes the branch unreachable E2E (§10) |

Existing per-module lifecycle/photo/auth suites were **not** duplicated; new tests target only the gaps listed in §2.

## 5. Bugs discovered and fixes

**No production defects were found. No production code was modified.** Every initial failure of the new tests (19 in round 1, 5 in round 2) was root-caused to a wrong assumption in the *new test code* about an existing, documented contract — confirmed against source before correcting the test (assertions were corrected to the real contract, never deleted or weakened):

1. **Error envelope nesting:** error codes live at `error.code` in `ApiErrorResponse`, not top-level `code`. Tests now extract `error.code` (same shape the pre-existing suites use).
2. **Livestock create payload:** fields are `price` + `contactPhone` (not `priceAmount`/`phone`); there is no `status` field on create — status changes use `PATCH /my/livestock/{id}/status` with `{"listingStatus": ...}`, and the owner DTO exposes `listingStatus` (not `status`).
3. **201 contracts:** register and provider-application submit return `201 CREATED`.
4. **Per-module error-code variance (documented, unchanged):** invalid moderation-queue `status` → vet queue `INVALID_PARAMETER`, pharmacy queue `VALIDATION_ERROR` (both HTTP 400). Tests assert each module's actual code; harmonisation would be a product change and is out of scope for a test-only milestone.
5. **Sort contract variance (documented, unchanged):** public directory sorts (vet/pharmacy/livestock) whitelist-with-fallback → unknown field yields 200 with default ordering; admin queues/activity-log reject unknown sorts with 400. Both behaviours are now pinned by tests.
6. **Endpoint paths:** provider-application submit is `POST /api/v1/users/me/provider-applications`; admin review base is `/api/v1/admin/identity/provider-applications`.

Because no defect was confirmed in production code, there was nothing to fix under spec §8 Stage 5 ("fix only confirmed defects"). §5.4/§5.5 are recorded here as contract observations for the product backlog, not as defects.

## 6. Security checks performed

- **Authentication:** register/duplicate-phone/login valid+invalid/no-token 401/valid-token access/refresh rotation+reuse-family-revocation/logout+cookie-clear/blocked-account (pre-existing suite) **plus** expired, tampered-signature, garbage, refresh-as-bearer and unknown-subject tokens (new).
- **Cookie/CSRF:** refresh cookie asserted `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth` on register/login/refresh (new); refresh-requires-custom-header CSRF defence asserted by pre-existing suite; bearer APIs are CSRF-exempt by design. `Secure` attribute is environment-driven (`false` in test profile) so it is not asserted here.
- **Authorization/IDOR:** USER & PROVIDER vs ADMIN endpoints (pre-existing per module); cross-owner read/write → 404 (pre-existing + new photo cases); client-supplied owner ids never honoured — principal-derived ownership (pre-existing, e.g. evil-owner listing test); reviewer identity taken from principal (pre-existing + new self-review cases).
- **Blocking:** block revokes refresh family, existing access tokens immediately 403 via per-request DB status re-read, content hidden in all modules, unblock restores only eligible content (new cross-module).
- **Photo/storage:** signature-over-MIME validation, declared-type mismatch 415, empty 422, oversized 413 (pre-existing), max-5 (pre-existing), UUID storage keys with root containment, traversal filenames discarded, `nosniff` + private/public cache rules, guest/other-user/admin access matrix (new + pre-existing).
- **Audit integrity:** exactly-one audit row per successful moderation/block action; zero rows for failed/repeated/self-review attempts; audit failure rolls back the business transaction in all five modules (provider-app, user, vet pre-existing; pharmacy, livestock new); metadata sanitization and append-only activity log (pre-existing).
- **Error hygiene:** no stack traces, framework class names or `Exception` leakage in 400/401/403/404/409 responses (new explicit checks); no passwords/hashes/refresh tokens in any auth response body (new).

## 7. Database and file-storage isolation strategy

- **Database:** dedicated PostgreSQL 17 Testcontainer started once per test JVM (`AbstractPostgresIntegrationTest`); every Gradle run gets a fresh container and Liquibase migrates from empty (also asserted directly by the migration suites). The development database and its fixtures are never touched. All tests use random Uzbek phone numbers / UUID-titled resources, so classes are order-independent on the shared schema; audit assertions always scope by freshly generated target ids.
- **File storage:** tests run against the test-profile storage root under `${java.io.tmpdir}/vetconnect-livestock-photos` (never developer uploads). Storage keys are server-generated UUIDs, so binaries from different tests cannot collide. The orphan-cleanup test snapshot-diffs the storage tree around the forced failure instead of deleting anything. Temp files written by tests persist only under the OS temp dir of the test JVM (same behaviour as the pre-existing photo suites); no repository paths are written.
- **Determinism:** no wall-clock sleeps; tokens crafted with explicit issued-at/expiry instants; fixed reference regions/districts read from migrated geo data by `ORDER BY code LIMIT 1`.

## 8. Exact commands executed

```bash
git status --short; git diff --stat; git log --oneline -10   # initial audit
# Baseline (Stage 2), backend/:
./gradlew cleanTest test --console=plain                    # 387 passed, 0 failed
./gradlew testClasses --console=plain                       # compile checks during development
# New M06.6 classes only (9 classes, 41 tests), three rounds:
./gradlew cleanTest test --tests "...AuthTokenSecurityE2ETest" --tests "...CrossModuleModerationAuditE2ETest" \
  --tests "...CrossModuleBlockingE2ETest" --tests "...CrossModuleIndependenceE2ETest" \
  --tests "...PhotoStorageSecurityE2ETest" --tests "...PharmacyLivestockAuditRollbackIntegrationTest" \
  --tests "...CrossModuleInputValidationE2ETest" --tests "...AdminActivityLogIntegrationTest" \
  --tests "...ActivityLogQueryServiceTest"
#   round 1: 41 tests, 19 failed (new-test contract mismatches, §5)
#   round 2: 41 tests, 5 failed (same category, root-caused per §5)
#   round 3: BUILD SUCCESSFUL (41/41)
# Full regression (Stage 5), sequentially, single run:
./gradlew cleanTest test --console=plain                    # BUILD SUCCESSFUL in 3m
```

## 9. Passed / failed / skipped counts

| Run | Tests | Passed | Failed | Errors | Skipped |
|---|---:|---:|---:|---:|---:|
| Baseline (pre-M06.6) | 387 | 387 | 0 | 0 | 0 |
| M06.6 new/extended classes (round 3) | 41 | 41 | 0 | 0 | 0 |
| **Full suite (final)** | **419** | **419** | **0** | **0** | **0** |

Final suite: 57 test classes. New tests contribute 32 (28 in 7 new integration classes + 2 activity-log additions + 2 unit). Resource-intensive suites were executed sequentially in single Gradle invocations only.

## 10. Remaining coverage gaps (non-critical nuances)

1. **Unknown-actor fallback (activity log):** unreachable end-to-end because `moderation_actions.moderator_id` is `ON DELETE RESTRICT` — an actor cannot be deleted while audit rows reference them. Covered by a focused unit test instead (§4); all reachable paths remain E2E.
2. **`Secure` cookie attribute:** `false` in the test profile by design; `HttpOnly`/`SameSite`/`Path` asserted. Production `Secure` behaviour depends on deployment env config (out of scope).
3. **Expired refresh token:** rotation/reuse/blocked-refresh paths are E2E-covered; absolute expiry of a refresh token is not time-travelled in HTTP tests (would require a short-TTL context). Token `exp` enforcement itself is proven for access tokens.
4. **Rejected veterinary profile inside the block/unblock narrative:** the cross-module test proves REJECTED pharmacy + PENDING/SOLD/deleted livestock are not restored; a rejected vet profile's non-restoration follows from the same `APPROVED`-only public predicate and its rejected-state hiddenness is lifecycle-covered. Not re-narrated end-to-end.
5. **Concurrent block/unblock racing:** covered by the pre-existing `AdminUserModerationIntegrationTest` locking tests; not duplicated.
6. **Contract variances documented in §5.4–§5.5** (per-module error codes, public-sort fallback vs admin-sort rejection) are pinned by tests as-is; unifying them is a product decision outside this milestone.

## 11. Known limitations

- Audit-rollback tests stub only the `AdminAuditPort` boundary (`@MockitoBean`, existing pattern) — every other layer (HTTP, security, services, JPA, PostgreSQL, Liquibase) is real. The photo-cleanup test similarly spies only `LivestockPhotoRepository.save` to simulate a DB failure while asserting on the **real filesystem**.
- The unknown-actor unit test mocks repository/actor ports solely because the branch is FK-unreachable (§10.1); no other new test mocks repositories or services.
- Tests share one container/database per JVM run (by design); isolation is by unique fixtures + target-scoped assertions, mirroring the pre-existing suites.
- This milestone does not re-verify frontend behaviour, browser E2E, or deployment configuration (explicitly out of scope).

## 12. Final acceptance decision

**COMPLETE.**

Against spec §9: all critical business workflows have integration coverage (§3); critical cross-module interactions are verified (blocking §6.6/6.7, independence §6.3–6.5, audit exactly-once + rollback §6.8/6.9, public-exposure §6.10); authentication/authorization, photo storage/security and audit consistency are tested end-to-end (§4, §6); data is isolated and deterministic (§7); fresh-database Liquibase migration succeeds on every run; the **full backend suite passes 419/419 with 0 failures/errors/skips** (§9); no unresolved security regression exists — no production defects were found, and the only changes in the working tree are the new tests, two added activity-log tests, and this report (the pre-existing M06.5 doc modification is untouched). Remaining items in §10–§11 are documented non-critical nuances, not acceptance blockers. Coverage is not claimed to be 100%: the gaps above are explicitly enumerated.

### Working-tree footprint of M06.6 (unstaged, uncommitted per instructions)

New: `AuthTokenSecurityE2ETest`, `CrossModuleBlockingE2ETest`, `CrossModuleIndependenceE2ETest`, `CrossModuleInputValidationE2ETest`, `CrossModuleModerationAuditE2ETest`, `PhotoStorageSecurityE2ETest`, `PharmacyLivestockAuditRollbackIntegrationTest`, `ActivityLogQueryServiceTest` (8 test files), +43 lines in `AdminActivityLogIntegrationTest`, + this report. Production code: **0 files changed**.

---

## 13. Addendum 2026-12-12 — current repository state (reconciliation)

The initial repository state recorded in §1 says HEAD `main @ e9a1132`. Verified current HEAD is `a5d7e62` (`m6.5`). Nothing is staged; no commits were created by the later phases.

The test counts (§9: baseline 387, final 419, 0 skipped) remain the historically correct values for the time of this report; they were not re-run. The working tree since then contains uncommitted changes from later phases (M06.4.1, Phase A, Phase B, Phase C1, and the M06.6B frontend E2E files). Backend production source files have since been modified by Phase C1 (identity auth/refresh/CSRF hardening, `application*.yml`, and new `ProductionConfigurationGuard` and ratelimit classes); the backend production files recorded as untouched in the original report remain untouched for the M06.6A phase itself.
