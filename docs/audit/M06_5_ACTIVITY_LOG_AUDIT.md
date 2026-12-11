# M06.5 — Activity Log: Phase 0 audit

Date: 2026-12-10
Status: read-only audit (no files modified in this phase)

## 1. Existing audit schema

`moderation_actions` (Liquibase `008-create-moderation-actions.yaml`):

| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | uuid PK | event id |
| `moderator_id` | uuid NOT NULL | FK → `users(id)` `ON DELETE RESTRICT` |
| `target_id` | uuid NOT NULL | polymorphic logical reference, intentionally no FK |
| `target_type` | varchar(32) | check: `VETERINARIAN_PROFILE`, `PHARMACY_PROFILE`, `LIVESTOCK_LISTING`, `USER`, `PROVIDER_APPLICATION` |
| `action_type` | varchar(32) | check: `APPROVE`, `REJECT`, `BLOCK_USER`, `UNBLOCK_USER` |
| `reason` | text | required (≥3 chars) for `REJECT`/`BLOCK_USER` |
| `metadata` | jsonb | must be an object |
| `created_at` | timestamptz NOT NULL | default `CURRENT_TIMESTAMP` |

Append-only: `trg_moderation_actions_append_only` rejects UPDATE/DELETE.
Indexes already present:
- `(target_type, target_id, created_at DESC)`
- `(moderator_id, created_at DESC)`
- `(created_at DESC)`

These cover target, actor and date-range filters; no M06.5 migration is required.

## 2. Existing event inventory (real call sites only)

| Call site | Actor | Action | Target type | Metadata |
| :--- | :--- | :--- | :--- | :--- |
| `ProviderApplicationService.approve` | reviewing admin | `APPROVE` | `PROVIDER_APPLICATION` | `previousStatus`, `newStatus` |
| `ProviderApplicationService.reject` | reviewing admin | `REJECT` | `PROVIDER_APPLICATION` | `previousStatus`, `newStatus`; reason stored |
| `AdminUserModerationService.block` | admin | `BLOCK_USER` | `USER` | `previousStatus`, `newStatus`; reason stored |
| `AdminUserModerationService.unblock` | admin | `UNBLOCK_USER` | `USER` | `previousStatus`, `newStatus` |
| `VeterinaryProfileService.approve/reject` (M06.4) | admin | `APPROVE`/`REJECT` | `VETERINARIAN_PROFILE` | `previousStatus`, `newStatus` |
| `PharmacyBranchService.approve/reject` (M06.4) | admin | `APPROVE`/`REJECT` | `PHARMACY_PROFILE` | `previousStatus`, `newStatus` |
| `LivestockListingService.approve/reject` (M06.4) | admin | `APPROVE`/`REJECT` | `LIVESTOCK_LISTING` | `previousStatus`, `newStatus` |
| `DevSeedRunner` | dev seed actor | sample actions | dev only | demo data |

Every event carries an actor id, action, target type/id and timestamp; metadata is
validated on write by `AuditMetadata` (allowlist: `previousStatus`, `newStatus`,
`roles`, `applicationId`).

## 3. Audit coverage gaps

- Only **administrative** state changes are audited. Owner-side create/update/
  delete/resubmit and `suspendByOwner/restoreByOwner` are not separately audited
  (the triggering account block/unblock is).
- Provider application **submission** is not audited (not an admin action).
- Role changes performed outside provider applications (e.g. bootstrap) are not
  audited.
- Events before M06 have no audit rows; there is no backfill and none will be
  invented.
- Legacy metadata rows (if any) were written before the allowlist; the read API
  must sanitize them rather than trust the stored JSON.

## 4. Existing repository capabilities

`ModerationActionRepository`: `save`, `findById`, `findRecent(limit)`.
`SpringDataModerationActionRepository` is a plain `JpaRepository` with no search.
`ModerationActionQueryService` is read-only and currently has no HTTP endpoint.
There is no update/delete path and the adapter only `persist`s new rows.

## 5. Required API contract

`GET /api/v1/admin/activity-log` (ADMIN only, read-only):

