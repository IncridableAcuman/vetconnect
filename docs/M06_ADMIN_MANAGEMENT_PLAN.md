# M06 — Admin Management & Moderation: Architecture, API, Database & Frontend Plan

> **Status: PLANNING REVIEWED. No implementation started.**
> Approved for review; M06.0 may start only after this document is accepted.
>
> Related: `docs/M05_2_CHECKPOINT_H.md`, `docs/API_DESIGN.md` §4.2.1/§4.6,
> `docs/DATABASE_DESIGN.md` §4.1/§4.6, `docs/SECURITY.md` §3/§5,
> `docs/ARCHITECTURE_DECISIONS.md`, `docs/DEVELOPMENT_ROADMAP.md`.

---

## 1. Purpose and scope

M06 turns the existing per-module admin screens into a coherent admin
management surface and finally implements the `Moderation` module that has been
a placeholder since M01:

1. **Admin dashboard** with real statistics (no fabricated numbers).
2. **User management**: list, search, filter, detail, block/unblock, audit.
3. **Provider applications**: admin list/detail/approve/reject with audit.
4. **Unified moderation UX** for veterinary, pharmacy and livestock while
   keeping each module's existing API contract.
5. **Admin activity log** backed by an immutable audit table.

Explicitly out of scope: new public features, medicine ordering, payments,
chat, a second admin app, RBAC redesign, a general-purpose event bus, or
removal of existing module admin endpoints.

---

## 2. Resolved product decisions (PO review)

| # | Decision | Rationale | Consequence |
| :--- | :--- | :--- | :--- |
| D1 | An `ADMIN` cannot block another `ADMIN` through the normal user-moderation workflow. | Prevents an admin from disabling the platform's operators, accidental lockout and admin-vs-admin races. | `403 ADMIN_ACCOUNT_PROTECTED`; admin deprovisioning is an out-of-band/DB procedure (documented limitation). |
| D2 | The last active `ADMIN` must never be blocked **or demoted**. | The platform must always keep at least one operator with full access. | `409 LAST_ACTIVE_ADMIN` invariant in Identity, protected under concurrency (see §5.2); also applies to any future role-removal path. |
| D3 | `PROVIDER` retains normal `USER` capabilities unless the account is blocked. | `PROVIDER` is an additive grant on top of `USER`, not a separate account type (ADR-011). | Livestock ownership, profile and provider applications (already-provider → `409`) keep working; "provider count" means users holding the `PROVIDER` role. |
| D4 | `/admin/settings` must not be presented as a working feature unless implemented: remove its sidebar navigation or clearly mark it unavailable. | The concurrent admin shell links to a route that does not exist. | M06.1 must remove or disable the link (the shell is owned by the concurrent session; not edited during planning). |
| D5 | Existing per-module moderation APIs remain backward compatible. | Checkpoint G/H tests and third-party/API consumers depend on them. | No path/verb/DTO removal in M06; the unified surface is additive. |
| D6 | Unified moderation is primarily a unified admin UX and aggregation layer, not a forced rewrite of existing domain modules. | The domain modules already own correct, tested moderation rules. | `Moderation` adds orchestration/aggregation/audit; `Veterinary`/`Pharmacy`/`Livestock` domain logic is not moved. |
| D7 | Historical moderation events must not be fabricated. Clearly distinguish unavailable historical records from newly recorded audit events. | The audit table does not exist yet; pre-M06 reviews cannot be reconstructed reliably. | The Activity Log states "only actions recorded from M06 onward"; no backfill, no seed rows. |
| D8 | Audit metadata must exclude passwords, tokens, secrets and unnecessary personal information. | The audit is admin-visible and long-lived; it must not become a secondary credential store. | `metadata` allowlist (§6.3); actor/target are UUIDs; reasons are admin text; no phone/email/password/token copies. |

### 2.1 M06.0 product-owner decisions (implementation kickoff)

| # | Decision | Rationale | Consequence |
| :--- | :--- | :--- | :--- |
| D9 | `/admin/settings` is removed from the sidebar for the whole MVP. | It is not implemented and must not look like a working feature. | Remove/disable the link in the admin shell when M06.1 lands (the shell is owned by the concurrent session). |
| D10 | Blocking or demoting an `ADMIN` account is not part of the normal moderation workflow; it is a separately controlled operational procedure. | Protects operators from admin-vs-admin lockout and keeps the audit trail meaningful. | The admin user API rejects admin targets; deprovisioning is documented as out-of-band (DB/bootstrap). |
| D11 | Unified moderation pages are a permanent part of the Admin UX. | One navigation and one review experience across veterinary, pharmacy and livestock. | Per-module pages may be migrated into the unified surface; per-module API contracts stay. |
| D12 | `moderation_actions.metadata` JSONB is retained, but only with allowlisted fields. | Useful context for audits without storing secrets or PII. | `AuditMetadata` allowlist (`previousStatus`, `newStatus`, `roles`, `applicationId`) + value validation. |
| D13 | Provider application detail stays in the Identity module. | The application aggregate and applicant data are owned by Identity. | `GET /api/v1/admin/identity/provider-applications/{id}`; no duplicate moderation endpoint. |
| D14 | CSV export is out of MVP scope. | No requirement, and it would widen the data-exposure surface. | Activity log is screen/pagination only. |

---

## 3. Current-state audit (verified in the repository)

### 3.1 What already exists

| Area | Evidence | State |
| :--- | :--- | :--- |
| Identity domain | `identity/domain/{User,Role,RefreshToken,ProviderApplication,...}` | Implemented |
| Provider application workflow | `ProviderApplicationService.submit/listMine/listForReview/approve/reject` | Implemented |
| Admin provider-application API | `AdminIdentityController` (`GET`, `POST .../approve`, `POST .../reject`) | Implemented (no detail endpoint) |
| Account status | `User.changeAccountStatus`, `UserModerationService.blockUser/unblockUser`, `UserModerationPort` | Implemented but **never invoked by any endpoint** |
| Session revocation on block | `UserModerationService` revokes all refresh tokens; `JwtAuthenticationFilter` re-reads DB state | Implemented |
| Veterinary admin | `AdminVeterinaryController` list/detail/approve/reject | Implemented |
| Pharmacy admin | `AdminPharmacyController` list/detail/approve/reject | Implemented |
| Livestock admin | `AdminLivestockController` list/detail/approve/reject | Implemented |
| Moderation module | `moderation/{api,application,domain,infrastructure}/package-info.java` only | **Empty placeholder** |
| `moderation_actions` table | Designed in `DATABASE_DESIGN.md` §4.6 | **Does not exist** |
| `/api/v1/admin/moderation/**` | Designed in `API_DESIGN.md` §4.6 | **Does not exist** |
| Admin frontend | `pages/admin-{veterinarians,pharmacies,livestock}` + concurrent `pages/admin-dashboard`, `widgets/admin-layout` | Partially implemented |
| Admin provider-application UI | none | **Missing** |
| Admin user list/detail/block UI | none | **Missing** |
| Dashboard statistics | `AdminDashboardPage` shows "statistika backend tomonidan hali taqdim etilmaydi" | **Missing** |
| Activity log UI/API | none | **Missing** |

