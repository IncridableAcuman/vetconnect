# M05.2 Checkpoint G — Admin Livestock Moderation

> Scope: administrator livestock moderation (queue, review detail, photo
> gallery, approve, reject) on `/admin/livestock`. Checkpoints A–F are
> preserved. Checkpoint H has **not** been started.
>
> Status: **COMPLETE** (one UI limitation documented in §10).

## 1. Backend API contract (verified, unchanged)

| Method | Path | Request | Response | Authorization |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/livestock?status&page&size` | `status` = `PENDING` (default) / `APPROVED` / `REJECTED` / `ALL`, `page` 0-based, `size` | `PageResponse<LivestockModerationDto>` FIFO | `hasRole('ADMIN')` |
| `GET` | `/api/v1/admin/livestock/{id}` | — | `LivestockModerationDto` | `ADMIN` |
| `POST` | `/api/v1/admin/livestock/{id}/approve` | — | `LivestockModerationDto` | `ADMIN`, reviewer from principal |
| `POST` | `/api/v1/admin/livestock/{id}/reject` | `{reason}` (trimmed 3–2000) | `LivestockModerationDto` | `ADMIN`, reviewer from principal |
| `GET` | `/api/v1/livestock/{id}/photos/{photoId}` | — | `image/*` | Public for public listings; owner/admin otherwise |

No backend change was required. `LivestockModerationDto` exposes owner id,
moderation/listing status, rejection reason, reviewer id/date, owner-blocked
flag and ordered photos (no storage keys or filesystem paths).

## 2. Admin authorization

- Route `/admin/livestock` is guarded by `RequireAuth roles={['ADMIN']}` inside
  the persistent `DashboardLayout`.
- Backend additionally enforces `@PreAuthorize("hasRole('ADMIN')")` and
  `/api/v1/admin/**` → `hasRole('ADMIN')`; the frontend never sends reviewer ids.
- App-level tests (`AdminLivestockRoutes.test.tsx`): guest → login, `USER` and
  `PROVIDER` cannot see the page, `ADMIN` can.
- Self-review (admin owning the listing) is rejected by the domain (`403`); the
  UI surfaces the backend message and does not attempt to bypass it.

## 3. Moderation queue

`AdminLivestockPage` is now a full-width queue:

- Status tabs `Kutilmoqda` / `Tasdiqlangan` / `Rad etilgan` / `Barchasi`
  (server-side filter).
- Real queue total from `PageResponse.totalElements` (no fabricated stats).
- Server pagination with range metadata (`10` per page).
- Each card: primary photo (authenticated), title, type, breed, quantity,
  price, region/district/address, creation date, moderation badge **and**
  listing-status badge, rejection reason for rejected items.
- Loading, error + retry, empty and filtered-empty states.

## 4. Review detail

Expanding a card loads `GET /admin/livestock/{id}` and shows:

- Photo gallery (ordered, primary marker) using the bearer-authenticated photo
  API (`apiGetBlob` → object URL) so hidden listings' photos can be reviewed
  without exposing storage keys or paths.
- Type, breed/gender, age/weight, owner id, phone, created date, reviewer id,
  reviewed date, owner-blocked flag, description.
- Available moderation actions.

## 5. Approval

`Tasdiqlash` opens a confirmation dialog (`ConfirmDialog`), shows a pending
state, disables duplicate submission, calls
`POST /admin/livestock/{id}/approve`, shows success feedback and invalidates
`livestockQueryKeys.all` so the queue and detail refetch. The button is only
rendered for `PENDING` listings; backend `422` conflicts are displayed.

## 6. Rejection

- `Rad etish` opens a reason form available for `PENDING` and `APPROVED`.
- Reason is trimmed; blank/whitespace and `< 3` characters are rejected before
  the request; `> 2000` is rejected with a counter shown.
- `POST /admin/livestock/{id}/reject` receives the trimmed reason.
- Backend validation/state errors are displayed; the submit is disabled while
  pending; success feedback is shown and the queue is invalidated.

## 7. Domain lifecycle (backend authoritative)

| Current | Approve | Reject | UI |
| :--- | :--- | :--- | :--- |
| `PENDING` | allowed → `APPROVED` | allowed → `REJECTED` | both actions |
| `APPROVED` | not allowed (`422`) | allowed → `REJECTED` | reject only |
| `REJECTED` | not allowed (`422`) | not allowed (`422`) | no actions; resubmission is the owner's |
| Soft-deleted | `404` | `404` | excluded from the queue; a concurrently deleted item shows a load error |

Moderation status and listing status (`ACTIVE`/`SOLD`/`INACTIVE`) are shown
separately. The frontend mirrors the rules for UX but never re-implements them
as security.

## 8. Files changed

Created:
- `frontend/src/entities/location/ui/LocationLabel.tsx`
- `frontend/src/entities/livestock/ui/LivestockStatusBadges.tsx`
- `frontend/src/app/router/AdminLivestockRoutes.test.tsx`
- `docs/M05_2_CHECKPOINT_G.md`

Modified:
- `frontend/src/pages/admin-livestock/AdminLivestockPage.tsx` + test
- `frontend/src/features/livestock-moderation/ui/LivestockModerationActions.tsx`
- `frontend/src/entities/{location,livestock}/index.ts`
- `frontend/src/features/manage-livestock/index.ts` and its owner card/detail
  imports (the two shared display components moved to entities to avoid
  feature→feature imports; no design change)
- `frontend/tsconfig.app.tsbuildinfo` (build artifact)

Removed (moved): `features/manage-livestock/ui/LivestockLocationLabel.tsx`,
`features/manage-livestock/ui/LivestockStatusBadges.tsx`.

## 9. Tests

- `AdminLivestockPage.test.tsx` (14): loading, queue data + both statuses,
  empty, API error + retry, status filters, pagination, detail retrieval +
  authenticated photo gallery, approve confirmation + success + queue
  invalidation, approval conflict `422`, no approve action when already
  approved, blank/whitespace reason, trimmed successful reject, backend
  validation error, duplicate-submission prevention.
- `AdminLivestockRoutes.test.tsx` (4): guest redirect, `USER` denied,
  `PROVIDER` denied, `ADMIN` allowed.
- All previous suites preserved.

Results:

```bash
cd frontend
npm run typecheck   # exit 0
npm run test        # 40 files, 254 tests passed
npm run build       # exit 0
```

`git diff --check`: clean (exit `0`).

## 10. Browser QA and limitations

- **Browser QA: not performed** - no browser automation is available in this
  environment. jsdom tests are not claimed as browser QA; manual checks at
  1440/1280/768/390 px remain.
- A listing deleted between queue load and detail open shows a generic
  “Batafsil ma’lumotni yuklab bo‘lmadi” message instead of a specific `404` text.
- The owner identity is shown as a UUID because no admin owner-profile endpoint
  exists; no fake name is displayed.
- Bundle-size warning (>500 kB) is pre-existing and unrelated.

## 11. Checkpoint status

Checkpoint G (admin livestock moderation) is **COMPLETE** for the required
queue, review, photo gallery, approval and rejection functionality. Checkpoint H
has **not** been started.