| Param | Type | Notes |
| :--- | :--- | :--- |
| `actorId` | UUID | moderator filter |
| `action` | enum | `APPROVE`, `REJECT`, `BLOCK_USER`, `UNBLOCK_USER` |
| `targetType` | enum | one of the five target types |
| `targetId` | UUID | combined with target type when given |
| `from`, `to` | ISO date/instant | inclusive range, `from <= to` |
| `page` | int | default 0 |
| `size` | int | default 20, max 100 |
| `sort` | string | whitelist: `createdAt`, `action`, `targetType` (+ `asc/desc`) |

Response `PageResponse<ActivityLogEntryResponse>`:
`id`, `actorId`, `actor { id, firstName, lastName }`, `action`, `targetType`,
`targetId`, `metadata`, `occurredAt`. No reason (may contain free text/PII), no
password/token/secret fields, no persistence internals.

## 6. Proposed frontend structure

- `entities/activity-log/` (model + API + query keys).
- `pages/admin-activity-log/` with filters, table, pagination, detail drawer and
  structured metadata rendering.
- Route `/admin/activity-log` + sidebar item.
- TanStack Query; reuse `Button`, `Input`, `Label`, `Badge`, `TableSkeleton`.

## 7. Security considerations

- ADMIN authorization on the backend (URL rule + `@PreAuthorize`); the UI check is
  only cosmetic.
- Read-only controller: only `GET`, no mutation/export endpoints.
- Metadata sanitized on read against the allowlist and forbidden fragments.
- Actor display resolved through a lightweight Identity projection (id, first
  name, last name) — no full `User` entity, no phone/email exposure.
- Bounded page size and whitelisted sort prevent unbounded scans and injection.
- Append-only trigger stays untouched.

## 8. Exact files likely to change

Backend:
- `identity/api/IdentityActorQueryPort.java` (new)
- `identity/application/IdentityActorQueryService.java` (new)
- `identity/domain/UserDisplayName.java`, `UserRepository.java`,
  `SpringDataUserRepository.java`, `UserRepositoryAdapter.java`
- `moderation/domain/ModerationActionSearchCriteria.java`,
  `ModerationActionSortField.java`, `ModerationActionRepository.java`,
  `AuditMetadata.java`
- `moderation/infrastructure/persistence/SpringDataModerationActionRepository.java`,
  `ModerationActionRepositoryAdapter.java`
- `moderation/application/ActivityLogQueryService.java`, `dto/ActivityLogDtos.java`
- `moderation/infrastructure/web/AdminActivityLogController.java`
- integration test

Frontend:
- `entities/activity-log/`
- `pages/admin-activity-log/`
- `app/router/AppRouter.tsx`, `app/router/AdminRoutes.test.tsx`,
  `widgets/admin-layout/ui/AdminSidebar.tsx`

Docs:
- this audit.

No database migration is planned.

---

## 9. Phase 0 verification addendum (2026-12-11, read-only re-audit)

This addendum corrects the pre-implementation snapshot above (§4 repository
capabilities and §8 "likely to change" describe the state *before* M06.5 was
built). Verified against HEAD `1c30953` ("milestone 6.03", 2026-12-10).

### 9.1 Repository state

- Working tree **clean** (`git status --short` empty, `git diff --stat` and
  `git diff --check` empty, nothing staged/untracked). There are no
  uncommitted M06.0–M06.4 changes to preserve — all M06.0–M06.5 work is
  already committed on `main` in `1c30953`.
- The M06.5 backend API, frontend page, sidebar/route wiring and tests were
  added in that same commit. **Phase 0 therefore found M06.5 already
  implemented; no Phase 1–3 code was written by this audit.**

### 9.2 Verified event inventory (every `AdminAuditPort.record` call site)

All events: actor = authenticated reviewer/admin id (never client-supplied
for `BLOCK_USER`/`UNBLOCK_USER` — `AdminUserModerationService` resolves it via
`CurrentUserProvider`), timestamp = `ModerationAuditService` `Instant.now()`
in the caller's transaction (`Propagation.MANDATORY`).