### 3.2 Gaps and architecture findings

1. **The Moderation module is empty.** Moderation writes live inside the owning
   modules; the central audit and `/admin/moderation/**` surface are unimplemented.
2. **No immutable audit trail.** `reviewedBy`/`reviewedAt` exist on
   `provider_applications`, `veterinarian_profiles`, `pharmacy_branches`,
   `livestock_listings`, but there is no append-only history and no record of
   user block/unblock.
3. **`is_owner_blocked` is dead state.** `suspendByOwner`/`restoreByOwner` exist
   in all three modules but nothing calls them because no block endpoint exists.
4. **No admin user management.** `UserRepository` has no search/pagination and
   there is no admin user DTO, controller or page.
5. **Provider-application detail endpoint and admin UI are missing.**
6. **Statistics ports are missing.** Only `countPendingReview()` exists on the
   three moderation ports.
7. **Duplicated admin queue UX** across the three admin pages.
8. **Documentation drift.** `SECURITY.md`, `API_DESIGN.md` and
   `ARCHITECTURE.md` describe M06 endpoints/audit as if they existed. Corrected
   in this review (§13).
9. **ADR numbering is resolved.** The duplicate `ADR-012`/`ADR-013` entries are
   renumbered to `ADR-014`/`ADR-015`; new M06 proposals start at `ADR-016`.

### 3.3 Concurrent session

At planning time another agent was editing the same tree
(`frontend/src/app/router/AppRouter.tsx`, `pages/admin-dashboard`,
`widgets/admin-layout`, `shared/ui/loading.tsx`, `docs/ADMIN_DASHBOARD_UI.md`,
`pages/admin-livestock`). Those files were read only; nothing of the concurrent
work was modified. The plan assumes `AdminLayout`/`AdminSidebar`/`AdminTopbar`
land as the admin shell.

---

## 4. Target architecture

### 4.1 Module responsibilities

```text
Moderation (orchestrator + audit owner)
  ├── owns moderation_actions (append-only audit)
  ├── implements AdminAuditPort (shared contract)
  ├── exposes /api/v1/admin/moderation/** (read + user block/unblock)
  ├── aggregates dashboard statistics through module ports
  └── depends on Identity / Veterinary / Pharmacy / Livestock .api only

Identity      ← user search/detail, account status, provider applications
Veterinary    ← vet profile moderation + owner-block flag
Pharmacy      ← pharmacy branch moderation + owner-block flag
Livestock     ← livestock moderation + owner-block flag
Shared        ← AdminAuditPort contract, API envelopes, location kernel
```

Compile-time dependency direction stays acyclic:
`Moderation → {Identity, Veterinary, Pharmacy, Livestock} → Shared`.
The target modules never import `com.vetconnect.moderation.*`.

### 4.2 Audit strategy (key decision)

**Recommended: central audit through a shared port implemented by Moderation.**

- `shared/audit/AdminAuditPort` (interface) and `AdminAuditEvent` (record with
  actor, target type/id, action, reason, metadata) are technical contracts in
  the shared kernel.
- `moderation` implements `AdminAuditPort` (`ModerationAuditService`) and is the
  only writer of `moderation_actions`.
- Every admin mutation use case calls the port inside its existing
  `@Transactional` method: provider application approve/reject, veterinary
  approve/reject, pharmacy approve/reject, livestock approve/reject and user
  block/unblock.
- This mirrors the existing `SecurityFilterContributor` pattern (shared
  interface, business module contributes the implementation) and keeps the
  audit complete for **every** admin write path, including the existing
  per-module endpoints.

Alternatives considered:

| Option | Verdict |
| :--- | :--- |
| Duplicate `/admin/moderation/**` mutation endpoints that orchestrate ports and audit | Matches `API_DESIGN.md` §4.6, but creates two write paths and lets an ADMIN bypass the audit by calling the legacy endpoint. Rejected as the primary approach (D5/D6). |
| Spring `ApplicationEvent` audit listener | Works and decouples further, but the implicit publisher/listener link is easier to forget than an injected port. Keep as fallback. |
| Write audit rows from each module's own repository | Breaks module table ownership (`moderation_actions` belongs to Moderation). Rejected. |
| Database triggers on target tables | Cannot know the HTTP actor/reason reliably and duplicates business state in SQL. Rejected. |

`AdminAuditPort` calls are not a distributed transaction: one Spring
transaction spans target update and audit insert on the same PostgreSQL
database, so a failed audit insert rolls the moderation action back.

### 4.3 Read model

The Moderation module exposes read endpoints by aggregating module ports:
dashboard counts from additive `counts()` methods plus a new Identity admin
query port; the pending queue from existing admin read contracts; the activity
log from `ModerationActionRepository`.

---

## 5. Security review

### 5.1 Control matrix

Every control is enforced in the backend; the frontend guard
(`RequireAuth roles={['ADMIN']}`) is UX only.

