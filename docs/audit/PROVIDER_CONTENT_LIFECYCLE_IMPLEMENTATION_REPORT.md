# VetConnect — R3 Provider Content Lifecycle Implementation Report

- **Date:** 2026-12-19
- **Branch / HEAD:** `main` / `04f99526fe044f3a79a4358fcc5ff6b867afa3d0`
- **Overall Status:** **PARTIALLY COMPLETE** (Code and frontend verification complete; backend integration test execution blocked by unrelated concurrent `Notification.java` compilation error in workspace)

---

## 1. Initial Domain Model

Before R3 changes:
- **`PharmacyBranch`** (`pharmacy_branches`):
  - Moderation status: `ApprovalStatus` (`PENDING`, `APPROVED`, `REJECTED`) with `rejectionReason`, `reviewedBy`, `reviewedAt`.
  - Account-block mirror: `ownerBlocked` (`is_owner_blocked`).
  - Deletion marker: `deletedAt` (`deleted_at`), with `softDelete(Instant)` in the entity, but **no controller/service endpoint** exposed it and **no `restore()`** existed.
  - Missing: Operational activation status (`is_active`).
- **`VeterinaryProfile`** (`veterinarian_profiles`):
  - Moderation status: `ApprovalStatus` (`PENDING`, `APPROVED`, `REJECTED`) with `rejectionReason`, `reviewedBy`, `reviewedAt`.
  - Account-block mirror: `ownerBlocked` (`is_owner_blocked`).
  - Deletion marker: `deletedAt` (`deleted_at`), with `softDelete(Instant)` in the entity and partial unique index `uq_veterinarian_profiles_active_user ON veterinarian_profiles (user_id) WHERE deleted_at IS NULL`, but **no controller/service endpoint** exposed it and **no `restore()`** existed.
  - Missing: Operational activation status (`is_active`).

---

## 2. Existing Functionality Reused

- Preserved `ApprovalStatus` (`PENDING`, `APPROVED`, `REJECTED`) and existing `approve`, `reject`, `resubmit`, `updateDetails` sensitive-edit re-approval semantics.
- Reused existing `deleted_at` (`Instant deletedAt`) and `softDelete(Instant)` domain methods instead of introducing redundant `deleted` or `isDeleted` columns.
- Reused `ownerBlocked` (`is_owner_blocked`) solely for user-account blocking (`suspendByOwner` / `restoreByOwner`), keeping content lifecycle independent of user account status.
- Reused `AdminAuditPort` (`ModerationAuditService`) and `AuditMetadata.ALLOWED_KEYS` (`previousStatus`, `newStatus`) for transactional audit logging in `moderation_actions`.
- Reused `ConfirmDialog`, `Badge`, `Button`, `Card`, `Label` from `frontend/src/shared/ui/`.

---

## 3. Lifecycle Design Decisions

The lifecycle distinguishes three orthogonal concepts:
1. **Moderation status** (`approvalStatus`: `PENDING` | `APPROVED` | `REJECTED`)
2. **Operational activation status** (`active` / `is_active`: `true` | `false`, default `true`)
3. **Deletion status** (`deletedAt`: `null` | `Instant`)

Public visibility rule (`isPubliclyVisible()` and `findPublic(...)` JPA Specifications):
```
approvalStatus == APPROVED AND active == true AND ownerBlocked == false AND deletedAt == null
```

Key invariants:
- Deactivating an `APPROVED` entity hides it from public APIs while preserving `APPROVED` status, `reviewedBy`, and `reviewedAt`.
- Reactivating a `PENDING` or `REJECTED` entity sets `active = true` without changing `approvalStatus` (never silently approves).
- Soft-deleted entities cannot be updated, resubmitted, activated, or deactivated through normal endpoints (`findActiveById` / `findActiveOwned...` returns 404; entity `requireNotDeleted()` guards throw 422).
- Admin lifecycle actions never modify the provider's `users.status`.

---

## 4. Pharmacy Branch Changes

- **Entity** (`PharmacyBranch.java`): Added `active` (`is_active`), `activate()`, `deactivate()`, `restore()`, `isActive()`, updated `isPubliclyVisible()`.
- **Repository** (`PharmacyBranchRepository.java`, `PharmacyBranchRepositoryAdapter.java`):
  - `findPublic(...)` now filters `cb.isTrue(root.get("active"))`.
  - Added `findForModeration(ApprovalStatus status, Boolean active, Boolean deleted, int page, int size)`.
- **Service** (`PharmacyBranchService.java`):
  - Provider: `activateMyBranch`, `deactivateMyBranch`, `deleteMyBranch`.
  - Admin: `activate`, `deactivate`, `softDelete`, `restore`, plus `listForModeration(status, active, deleted, page, size)` and `getForModeration` using `loadAny` so deleted branches can be inspected/restored.