| Operation (call site) | Actor | Action | Target type | Target ID | Metadata |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `VeterinaryProfileService.approve/reject:165-202` | reviewer | `APPROVE`/`REJECT` | `VETERINARIAN_PROFILE` | profile id | `previousStatus`, `newStatus` |
| `PharmacyBranchService.approve/reject:180-221` | reviewer | `APPROVE`/`REJECT` | `PHARMACY_PROFILE` | branch id | `previousStatus`, `newStatus` |
| `LivestockListingService.approve/reject:346-383` | reviewer | `APPROVE`/`REJECT` | `LIVESTOCK_LISTING` | listing id | `previousStatus`, `newStatus` |
| `ProviderApplicationService.approve/reject:151-204` | reviewer (≠ applicant) | `APPROVE`/`REJECT` | `PROVIDER_APPLICATION` | application id | `previousStatus=PENDING`, `newStatus` |
| `AdminUserModerationService.block:55-70` | admin (principal) | `BLOCK_USER` | `USER` | user id | `previousStatus=ACTIVE`, `newStatus=BLOCKED` |
| `AdminUserModerationService.unblock:76-90` | admin (principal) | `UNBLOCK_USER` | `USER` | user id | `previousStatus=BLOCKED`, `newStatus=ACTIVE` |
| `DevSeedRunner.recordAudit:471-483` (dev only) | seed admin | `APPROVE`/`REJECT` | vet/pharmacy/livestock | seeded id | `PENDING→APPROVED/REJECTED` |

`reason` is stored for `REJECT`/`BLOCK_USER` (and optionally `UNBLOCK_USER`)
but is **not** exposed by the activity-log DTO.

### 9.3 Coverage gaps (verified, not speculation)

- All current admin mutations are audited: the only admin `POST` endpoints
  are approve/reject ×4 modules and block/unblock (`Admin*Controller`s).
- **Not** audited: owner/provider self-service create/update/delete/resubmit,
  `suspendByOwner`/`restoreByOwner` cascades (observable only via the
  enclosing `BLOCK_USER`/`UNBLOCK_USER` event), provider-application
  submission, role assignment on approval (no separate event; the allowlisted
  `roles`/`applicationId` metadata keys are emitted by **no** call site),
  auth events (login/logout), bootstrap role changes, and anything pre-M06
  (no backfill, per plan D7).
- No free-text `q` search exists; "searchable" = the structured filters only.

### 9.4 Implemented API (verified in code)

`GET /api/v1/admin/activity-log` — `AdminActivityLogController`
(`@PreAuthorize("hasRole('ADMIN')")` + URL rule `/api/v1/admin/**` in
`SecurityConfig:79`). Params: `actorId`, `action`, `targetType`, `targetId`,
`from`, `to` (ISO instant or bare date; bare `to` = end of UTC day),
`page` (default 0, clamped ≥0), `size` (default 20, clamped 1..100), `sort`
whitelist `createdAt|action|targetType` (+`asc|desc`, default
`createdAt,desc`). Invalid sort/date-range → `400`
(`INVALID_PARAMETER`/`VALIDATION_ERROR`).

Response `ApiResponse<PageResponse<ActivityLogEntryResponse>>` (`items`,
`page`, `size`, `totalElements`, `totalPages`, `hasNext`, `hasPrevious`):
`id`, `actorId`, `actor{id,firstName,lastName}`, `action`, `targetType`,
`targetId`, `metadata` (via `AuditMetadata.sanitizeForRead`), `occurredAt`.
No `reason`, no credentials/contact data, no JPA exposure.
Actor names: one batch JPQL projection
(`SpringDataUserRepository.findDisplayNamesByIdIn`, 3 columns) via
`IdentityActorQueryPort` — no N+1, no full `User` aggregate; unknown actor →
`"Noma'lum"`. Per request: 1 count + 1 page query + 1 actor batch query.
Existing indexes (§1) cover actor/target/date; **no new migration** was
added and none is justified without a query-plan finding.
Repository note: `ModerationActionRepositoryAdapter.search` derives the page
as `offset/limit` (integer division) — correct only because
`ActivityLogQueryService` always passes `page*size`; fragile contract.
`ModerationActionQueryService` now has no callers and a stale "no HTTP
endpoint / belongs to M06.5" comment (dead-code cleanup candidate).