| ID | Threat | Enforcement layer | Expected HTTP | Required automated tests |
| :--- | :--- | :--- | :--- | :--- |
| S1 | Non-admin calls an admin API | `SecurityConfig` `/api/v1/admin/**` → `hasRole('ADMIN')` **and** class-level `@PreAuthorize("hasRole('ADMIN')")` on every admin controller (defense in depth) | Guest `401 UNAUTHORIZED`; `USER`/`PROVIDER` `403 FORBIDDEN`; `ADMIN` `200` | Integration test per new endpoint for guest/USER/PROVIDER/ADMIN; frontend `RequireAuth` route tests (UX only) |
| S2 | Admin blocks themselves and loses access | Moderation block use case compares `actorId == targetId`; Identity `blockUser` re-checks as a domain guard | `403 CANNOT_BLOCK_SELF` | Integration: admin blocks own id → `403`, status unchanged, no audit row, no token revocation |
| S3 | Admin blocks another admin / the last active admin | Identity `UserModerationService.blockUser`: target has `ADMIN` → reject (D1); invariant check "would active ADMIN count become 0" → reject (D2), under the lock in §5.2 | `403 ADMIN_ACCOUNT_PROTECTED` (D1); `409 LAST_ACTIVE_ADMIN` (D2) | Integration: block another admin → `403`; block last admin via a role-manipulated fixture → `409`; concurrent blocks → exactly one invariant-preserving outcome |
| S4 | A stolen/old refresh token survives a block | Existing `UserModerationService.blockUser` → `refreshTokenRepository.revokeAllForUser(userId, now)` | Next refresh: `401 REFRESH_TOKEN_REUSE_DETECTED` (revoked token) or `403 ACCOUNT_BLOCKED` (active token of a blocked user) | Integration: capture refresh cookie, block, replay → `401`/`403`; family revoked; no new session |
| S5 | A still-valid access token survives a block | Existing `JwtAuthenticationFilter` re-reads `account_status` from PostgreSQL on every request | `403 ACCOUNT_BLOCKED` | Integration: token issued before block → `403` on protected endpoints; `ACCOUNT_BLOCKED` code asserted |
| S6 | User-management API used to escalate roles | Block/unblock DTOs contain only `reason`; no role/status mutation; provider approval is the only `PROVIDER` grant; `ADMIN` only via bootstrap | `200` with roles unchanged; unknown fields ignored (documented) | Integration: send `roles`, `accountStatus`, `password` in block body → ignored; roles/status unchanged; provider approval audit asserted |
| S7 | Client supplies reviewer/moderator id | Controllers use `CurrentUserProvider.currentUserId()`; request DTOs have no actor/reviewer field | `200`; stored actor = authenticated admin | Integration: spoof `moderatorId`/`reviewedBy` in body → stored actor is the principal |
| S8 | Audit rows edited or deleted | Repository exposes insert/find only; no HTTP mutation route; PostgreSQL trigger rejects `UPDATE`/`DELETE` | No route (`404`/`405`); DB trigger raises an error for any direct mutation | Repository + Liquibase test: `UPDATE`/`DELETE moderation_actions` fails; no controller mapping exists |
| S9 | Sensitive data leaks through admin DTOs or audit | Explicit DTO mapping; audit metadata allowlist; no entity serialization | `200` JSON without `passwordHash`, token hashes, secrets, storage keys | JSON assertion on every admin response; audit metadata test |
| S10 | Pagination/sort abuse | Service clamps `page >= 0`, `size` to `1..50`; sort whitelist + `id` tiebreaker; missing/unknown sort falls back | `200` with clamped values; invalid enum filter `400 INVALID_PARAMETER` | Unit + integration: huge size, negative page, unknown sort, invalid enum |
| S11 | Search injection / expensive search | `q` trimmed, max 100 chars, `%`/`_`/`\` escaped, bound parameter (Specification/JPQL); no string-concatenated SQL | `200`; `400 VALIDATION_ERROR` for over-length; literal matches for wildcard input | Integration: `%`, `_`, `\`, very long input, SQL-ish input returns literal/no error |
| S12 | CSRF on cookie endpoints | Unchanged: bearer API; `CookieAuthCsrfFilter` on refresh/logout | `403 CSRF_VALIDATION_FAILED` without header/bad origin | Existing filter tests stay green |

Additional invariants:

- An admin can never review a provider application they submitted
  (`403 FORBIDDEN`), mirroring the existing owner-content self-review rules.
- Blocking is not idempotent by accident: blocking an already-blocked user →
  `409 INVALID_STATE_TRANSITION`, no second revocation and no audit row; the UI
  disables the action. Unblocking an active user → `409`.
- Unblocking restores content and does not grant roles.
- The block reason is required (`3..2000` trimmed); the unblock reason is optional.

### 5.2 Concurrency, locks and transaction boundaries

**Invariant:** after any committed transaction,
`count(users WHERE account_status='ACTIVE' AND has role ADMIN) >= 1`, and no
admin can be blocked by the normal workflow (D1).

**Transaction scope for block/unblock (one `@Transactional` method in Moderation):**

```text
BEGIN
  SET LOCAL lock_timeout = '5s'
  SELECT pg_advisory_xact_lock(<stable key>)          -- 1. serialize admin-status writers
  SELECT ... FROM users WHERE id = :target FOR UPDATE -- 2. lock the target row
  -- 3. authorization + state checks (self, target admin, already blocked)
  -- 4. invariant re-read AFTER the lock: active admin count excluding target
  -- 5. Identity: account_status = BLOCKED + revoke all refresh tokens
  -- 6. Veterinary/Pharmacy/Livestock: suspendByOwner(target)
  -- 7. Moderation: insert moderation_actions row
