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