- **DTOs** (`PharmacyDtos.java`): Added `boolean active` to `PharmacyBranchDto`, and `boolean active, Instant deletedAt` to `PharmacyModerationDto`. `PharmacyPublicDto` unchanged.

---

## 5. Veterinary Profile Changes

- **Entity** (`VeterinaryProfile.java`): Added `active` (`is_active`), `activate()`, `deactivate()`, `restore()`, `isActive()`, updated `isPubliclyVisible()`.
- **Repository** (`VeterinaryProfileRepository.java`, `VeterinaryProfileRepositoryAdapter.java`):
  - `findPublic(...)` now filters `cb.isTrue(root.get("active"))`.
  - Added `findForModeration(ApprovalStatus status, Boolean active, Boolean deleted, int page, int size)`.
- **Service** (`VeterinaryProfileService.java`):
  - Provider: `activateMyProfile`, `deactivateMyProfile`.
  - Admin: `activate`, `deactivate`, `softDelete`, `restore` (with `existsActiveByProviderUserId` check returning `409 CONFLICT` if provider already created a replacement active profile), plus `listForModeration(status, active, deleted, page, size)` and `getForModeration` using `loadAny`.
- **DTOs** (`VeterinaryDtos.java`): Added `boolean active` to `VeterinaryProfileDto`, and `boolean active, Instant deletedAt` to `VeterinaryModerationDto`. `VeterinarianPublicDto` unchanged.

---

## 6. Soft-Delete Implementation

- Uses existing `deleted_at` (`timestamptz`) column on `pharmacy_branches` and `veterinarian_profiles`.
- Physical rows and audit history (`moderation_actions`) are preserved.
- Repeated delete operations return `404 Not Found` safely (via `findActiveById` / `findActiveOwned...`).
- `restore()` clears `deletedAt = null` while preserving `approvalStatus` and `active` state.
- For `veterinarian_profiles`, `restore()` checks `existsActiveByProviderUserId` before clearing `deletedAt` to respect `uq_veterinarian_profiles_active_user`.

---

## 7. Database Migrations

- Added `backend/src/main/resources/db/changelog/changes/013-provider-content-lifecycle.yaml` and included it in `db.changelog-master.yaml`:
  - Adds `is_active boolean NOT NULL DEFAULT TRUE` to `pharmacy_branches` and `veterinarian_profiles`.
  - Creates partial public indexes `idx_pharmacy_public_active` and `idx_vet_public_active` including `is_active = TRUE`.
  - Creates admin lifecycle indexes `idx_pharmacy_lifecycle` and `idx_vet_lifecycle`.
  - Updates `ck_moderation_actions_action_type` to allow `ACTIVATE`, `DEACTIVATE`, `SOFT_DELETE`, `RESTORE` (alongside existing and concurrent user lifecycle actions).
  - Includes full `rollback` block.

---

## 8. Backend API Changes

### Provider endpoints (`ROLE_PROVIDER`, ownership enforced server-side)
- `POST /api/v1/provider/pharmacies/{id}/activate`
- `POST /api/v1/provider/pharmacies/{id}/deactivate`
- `DELETE /api/v1/provider/pharmacies/{id}` (`204 No Content`)
- `POST /api/v1/provider/veterinary-profile/me/activate`
- `POST /api/v1/provider/veterinary-profile/me/deactivate`

### Admin endpoints (`ROLE_ADMIN`, transactional audit recorded)
- `GET /api/v1/admin/pharmacies?status=...&active=...&deleted=...`
- `POST /api/v1/admin/pharmacies/{id}/activate`
- `POST /api/v1/admin/pharmacies/{id}/deactivate`
- `DELETE /api/v1/admin/pharmacies/{id}` (`204 No Content`)
- `POST /api/v1/admin/pharmacies/{id}/restore`
- `GET /api/v1/admin/veterinarians?status=...&active=...&deleted=...`
- `POST /api/v1/admin/veterinarians/{id}/activate`
- `POST /api/v1/admin/veterinarians/{id}/deactivate`
- `DELETE /api/v1/admin/veterinarians/{id}` (`204 No Content`)
- `POST /api/v1/admin/veterinarians/{id}/restore`

---

## 9. Frontend Changes

- **Entities**: Updated `entities/pharmacy/{model,api}.ts`, `entities/veterinarian/{model,api}.ts`, and `entities/activity-log/model.ts`.
- **Admin UI**:
  - `PharmacyModerationActions.tsx` & `AdminPharmaciesPage.tsx`: Added operational status badges (`Faol` / `Nofaol` / `O‘chirilgan`), `Faollik` filter (`ALL`, `ACTIVE`, `INACTIVE`, `DELETED`), and `ConfirmDialog`-guarded `Faollashtirish`, `Nofaol qilish`, `O‘chirish`, `Tiklash` actions with feedback.
  - `VeterinarianModerationActions.tsx` & `AdminVeterinariansPage.tsx`: Same lifecycle badges, `Faollik` filter, and `ConfirmDialog`-guarded actions.
  - `AdminActivityLogPage.tsx` & `AdminDashboardPage.tsx`: Added `ACTIVATE`, `DEACTIVATE`, `SOFT_DELETE`, `RESTORE` labels.