COMMIT                                                   -- releases advisory lock
```

- **Lock key:** one stable `BIGINT` constant shared by every path that mutates
  `ADMIN` status/roles, e.g. `hashtext('vetconnect:admin-account-moderation')`
  computed once and documented (or a literal constant). `pg_advisory_xact_lock`
  is transaction-scoped and auto-released on commit/rollback.
- **Why the check must be after the lock:** under `READ COMMITTED`, a count read
  before the lock can be stale. After acquiring the lock, the next statement sees
  the previously committed transaction, so the count is fresh.
- **Why an advisory lock alone is not enough:** it only serializes cooperating
  application writers. Manual SQL or a future endpoint that does not take the
  lock can still violate the invariant. M06 therefore combines (a) the flat D1
  rule (no admin can be blocked at all), (b) the D2 invariant check inside the
  lock, and (c) a documented operational procedure for admin deprovisioning.
- **Why not `SERIALIZABLE`:** it would abort one of two concurrent blocks with a
  serialization failure and require retry logic across the whole transaction;
  the advisory lock is deterministic and cheaper for this narrow invariant.
- **Why not `SELECT ... FOR UPDATE` on all admin rows:** deadlock risk without a
  strict global ordering, plus `EvalPlanQual` re-evaluation subtleties when a
  concurrently blocked row stops matching the predicate.
- **Lock timeout:** `lock_timeout = 5s` prevents unbounded waits; a timeout is
  mapped to `409 CONFLICT`/`503` (implementation choice, documented).
- **Target row lock:** prevents lost updates between concurrent block/unblock.
- **Audit atomicity:** the audit insert shares the transaction; if it fails, the
  account change and content suspension roll back.
- **Long transaction note:** `suspendByOwner` updates every owned listing/branch;
  a very large owner could hold the advisory lock for longer. Acceptable for the
  MVP; measure in M06.2.

**Required concurrency tests (Testcontainers PostgreSQL 16):**

1. Two threads block two different admins simultaneously → both rejected by D1,
   admin count unchanged.
2. Two threads block the same non-admin → one `200`, one `409`; exactly one
   audit row and one revocation.
3. Invariant test with a fixture that temporarily removes the D1 rule (or calls
   the Identity service directly) → one succeeds, one `409 LAST_ACTIVE_ADMIN`,
   at least one active admin remains.
4. Block + unblock interleaving on the same user → final state consistent with
   committed order, no lost update.

---

## 6. Database and audit review

### 6.1 Result: one new table, no changes to existing tables

`users`, `roles`, `user_roles`, `refresh_tokens`, `provider_applications`
already contain everything needed. The block reason lives in the audit trail
instead of being duplicated on `users`. No table is duplicated.

### 6.2 `moderation_actions` (Liquibase `008-create-moderation-actions.yaml`)

| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | PK, not null |
| `moderator_id` | `UUID` | not null, FK → `users(id)` **`ON DELETE RESTRICT`** |
| `target_type` | `VARCHAR(32)` | not null, CHECK ∈ `VETERINARIAN_PROFILE`, `PHARMACY_PROFILE`, `LIVESTOCK_LISTING`, `USER`, `PROVIDER_APPLICATION` |
| `target_id` | `UUID` | not null, **no FK** (polymorphic, must survive target deletion) |
| `action_type` | `VARCHAR(32)` | not null, CHECK ∈ `APPROVE`, `REJECT`, `BLOCK_USER`, `UNBLOCK_USER` |
| `reason` | `TEXT` | CHECK: required (trimmed ≥3) for `REJECT`/`BLOCK_USER` |
| `metadata` | `JSONB` | nullable, CHECK `jsonb_typeof = 'object'` |
| `created_at` | `TIMESTAMPTZ` | not null, default `CURRENT_TIMESTAMP` |

- **No `updated_at`**: the entity must **not** extend `BaseAuditableEntity`.
- **Indexes:** `(target_type, target_id, created_at DESC)`,
  `(moderator_id, created_at DESC)`, `(created_at DESC)`. No further indexes.
- **Append-only trigger:** `trg_moderation_actions_append_only` BEFORE
  `UPDATE OR DELETE` → `RAISE EXCEPTION 'moderation_actions is append-only'`.
  The function is dropped in the rollback after the table.
- **Rollback:** `DROP TABLE moderation_actions;` then
  `DROP FUNCTION IF EXISTS prevent_moderation_action_mutation();` (the trigger
  is dropped with the table).
- **Migration verification:** on a clean PostgreSQL 16 Testcontainer, on top of
  the existing `001–007`, and against the existing Docker volume; `001–007`
  are never modified (Liquibase checksums).

**FK deletion behavior / audit survival:**

- `target_id` has no FK, so deleting any target (user or content) never deletes
  or blocks the audit record.
- `moderator_id` uses `ON DELETE RESTRICT`: an admin with audit history cannot be
  hard-deleted, guaranteeing accountability. The MVP has no user-deletion
  endpoint, so this changes nothing today. If account deletion becomes a
  requirement, the correct approach is anonymization that **preserves the UUID**
  (no `ON DELETE SET NULL`, which would destroy the actor reference), documented
  in a future ADR.
- `users` already has many `RESTRICT` child references (`livestock_listings`,
  `pharmacy_branches`, ...), so hard deletion is already not a supported path.

### 6.3 Audit metadata contract

`metadata` is optional and may contain **only** real, non-sensitive context:

| Allowed key | Example | Source |
| :--- | :--- | :--- |
| `previousStatus` | `"PENDING"` | target entity before the action |
| `newStatus` | `"APPROVED"` | target entity after the action |
| `roles` | `["USER","PROVIDER"]` | role names at block time (not PII) |
| `applicationId` | UUID | provider-application link when relevant |

**Forbidden:** passwords, password hashes, access/refresh tokens or hashes,
JWT/CSRF values, signing secrets, cookie values, and unnecessary personal data
(phone, email, address, full profile copies). A unit test asserts that recorded
metadata contains no forbidden key/value and that only UUIDs are stored for
actor/target.

---

## 7. API contract review

All admin endpoints: `ADMIN` only (URL + method security), `ApiResponse<T>`
envelope, `PageResponse<T>` for lists, `ApiErrorResponse` for errors,
correlation id. `page` 0-based (negative clamped to 0), `size` `1..50`
(default 20). Verified against existing controller conventions
(`@RequestParam(defaultValue=...)`, service-side clamping, `@PreAuthorize` at
class level, `CurrentUserProvider`).

### 7.1 Dashboard (new, Moderation)

| Method | URL | Request | Response | Auth | Status codes | Audit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/moderation/dashboard` | — | `AdminDashboardDto` | ADMIN | `200`, `401`, `403` | none |

```text
AdminDashboardDto {
  users: { total, active, blocked, providers, admins },
  veterinary: { total, pending, approved, rejected },
  pharmacy:   { total, pending, approved, rejected },
  livestock:  { total, pending, approved, rejected },
  pendingTotal: long,
  recentActions: ModerationActionDto[]   // latest 5, real audit rows only
}
```

No fabricated values: when the audit is empty, `recentActions` is `[]` and the UI
shows an empty state.

### 7.2 User management (new, Moderation controller + Identity query port)

| Method | URL | Request DTO | Response DTO | Auth | Status codes | Audit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
> **Path decision (M06.2A, approved):** the user-management base path is
> `/api/v1/admin/users` (see `docs/audit/M06_2_USER_MANAGEMENT_AUDIT.md` D-1).
> This section previously used `/api/v1/admin/moderation/users`.

| `GET` | `/api/v1/admin/users` | query: `q?` (≤100), `role?` ∈ USER/PROVIDER/ADMIN, `status?` ∈ ACTIVE/BLOCKED, `page`, `size`, `sort?` | `PageResponse<AdminUserSummaryDto>` | ADMIN | `200`, `400`, `401`, `403` | none |
| `GET` | `/api/v1/admin/users/{id}` | path UUID | `AdminUserDetailDto` | ADMIN | `200`, `401`, `403`, `404` | none |
| `POST` | `/api/v1/admin/users/{id}/block` | `{ "reason": "..." }` (required, trimmed 3..2000) | `ModerationActionDto` | ADMIN | `200`, `400`, `401`, `403`, `404`, `409` | `BLOCK_USER` |
| `POST` | `/api/v1/admin/users/{id}/unblock` | `{ "reason": "..." }` (optional, ≤2000) | `ModerationActionDto` | ADMIN | `200`, `400`, `401`, `403`, `404`, `409` | `UNBLOCK_USER` |

