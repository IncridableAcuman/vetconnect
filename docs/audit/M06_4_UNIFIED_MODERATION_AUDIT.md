# M06.4 — Unified Moderation: Phase 0 audit

Date: 2026-12-10
Status: read-only audit (no production code changed in this phase)

## 1. Current architecture

Moderation is split by owning module. Each module owns its aggregate, transitions,
authorization and persistence; there is no shared "moderation aggregate".

| Area | Module | Aggregate | Statuses |
| :--- | :--- | :--- | :--- |
| Veterinary profiles | Veterinary | `VeterinaryProfile` (`providerUserId`) | `ApprovalStatus`: `PENDING`, `APPROVED`, `REJECTED` |
| Pharmacy branches | Pharmacy | `PharmacyBranch` (`providerUserId`) | `ApprovalStatus`: `PENDING`, `APPROVED`, `REJECTED` |
| Livestock listings | Livestock | `LivestockListing` (`ownerUserId`) | moderation `ApprovalStatus` + listing `ACTIVE/SOLD/INACTIVE` |
| Provider applications | Identity | `ProviderApplication` (`userId`) | `PENDING`, `APPROVED`, `REJECTED` |

Provider applications remain a separate workflow (M06.3) and are **not** part of
the unified moderation page.

## 2. Existing endpoints

All are ADMIN-only at both the URL rule (`/api/v1/admin/**`) and method security.

| Flow | List | Detail | Approve | Reject |
| :--- | :--- | :--- | :--- | :--- |
| Veterinary | `GET /api/v1/admin/veterinarians?status&page&size` | `GET /{id}` | `POST /{id}/approve` | `POST /{id}/reject {reason}` |
| Pharmacy | `GET /api/v1/admin/pharmacies?status&page&size` | `GET /{id}` | `POST /{id}/approve` | `POST /{id}/reject {reason}` |
| Livestock | `GET /api/v1/admin/livestock?status&page&size` | `GET /{id}` | `POST /{id}/approve` | `POST /{id}/reject {reason}` |
| Provider applications | `GET /api/v1/admin/identity/provider-applications?q&status&page&size&sort` | `GET /{id}` | `POST /{id}/approve` | `POST /{id}/reject {reason}` |

No search parameter exists on the three moderation-queue endpoints; only status
and pagination are supported. There is no unified moderation endpoint.

## 3. Existing moderation rules

- Reviewer identity is always server-derived (`CurrentUserProvider`).
- A provider/owner can never review their own content (`403`).
- Approve is only valid from `PENDING`.
- Reject is valid from `PENDING` or `APPROVED` (domain-specific).
- Rejection requires a trimmed, meaningful reason (minimum 3 characters in the
  domain services; maximum 2000 in livestock).
- Veterinary and pharmacy reject an owner-blocked record (owner suspension) via
  repository lookups; livestock preserves listing status.
- Invalid transitions raise `INVALID_STATE_TRANSITION` with HTTP **422** in all
  three domains.

## 4. Audit behavior

- `AdminAuditPort` + `ModerationAuditService` (`Propagation.MANDATORY`) exist and
  are used by provider applications and account block/unblock.
- **Gap:** veterinary, pharmacy and livestock approve/reject do **not** record an
  audit event today. `AdminAuditTargetType` already defines
  `VETERINARIAN_PROFILE`, `PHARMACY_PROFILE` and `LIVESTOCK_LISTING`, and
  `AdminAuditAction.APPROVE/REJECT` exist, so no new contract is needed.
- Audit metadata is allowlisted (`previousStatus`, `newStatus`, `roles`,
  `applicationId`) and rejects PII/tokens.

## 5. Frontend duplication

- Three separate pages: `admin-veterinarians`, `admin-pharmacies`,
  `admin-livestock`. Each re-implements tabs/filters, pagination, error/empty
  states and an expandable detail.
- Three near-identical action features: `veterinarian-moderation`,
  `pharmacy-moderation`, `livestock-moderation` (the livestock variant is the most
  complete: confirmation dialog, reason bounds, 403/404/422 messages).
- Provider applications have their own page (`/admin/provider-applications`).
- Shared UI primitives (`Button`, `Badge`, `Card`, `TableSkeleton`,
  `ConfirmDialog`, `Textarea`) already exist.

## 6. Identified inconsistencies

1. Audit events missing for veterinary/pharmacy/livestock moderation.
2. Reject transitions differ: livestock allows `PENDING|APPROVED`, veterinary and
   pharmacy allow `PENDING|APPROVED` as well but their action components only
   render actions for some states.
3. Invalid-transition HTTP status is `422` here, while user management and
   provider applications use `409`. The unified UI must handle both.
4. List-parameter error codes differ (`INVALID_PARAMETER` vs `VALIDATION_ERROR`).
5. Action components have different UX (confirmation, reason limits, messages).

## 7. Proposed unified architecture

- **Frontend-only composition.** No unified backend aggregate or endpoint: the
  three existing admin endpoints already expose list/detail/approve/reject with
  the correct rules. `/admin/moderation` switches between them.
- **Shared UI shell** in the new page: category tabs, status filter, pagination,
  unified list rows, detail drawer, status badge.
- **Reuse domain action features** inside the drawer
  (`VeterinarianModerationActions`, `PharmacyModerationActions`,
  `LivestockModerationActions`) instead of duplicating transition logic.
- **Backend audit fix** inside each owning service (not a new moderation domain):
  record one `AdminAuditEvent` per successful approve/reject in the same
  transaction, so audit rollback follows the business transaction.

## 8. Exact files likely to change

Backend:
- `veterinary/application/VeterinaryProfileService.java`
- `pharmacy/application/PharmacyBranchService.java`
- `livestock/application/LivestockListingService.java`
- corresponding unit tests (constructor wiring only)

Frontend:
- `src/pages/admin-moderation/` (new page + test)
- `src/app/router/AppRouter.tsx`
- `src/widgets/admin-layout/ui/AdminSidebar.tsx`
- possibly `src/entities/*/api.ts` only if a query key is missing (none expected)

Docs:
- this audit
- `docs/API_DESIGN.md` only if the audit contract changes (it does not)

## 9. Risks / migration considerations

- Adding `AdminAuditPort` to three service constructors touches unit tests; no
  migration is required (audit table already exists).
- Audit failure must roll back the moderation update: the audit call stays inside
  the existing `@Transactional` method and `ModerationAuditService` is
  `MANDATORY`.
- `422` vs `409` must be handled uniformly in the UI without changing existing
  domain status codes (out of scope to alter completed flows).
- Parallel-agent changes must be preserved; no shared file is rewritten.