- **Provider UI**:
  - `ProviderPharmaciesPage.tsx`: Added `Faol` / `Nofaol` badge, `Nofaol qilish` / `Faollashtirish` toggle, and `O‘chirish` with `ConfirmDialog`.
  - `ProviderVeterinaryProfileStatusPage.tsx`: Added `Faol` / `Nofaol` badge and `Profilni nofaol qilish` / `Profilni faollashtirish` with `ConfirmDialog`.

---

## 10. Security and Ownership Controls

- Admin routes enforce `hasRole('ADMIN')` at both URL (`SecurityConfig`) and method (`@PreAuthorize`) layers.
- Provider routes enforce `hasRole('PROVIDER')` and derive `providerUserId` strictly from `CurrentUserProvider.currentUserId()`.
- Cross-provider branch operations return `404 Not Found` (preventing IDOR and existence disclosure).
- Providers cannot call `/approve`, `/reject`, `/restore`, or admin lifecycle endpoints (`403 Forbidden`).

---

## 11. Test Results

| Check | Status | Details |
|---|---|---|
| Frontend `npm run typecheck` | **PASS** | `tsc -b --noEmit` exited 0 after final edit |
| Frontend targeted tests | **PASS** | 6 files / 40 tests passed (`PharmacyModerationActions`, `VeterinarianModerationActions`, `AdminPharmaciesPage`, `AdminVeterinariansPage`, `ProviderPharmaciesPage`, `ProviderVeterinaryProfileStatusPage`) |
| Frontend full test suite (`npm test`) | **PASS** | 61 files / 405 tests passed |
| Frontend production build (`npm run build`) | **PASS** | `vite build` succeeded in 5.27s |
| `git diff --check` (R3 files) | **PASS** | Exited 0 on all R3-modified/added files |
| Backend existing pharmacy/vet tests | **PASS (prior to `Notification.java` edit)** | Passed in `task-116` before concurrent `shared/notification/Notification.java` broke `:compileJava` |
| Backend `ProviderContentLifecycleIntegrationTest` | **NOT VERIFIED** | Blocked by unrelated compilation error in `backend/src/main/java/com/vetconnect/shared/notification/Notification.java` |
| Backend full test suite | **NOT VERIFIED** | Blocked by `Notification.java` compilation error |
| E2E Playwright tests | **NOT VERIFIED** | Not run (backend build blocked by `Notification.java`) |

---

## 12. Remaining Limitations

1. `ProviderContentLifecycleIntegrationTest` and the full backend suite could not compile/run at handoff because an unrelated concurrent change in `backend/src/main/java/com/vetconnect/shared/notification/Notification.java` has Java syntax errors; once `Notification.java` is fixed, run `./gradlew test --tests "com.vetconnect.integration.ProviderContentLifecycleIntegrationTest"` and `./gradlew test`.
2. Note on migration numbering: `011-admin-user-lifecycle-audit-actions.yaml` and `012-create-notifications-table.yaml` were added concurrently by other work; R3's migration was placed at `013-provider-content-lifecycle.yaml`. When running with `011-admin-user-lifecycle-audit-actions.yaml`, verify both `ck_moderation_actions_action_type` constraints remain compatible (both extend the same check constraint).
3. E2E Playwright tests were not executed.

---

## 13. Git Status Before and After

- **Before:** Branch `main`, HEAD `04f99526fe044f3a79a4358fcc5ff6b867afa3d0`, 12 modified files and 11 untracked entries from prior/concurrent work.
- **After:** Preserved all prior/concurrent files without reverting or overwriting; added R3 changes in `pharmacy/*`, `veterinary/*`, `shared/audit/AdminAuditAction.java`, `013-provider-content-lifecycle.yaml`, `db.changelog-master.yaml`, `ProviderContentLifecycleIntegrationTest.java`, `frontend/src/entities/{pharmacy,veterinarian,activity-log}/*`, `frontend/src/features/{pharmacy-moderation,veterinarian-moderation}/*`, `frontend/src/pages/{admin-pharmacies,admin-veterinarians,admin-activity-log,admin-dashboard,provider-pharmacies,provider-veterinary-profile-status}/*`, and this report.

---

## 14. Final Completion Assessment

- **Pharmacy branch lifecycle (backend + frontend):** **COMPLETE** (backend runtime verification pending `Notification.java` fix)
- **Veterinarian profile lifecycle (backend + frontend):** **COMPLETE** (backend runtime verification pending `Notification.java` fix)
- **Overall R3 Acceptance Status:** **PARTIALLY COMPLETE** (until `Notification.java` compiles and `ProviderContentLifecycleIntegrationTest` + full backend suite pass).