```text
AdminUserSummaryDto  { id, phoneNumber, email, firstName, lastName,
                       accountStatus, roles[], createdAt, updatedAt }
AdminUserDetailDto   { ...summary, lastBlockAction: ModerationActionDto|null,
                       moderationHistory: ModerationActionDto[] }  // bounded, newest first
ModerationActionDto  { id, moderatorId, targetType, targetId, actionType,
                       reason, metadata, createdAt }
```

- `q` searches phone, email, first name, last name (case-insensitive, escaped).
- `sort` ∈ `createdAt|firstName|lastName|phoneNumber` + `id` tiebreaker, default
  `createdAt,desc`.
- Errors: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN` /
  `ADMIN_ACCOUNT_PROTECTED` / `CANNOT_BLOCK_SELF`, `404 RESOURCE_NOT_FOUND`,
  `409 LAST_ACTIVE_ADMIN` / `INVALID_STATE_TRANSITION`.
- The DTO never contains `passwordHash` or token data.

### 7.3 Provider applications

| Method | URL | Request | Response | Auth | Status codes | Audit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/identity/provider-applications?status=&page=&size=` | existing | existing `PageResponse<ProviderApplicationResponse>` | ADMIN | `200`, `400`, `401`, `403` | none |
| `GET` | `/api/v1/admin/identity/provider-applications/{id}` | path UUID | `ProviderApplicationDetailResponse` | ADMIN | `200`, `401`, `403`, `404` | none |
| `POST` | `.../{id}/approve` | — | existing response | ADMIN | `200`, `401`, `403`, `404`, `409` | `APPROVE` |
| `POST` | `.../{id}/reject` | `{ reason }` | existing response | ADMIN | `200`, `400`, `401`, `403`, `404`, `409` | `REJECT` |

`ProviderApplicationDetailResponse` = existing `ProviderApplicationResponse`
fields + `applicant: { phoneNumber, firstName, lastName, accountStatus, roles }`.
Single generic provider application; no veterinarian/pharmacy application types
(M03/M04 flows are not duplicated).

### 7.4 Unified moderation aggregation

Existing per-module endpoints are **kept unchanged** (D5):
`/api/v1/admin/veterinarians/**`, `/api/v1/admin/pharmacies/**`,
`/api/v1/admin/livestock/**`.

| Method | URL | Request | Response | Auth | Status codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/moderation/pending` | `targetType?` ∈ VETERINARIAN_PROFILE/PHARMACY_PROFILE/LIVESTOCK_LISTING, `page`, `size` | `PageResponse<PendingModerationItemDto>` | ADMIN | `200`, `400`, `401`, `403` |

```text
PendingModerationItemDto { targetType, id, title, subtitle, ownerUserId,
                           status, createdAt }
```

`detailUrl` is intentionally **not** part of the API DTO (frontend routing is a
client concern; the client derives it from `targetType` + `id`). The endpoint is
a thin aggregation over existing module read contracts (D6).

### 7.5 Activity log (new, Moderation)

| Method | URL | Request | Response | Auth | Status codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/moderation/actions` | `targetType?`, `targetId?`, `moderatorId?`, `actionType?`, `from?`, `to?`, `page`, `size` | `PageResponse<ModerationActionDto>` | ADMIN | `200`, `400`, `401`, `403` |

Read-only; `created_at DESC, id DESC` stable order. No mutation endpoint.

---

## 8. Frontend architecture (FSD preserved)

Reuse the concurrent `AdminLayout`/`AdminSidebar`/`AdminTopbar` shell.

```text
pages/
  admin-dashboard/              # extend: real stat cards + recent activity
  admin-users/                  # NEW: list + filters
  admin-user-detail/            # NEW: detail + block/unblock
  admin-provider-applications/  # NEW: list + detail drawer + review
  admin-moderation/             # NEW: unified queue tabs
  admin-activity/               # NEW: audit log
  admin-veterinarians/          # keep, migrate to shared queue primitives
  admin-pharmacies/             # keep
  admin-livestock/              # keep
widgets/
  admin-layout/                 # concurrent shell (reuse)
  admin-stat-cards/             # NEW
  admin-activity-table/         # NEW
  moderation-queue/             # NEW: shared queue table/cards
features/
  admin-user-blocking/          # NEW: reason dialog + mutation
  provider-application-review/  # NEW: approve/reject dialog
  moderation-review/            # NEW: shared approve/reject reason dialog
entities/
  user/                         # extend: AdminUser types + admin API
  provider-application/         # extend: admin list/detail/review API
  moderation-action/            # NEW: types, query keys, dashboard/activity API
shared/
  api/apiClient, types/api, ui/*, lib/*
```

Rules:

- TanStack Query keys per entity with explicit invalidation after mutations
  (`adminUsers`, `providerApplications`, `moderationActions`, dashboard keys).
- React Hook Form + Zod for block/reject dialogs, mirroring backend limits.
- `RequireAuth roles={['ADMIN']}` for UX; every request is still enforced by the
  backend.
- No `feature → feature` imports; shared review UI lives in a feature/widget
  imported by all admin pages.
- Uzbek-first labels; enum labels centralized.
- Keep per-module admin pages working; the unified page links to them.
- `/admin/settings`: remove the sidebar entry or mark it unavailable (D4); the
  shell is concurrent-owned, so the change is part of M06.1 implementation.

Routes under the existing `AdminLayout`: `/admin/users`, `/admin/users/:id`,
`/admin/provider-applications`, `/admin/moderation`, `/admin/activity`.

---

## 9. Milestone breakdown

Each milestone is independently testable and keeps all previous suites green.

### M06.0 — Moderation foundation & admin audit *(prerequisite)*

- **Scope:** Moderation module foundation + immutable audit + finalized contracts.
- **Database:** `008-create-moderation-actions.yaml` (§6.2) with rollback.
- **Backend:** `ModerationAction` (append-only), `ModerationActionRepository`
  (+ Spring Data adapter), `AdminAuditPort`/`AdminAuditEvent` in shared,
  `ModerationAuditService`, `ModerationActionQueryService`.