### 9.5 Implemented frontend (verified in code)

`/admin/activity-log` (`AppRouter.tsx:185`, inside
`RequireAuth roles={['ADMIN']}` + `AdminLayout`; sidebar item
`AdminSidebar.tsx:21`). `pages/admin-activity-log/AdminActivityLogPage.tsx`
(455 lines) + `entities/activity-log/{model,api}.ts`: TanStack Query
(`keepPreviousData`), draft→applied filters (actorId, action, targetType,
targetId, date range), sort select, server pagination (prev/next), total
count, `TableSkeleton` loading, error+retry (401/403/400 mapped messages),
empty state, custom detail drawer with structured metadata labels
(`METADATA_LABELS`). Deviations from plan §M06.5: endpoint is
`/admin/activity-log` (plan/docs still say PLANNED
`/admin/moderation/actions` — `docs/API_DESIGN.md:659,694` not yet synced);
table is raw `<table>` with horizontal scroll (no shared `Table`, no mobile
cards, no per-action badge colours, target type is plain text); no
D7 "recorded from M06 onward" disclaimer; drawer has no Escape/focus trap;
UUID filter inputs have no client-side validation (bad UUID → backend 400 →
generic message). Page-local `Intl.DateTimeFormat('uz-UZ')` matches other
admin pages (no shared date util exists).

### 9.6 Existing tests (not run in Phase 0)

Backend `AdminActivityLogIntegrationTest` (Testcontainers PG16, 9 tests):
401 guest, 403 non-admin, list+actor display, justified pagination +
size clamp to 100, sort asc/desc + invalid field/direction → 400,
action/targetType/actorId/targetId/date/combined filters, invalid date →
400, legacy metadata sanitization, POST → 405. Append-only trigger/FK/
rollback covered by `ModerationAuditIntegrationTest`,
`ModerationMigrationIntegrationTest`, `UnifiedModerationAuditRollback…`,
`AdminUserModerationAuditRollback…`,
`AdminProviderApplicationAuditRollback…`. Untested nuances: sort by
`action`/`targetType` ordering, unknown-actor fallback, negative page.
Frontend `AdminActivityLogPage.test.tsx` (10 tests) + `AdminRoutes.test.tsx`
wiring: loading, list+total, empty, error+retry, all filters in one query,
reset, pagination+sort, drawer metadata, empty metadata, 401/403 messages.
Responsive behaviour is not covered (jsdom).

### 9.7 Exact files in the current implementation (for any Phase 1–5 fix-up)

Backend: `identity/api/IdentityActorQueryPort.java`,
`identity/application/IdentityActorQueryService.java`,
`identity/domain/{UserDisplayName,UserRepository}.java`,
`identity/infrastructure/persistence/{SpringDataUserRepository,UserRepositoryAdapter}.java`,
`moderation/domain/{ModerationActionSearchCriteria,ModerationActionSortField,ModerationActionRepository,AuditMetadata}.java`,
`moderation/infrastructure/persistence/{SpringDataModerationActionRepository,ModerationActionRepositoryAdapter}.java`,
`moderation/application/{ActivityLogQueryService,ModerationActionQueryService}.java`,
`moderation/application/dto/ActivityLogDtos.java`,
`moderation/infrastructure/web/AdminActivityLogController.java`,
`test/.../integration/AdminActivityLogIntegrationTest.java`.
Frontend: `entities/activity-log/{model,api,index}.ts`,
`pages/admin-activity-log/{AdminActivityLogPage.tsx,AdminActivityLogPage.test.tsx,index.ts}`,
`app/router/AppRouter.tsx`, `app/router/AdminRoutes.test.tsx`,
`widgets/admin-layout/ui/AdminSidebar.tsx`.
Docs drift to fix in a later phase: `docs/API_DESIGN.md`,
`docs/M06_ADMIN_MANAGEMENT_PLAN.md` (endpoint/status), stale
`ModerationActionQueryService` comment.