- **Frontend:** none.
- **Security:** S8, S9, S7.
- **Tests:** Liquibase migration on PG16 (clean + on top of 001–007);
  repository insert/read; trigger rejects UPDATE/DELETE; ArchUnit (no cycle, no
  cross-module internals); pilot audit call from one existing admin mutation
  asserts exactly one row in the same transaction; rollback verified
  structurally.
- **Acceptance criteria:** see §10.
- **Dependencies:** none.

### M06.1 — Admin dashboard statistics

- **Scope:** real counts and recent activity.
- **Backend:** additive `counts()` on `VeterinaryModerationPort`,
  `PharmacyModerationPort`, `LivestockModerationPort`; new
  `IdentityAdminQueryPort` (counts + user search); `AdminDashboardService` +
  DTO + controller in Moderation.
- **Frontend:** `entities/moderation-action` (dashboard API/keys), stat cards,
  recent activity list, loading/error/empty states; extend the concurrent
  `AdminDashboardPage`; remove/disable `/admin/settings` link (D4).
- **Database:** none.
- **Security:** S1, S10.
- **Tests:** aggregation, empty DB, counts per status, controller 401/403,
  frontend render/loading/error/empty.
- **Acceptance:** only real DB values; no placeholder numbers; one request.
- **Dependencies:** M06.0.

### M06.2 — User management

- **Scope:** admin user list/detail/block/unblock.
- **Database:** none.
- **Backend (M06.2A/B, implemented):** `UserRepository` search/page/count
  (escaped LIKE, role/status filters); `AdminUserQueryService`;
  `UserModerationService` hardening (self-block, admin-protection, row lock,
  state conflicts); Moderation `AdminUserModerationService` orchestrating
  Identity + three `suspendByOwner`/`restoreByOwner` ports in one transaction
  and recording audit at `/api/v1/admin/users/**`.
- **Frontend (M06.2C, implemented):** `/admin/users` with directory, filters,
  pagination, detail drawer and `features/admin-user-moderation` dialog.
- **Security:** S2, S3, S4, S5, S6, S7, S8, S10, S11 + §5.2 concurrency tests.
- **Tests:** backend integration (401/403/404, self-block, admin-protection,
  last-admin, block revokes refresh + access token, content hidden/restored,
  audit row, mass assignment, pagination/search, concurrency); frontend
  list/filter/detail/dialog.
- **Acceptance:** block kills sessions, hides public content, writes one audit
  row; cannot block self or an admin; last-admin invariant holds under
  concurrency; unblock restores.
- **Dependencies:** M06.0.

### M06.3 — Provider applications

- **Scope:** admin review end to end.
- **Backend:** `GET /admin/identity/provider-applications/{id}` detail; audit in
  `ProviderApplicationService.approve/reject`; self-review guard.
- **Frontend:** `entities/provider-application` admin API;
  `/admin/provider-applications` list with status tabs/pagination, detail
  drawer, approve/reject dialog with reason, invalidation.
- **Database:** none.
- **Security:** S1, S6, S7, S8, S10.
- **Tests:** backend detail/404/invalid state/audit/self-review; frontend list,
  filters, approve, reject reason validation, empty/error.
- **Acceptance:** ADMIN reviews with applicant info; approve grants PROVIDER;
  reject requires a meaningful reason; each decision is audited; contract
  unchanged.
- **Dependencies:** M06.0.

### M06.4 — Unified moderation UX

- **Scope:** unified navigation/UX across the three queues without changing
  module APIs.
- **Backend:** `GET /admin/moderation/pending` aggregation over module read ports.
- **Frontend:** `pages/admin-moderation` tabs (veterinary/pharmacy/livestock),
  shared `moderation-queue` widget + `moderation-review` feature; migrate the
  three existing admin pages to the shared primitives without losing tests.
- **Database:** none.
- **Security:** S1, S7, S8, S10.
- **Tests:** aggregation scoping/type filter/pagination; frontend tabs, loading,
  error, empty, approve/reject, invalidation; existing page tests keep passing.
- **Acceptance:** same review experience for all three modules; contracts
  unchanged; no duplicated reason-dialog logic.
- **Dependencies:** M06.0, M06.1.

### M06.5 — Admin activity log

- **Scope:** searchable audit history in the admin UI.
- **Backend:** `GET /admin/moderation/actions` filters + pagination.
- **Frontend:** `pages/admin-activity`, `entities/moderation-action` query,
  filter bar, table/cards, pagination, empty/error.
- **Database:** uses `moderation_actions` indexes.
- **Security:** S1, S8, S9, S10, S11.
- **Tests:** backend filters/pagination/sort clamp; frontend
  filters/render/empty/error.
- **Acceptance:** filter by target type/id, moderator, action, date; only real
  recorded actions; no mutation possible.
- **Dependencies:** M06.0; meaningful data after M06.2–M06.4.

### M06.6 (optional hardening) — End-to-end admin verification

- Full regression, real-browser QA of the admin surface at 1440/1280/768/390,
  docs sync, release checklist.
- **Dependencies:** M06.1–M06.5.

---

## 10. M06.0 acceptance criteria

M06.0 is complete only when **all** of the following hold:

1. **Architecture review complete:** this plan accepted; module responsibility
   graph confirmed (`Moderation → {Identity, Veterinary, Pharmacy, Livestock} →
   Shared`); ArchUnit shows zero cycles and no cross-module internal imports.
2. **Security decisions approved:** §5 matrix and §5.2 concurrency approach
   approved, including D1 (no admin blocking), D2 (last-admin invariant),
   advisory lock key/scope, and HTTP error codes.
3. **Audit schema finalized:** `008-create-moderation-actions.yaml` spec
   (§6.2) approved: columns, CHECK constraints, `ON DELETE RESTRICT`, metadata
   JSONB, three indexes, append-only trigger, rollback order.
4. **API contracts finalized:** dashboard, user list/detail/block/unblock,
   provider application detail, pending aggregation and activity log DTOs,
   query parameters, pagination, error codes (§7).
5. **Frontend FSD structure finalized:** pages/entities/features/widgets list,
   route map, query keys and invalidation strategy (§8); existing per-module
   pages remain.
6. **Admin shell integration documented:** reuse `AdminLayout`/`AdminSidebar`/
   `AdminTopbar`; `/admin/settings` removed or marked unavailable (D4);
   coordination with the concurrent session documented.
7. **Migration and rollback strategy documented:** `008` only, additive,
   `001–007` untouched; verified on clean PG16 and on top of existing data;
   rollback drops the table then the function.
8. **Testing strategy documented:** migration/repository/trigger tests,
   ArchUnit, pilot audit-in-transaction test, and the M06.2 concurrency plan.
9. **No application code, endpoint, migration or dependency** is written for
   M06.1+ before M06.0 is accepted.

Out of scope for M06.0: user-management endpoints, dashboard endpoint, frontend
pages (these belong to M06.1–M06.5).

---

## 11. Risks and unresolved limitations

| Risk / limitation | Impact | Mitigation / status |
| :--- | :--- | :--- |
| Concurrent agent edits `AppRouter` / admin shell | Merge conflicts, lost work | Coordinate; touch only owned files; rebase on the final shell |
| Audit port inversion (target modules call a shared port implemented by Moderation) | Conceptual cycle | ArchUnit checks compile deps; documented like `SecurityFilterContributor`; integration test proves the bean exists |
| A compromised admin cannot be blocked through the UI (D1) | Operational gap | Documented out-of-band procedure (DB/bootstrap); a future role-removal workflow needs a new ADR |
| Last-admin race if a future path bypasses the lock | Zero active admins | Advisory lock + D1 + invariant re-read; concurrency tests |
| `PROVIDER` users keep `USER` role | Ambiguous counts | "Provider count" = users holding the `PROVIDER` role (D3) |
| Provider application reviews before M06 have no audit rows | Incomplete history | Activity log explicitly states it starts from M06; no backfill (D7) |
| Long block transaction for owners with many listings | Lock held longer | `lock_timeout`; measure in M06.2 |
| Large frontend bundle | Performance warning | Keep admin routes lazy; no new heavy dependency |
| Testcontainers required | Slower CI | Existing pattern; run sequentially |

---

## 12. ADR proposals (kept here pending acceptance)

- **ADR-016 (proposed): Central admin audit via a shared `AdminAuditPort`
  implemented by the Moderation module.** Append-only `moderation_actions`, DB
  trigger, actor from principal, same transaction as the target update.
- **ADR-017 (proposed): Admin account protection invariants live in Identity.**
  No admin blocking by normal workflow, last-active-admin invariant under an
  advisory transaction lock; Moderation orchestrates content suspension.
- **ADR-018 (proposed): Preserve per-module moderation endpoints.** The unified
  admin UX is a frontend/read-model concern; existing `/admin/{module}`
  contracts are not removed in M06.
- **ADR-019 (proposed): Audit metadata minimization.** Audit rows store UUID
  references and an allowlisted metadata set, never credentials or personal data.

The ADR file now numbers the livestock decisions `ADR-014`/`ADR-015`; the M06
proposals are intentionally not added to the file until accepted.

---

## 13. Document consistency changes made in this review

- `ARCHITECTURE_DECISIONS.md`: duplicate `ADR-012`/`ADR-013` renumbered to
  `ADR-014`/`ADR-015`.
- `SECURITY.md`: M06 moderation/blocking capabilities labelled as planned;
  "wired for M05" corrected to M06; photo `Cache-Control` corrected to the
  implemented behavior (public for public listings, private for authenticated
  previews).
- `API_DESIGN.md`: `/admin/moderation/**` marked PLANNED (M06); "is M05"
  corrected to M06; provider application detail noted as planned.
- `ARCHITECTURE.md`: Moderation module responsibilities marked as planned for
  M06.
- `DATABASE_DESIGN.md`: `moderation_actions` marked planned and aligned with
  §6.2.
- `DEVELOPMENT_ROADMAP.md`: M06 sub-milestones retained and consistent with this
  plan.

---

## 14. Open questions

All questions from the first review are resolved by the PO decisions D9–D14:

1. `/admin/settings` → removed from the sidebar for the MVP (D9).
2. Admin deprovisioning → separately controlled operational procedure (D10).
3. Unified moderation pages → permanent Admin UX (D11).
4. `metadata JSONB` → retained with the allowlist (D12).
5. Provider application detail → stays in Identity (D13).
6. CSV export → out of MVP (D14).

New questions for M06.1+:
7. Which existing per-module pages are migrated into the unified surface first, and are the old routes redirected or kept as aliases?
8. Does the dashboard need per-module "approved" counts, or only totals + pending?

---

## 15. Status

**M06.0 IMPLEMENTED (foundation & audit); M06.1 IMPLEMENTED (dashboard
statistics); M06.2A IMPLEMENTED (admin user read API); M06.2B IMPLEMENTED
(backend block/unblock); M06.2C IMPLEMENTED (admin user-management UI).**

- Planning review complete; product decisions D1–D14 documented; security,
  database, API and frontend designs reviewed.
- M06.0 delivers the audit foundation: `moderation_actions` migration `008`,
  append-only trigger, framework-free Moderation domain, shared
  `AdminAuditPort`, application audit service, persistence adapter, and tests.
- M06.1 delivers the real admin dashboard: `GET /api/v1/admin/dashboard`
  aggregating module-owned counts and recent audit activity, plus the connected
  frontend dashboard; the unimplemented `/admin/settings` link was removed
  (D9). See `docs/M06_1_ADMIN_DASHBOARD.md`.
- M06.2A delivers the read-only admin user directory:
  `GET /api/v1/admin/users` and `GET /api/v1/admin/users/{id}` (search with
  phone normalization, role/status filters, pagination, sort whitelist).
- M06.2B delivers the backend block/unblock path
  (`POST /api/v1/admin/users/{id}/block|unblock`) with self/admin protection,
  last-active-admin invariant, token revocation, owner-content suspension and
  audit. M06.2C connects it to the admin UI. Provider-application detail, the
  unified moderation surface and the activity log remain for M06.3–M06.5.

- Known limitation: another agent session was editing the same M06.0 files
  during implementation; the combined state was reconciled and preserved, and
  the full backend suite was re-run.

### 15.1 M06.0 implementation record

| Item | Detail |
| :--- | :--- |
| Migration | `008-create-moderation-actions.yaml` appended to `db.changelog-master.yaml`; additive, rollback drops trigger/table/function |
| Table | `moderation_actions` (UUID PK, `moderator_id` FK `ON DELETE RESTRICT`, polymorphic `target_id` without FK, `target_type`, `action_type`, `reason`, `metadata JSONB`, `created_at`; no `updated_at`) |
| Constraints | 4 CHECKs (target type incl. `PROVIDER_APPLICATION`, action type, reason required for `REJECT`/`BLOCK_USER`, metadata object) |
| Indexes | target, moderator, created_at (all DESC where applicable) |
| Domain | `ModerationAction` (pure Java), `AuditMetadata` allowlist, `ModerationActionRepository` (no update/delete) |
| Shared contract | `AdminAuditPort`, `AdminAuditEvent`, `AdminAuditAction`, `AdminAuditTargetType` in `shared/audit` |
| Application | `ModerationAuditService` (`@Transactional(MANDATORY)`), `ModerationActionQueryService` |
| Persistence | `ModerationActionJpaEntity` (`@Immutable`), Spring Data repository, adapter using `EntityManager.persist` only |
| Pilot wiring | `ProviderApplicationService.approve/reject` records one audit row in the same transaction |
| Tests | domain/service unit tests; PostgreSQL integration for JSONB persistence, principal-derived actor, required transaction, commit/rollback, UPDATE/DELETE trigger rejection, FK behavior; migration structure; Liquibase up → rollback(1) → re-apply |

### 15.2 M06.1 implementation record

| Item | Detail |
| :--- | :--- |
| Endpoint | `GET /api/v1/admin/dashboard` — `ADMIN` only (`SecurityConfig` `/api/v1/admin/**` + class-level `@PreAuthorize`) |
| Identity stats | `IdentityAdminQueryPort` + `IdentityAdminQueryService`: total users, distinct active `USER`/`PROVIDER` holders (`countActiveUsers`), counts by `USER`/`PROVIDER`/`ADMIN`, blocked users, provider applications by status (`providerApplicationStats()` record keeps Identity enums out of Moderation) |
| Veterinary stats | `VeterinaryModerationPort.moderationStats()` — total/pending/approved/rejected, implemented by `VeterinaryProfileService` over repository counts |
| Pharmacy stats | `PharmacyModerationPort.moderationStats()` — total/pending/approved/rejected, implemented by `PharmacyBranchService` |
| Livestock stats | `LivestockModerationPort.moderationStats()` — total/pending moderation/approved/sold/active/rejected, implemented by `LivestockListingService` |
| Aggregation | `AdminDashboardService` (Moderation, `@Transactional(readOnly = true)`) depends only on module `api` ports and its own `ModerationActionRepository`; no cross-module JPA entities |
| Recent activity | Newest 10 rows from `moderation_actions` (`created_at DESC`, `id DESC` tiebreaker) exposed as safe summaries |
| Frontend | Existing `AdminDashboardPage` connected to `dashboardApi.getDashboard()`; user and per-module stat cards, recent activity table, loading skeleton, error + retry, empty state, responsive grid |
| Navigation | `/admin/settings` removed from `AdminSidebar` and dashboard module cards (D4/D9); the route/page itself is unchanged |
| Database | None (read-only aggregation over existing tables) |
| Tests | `AdminDashboardIntegrationTest` (guest 401, non-admin 403, per-module/status count deltas on PostgreSQL, newest-first 10-row activity); `AdminDashboardM06StatsIntegrationTest` (active-user semantics, approved/sold livestock, PROVIDER 403, metadata-free activity); `AdminDashboardServiceTest` (unit mapping); `AdminDashboardPage.test.tsx`, `AdminDashboardM06.test.tsx` (real stats, active/approved/sold cards, loading, empty, error + retry, no settings link); `AdminRoutes.test.tsx` sidebar updated |
| Verification | `./backend/gradlew -p backend test --rerun-tasks` green; frontend `npm run test` 275 passing, `npm run typecheck` and `npm run build` green; `git diff --check` clean |

### 15.3 M06.2C implementation record — admin user-management UI

| Item | Detail |
| :--- | :--- |
| Endpoints used | `GET /api/v1/admin/users` (`q`, `role`, `status`, `page`, `size`, `sort`), `GET /api/v1/admin/users/{id}`, `POST /api/v1/admin/users/{id}/block`, `POST /api/v1/admin/users/{id}/unblock` |
| Response contracts | `PageResponse<AdminUserSummaryResponse>` (id, firstName, lastName, phoneNumber, email, roles, accountStatus, createdAt); `AdminUserDetailResponse` adds `updatedAt`; block/unblock return `{ userId, action, accountStatus }` |
| API layer | `entities/admin-user` — typed `AdminUserSummary`/`AdminUserDetail`/`AdminUsersFilters`/`AdminModerationActionResponse`, `adminUserQueryKeys`, `fetchAdminUsers`, `fetchAdminUser`, `blockAdminUser`, `unblockAdminUser`; reuses `shared/api/apiClient` (in-memory access token, single-flight refresh, no localStorage) and TanStack Query |
| Page header | Title and description; total count from the API (`Jami N ta foydalanuvchi`, or `N ta natija` when filtered); no invented statistics |
| Directory | Full name, phone, email, roles (Uzbek labels, backend enum values internally), account status, registration date, actions; desktop table + mobile card list (no page-level horizontal overflow) |
| Search | Server-side `q` across name/email/phone, 300 ms debounce plus explicit submit, resets to page 0, preserves the term across pagination |
| Filters | `role`, `status` and whitelisted `sort` sent to the backend; combine with search; single `Filtrlarni tozalash` action; filtering is never client-side over one page |
| Pagination | Server-side `page`/`size` (10/20/50), total elements, total pages, first/last page handling with `hasNext`/`hasPrevious` |
| Detail | Drawer at the same route (no new route): name, id, phone, email, roles, status, created/updated dates; no credentials or tokens; dedicated 404 state |
| Moderation | Reason dialog with required 3–2000 char block reason (trimmed), optional ≤2000 char unblock reason, explicit confirmation, pending state, duplicate-submit prevention, Escape/backdrop close |
| Error handling | Friendly messages for 400/403 (`CANNOT_BLOCK_SELF`, `ADMIN_ACCOUNT_PROTECTED`)/404/409/network; 401 is handled globally by the existing refresh-then-logout flow |
| After success | Success notification, list and detail query invalidation, status refreshed in place (no full-page reload) |
| Tests | `AdminUsersPage.test.tsx` (19 tests: loading, list, empty, error+retry, debounced search, role/status/combined filters, filter reset, pagination, page size, detail loading/404, block validation/success/invalidation, unblock, 403, 409, Escape, over-long reason); full frontend suite 302 tests / 46 files pass |
| Quality gates | `npm run typecheck` and `npm run build` pass; `git diff --check` clean; no backend change required for this milestone |
| Known limitations | Detail DTO has no moderation history (not fabricated); 401 messaging is the global session flow; search is a leading-wildcard SQL `LIKE` (no index); no real-browser QA was performed (no browser available in the environment) |
