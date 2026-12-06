# M05.2 Checkpoint F — Owner Livestock Management Dashboard

> Scope: owner-facing livestock listing management on `/profile/listings`
> (dashboard, statistics, filters, pagination, detail, create, edit, photos,
> status actions, resubmit, soft delete). Checkpoints A–D (backend) and E
> (marketplace frontend) are preserved. Checkpoint G (admin moderation) has
> **not** been started.
>
> Status labels: **COMPLETE** = implemented and verified by executed tests;
> **PARTIAL** = implemented with a documented limitation; **MISSING**;
> **BLOCKED**.

## 1. Functional audit

| Feature | Required behavior | Status | Evidence |
| :--- | :--- | :--- | :--- |
| Owner dashboard | View own listings | **COMPLETE** | `MyLivestockPage` + `GET /my/livestock`; tests |
| Statistics | Real statistics from the backend | **COMPLETE** | `GET /my/livestock/stats` → 4 stat cards (never derived from the loaded page) |
| Filters | Filter by status | **PARTIAL** | Backend list endpoint has **no status filter**; tabs filter loaded items. Filtered tabs request the maximum page (50) and show an explicit note when more exist |
| Pagination | Server pagination | **COMPLETE** | `page`/`size` query params; `PageResponse` metadata; prev/next |
| Listing detail | Owner listing details | **COMPLETE** | `/profile/listings/:id` (`LivestockOwnerViewPage`) |
| Create | Create a listing | **COMPLETE** | `/profile/listings/new` (`LivestockCreateWorkspace`) |
| Edit | Edit an existing listing | **COMPLETE** | `/profile/listings/:id/edit` (`LivestockEditPage`) |
| Photo upload | Real API upload | **COMPLETE** | `POST /my/livestock/{id}/photos` (multipart `file`) |
| Photo delete | Real API delete | **COMPLETE** | `DELETE /my/livestock/{id}/photos/{photoId}` |
| Photo reorder | Persist order | **COMPLETE** | `PUT /my/livestock/{id}/photos/reorder` |
| Primary photo | Choose primary | **COMPLETE** | `POST /my/livestock/{id}/photos/{photoId}/primary` |
| Activate | Activate when allowed | **COMPLETE** | `PATCH .../status` `{listingStatus:'ACTIVE'}` |
| Deactivate | Deactivate when allowed | **COMPLETE** | `PATCH .../status` `{listingStatus:'INACTIVE'}` |
| Resubmit | Resubmit rejected listing | **COMPLETE** | Action only for `REJECTED`; `POST .../resubmit` |
| Soft delete | Delete listing | **COMPLETE** | Confirmation dialog; `DELETE .../{id}` → 204 |

## 2. Backend API contract (verified against controllers/DTOs)

| Method | Path | Request | Response | Auth |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/my/livestock` | `CreateLivestockCommand` | `201 LivestockOwnerDto` | `USER`/`PROVIDER` |
| `GET` | `/api/v1/my/livestock?page&size` | — | `PageResponse<LivestockOwnerDto>` | `USER`/`PROVIDER` |
| `GET` | `/api/v1/my/livestock/stats` | — | `LivestockOwnerStats{total,active,pending,sold,rejected}` | `USER`/`PROVIDER` |
| `GET` | `/api/v1/my/livestock/{id}` | — | `LivestockOwnerDto` | owner |
| `PUT` | `/api/v1/my/livestock/{id}` | `UpdateLivestockCommand` | `LivestockOwnerDto` | owner |
| `PATCH` | `/api/v1/my/livestock/{id}/status` | `{listingStatus}` | `LivestockOwnerDto` | owner |
| `POST` | `/api/v1/my/livestock/{id}/resubmit` | — | `LivestockOwnerDto` | owner |
| `DELETE` | `/api/v1/my/livestock/{id}` | — | `204` | owner |
| `POST` | `/api/v1/my/livestock/{id}/photos` | multipart `file` | `201 LivestockPhotoDto` | owner |
| `DELETE` | `/api/v1/my/livestock/{id}/photos/{photoId}` | — | `204` | owner |
| `PUT` | `/api/v1/my/livestock/{id}/photos/reorder` | `{orderedPhotoIds}` | `LivestockPhotoDto[]` | owner |
| `POST` | `/api/v1/my/livestock/{id}/photos/{photoId}/primary` | — | `LivestockPhotoDto` | owner |
| `GET` | `/api/v1/livestock/{id}/photos/{photoId}` | — | `image/*` | public for public listings; owner/admin otherwise |

Errors use the existing `ApiErrorResponse{code,message,details}` envelope and
`400/401/403/404/409/413/415/422` statuses. The frontend sends only
owner-editable fields (never `ownerUserId`, moderation or reviewer fields).

## 3. Owner dashboard

`/profile/listings` (`MyLivestockPage`) inside the unchanged `DashboardLayout`:

- Breadcrumb `Bosh panel / Mening e'lonlarim`, title, description and
  `+ Yangi e'lon` primary action.
- Four real statistics: Jami, Faol, Moderatsiyada, Rad etilganlar.
- Filter tabs: Barchasi, Moderatsiyada, Tasdiqlangan, Rad etilgan, Faol, Nofaol,
  Sotilgan (moderation and listing status kept separate).
- Owner cards: primary photo (authenticated preview with fallback), title, type,
  quantity, price, region/district/address, creation date, both status badges,
  rejection reason and actions (view, edit, resubmit, activate/deactivate,
  delete).
- Loading, error + retry, empty and filtered-empty states; success/error notices.

## 4. Create / edit workflows

- **Create** (`/profile/listings/new`): premium sectioned form
  (`LivestockCreateWorkspace`) with required/optional markers, counters, UZS-only
  price, region→district dependency, loading/error states for locations, draft
  preview, honest moderation guidance, dirty-form cancel confirmation.
  On success the real listing id is used to upload photos; partial photo failure
  is reported and can be retried without recreating the listing.
- **Edit** (`/profile/listings/:id/edit`): fetches the listing, populates the
  form, preserves/manages photos, warns that sensitive edits of an approved
  listing return it to moderation, and explains resubmission for rejected ones.

## 5. Photo management

Reuses the Checkpoint D backend. Frontend rules mirror the backend: JPEG/PNG/
WebP, ≤5 MB, ≤5 photos, drag & drop, sequential upload, pending state, upload
errors, primary badge, reorder, set primary, remove, broken-image fallback.
Previews of non-public listings are loaded with the bearer token via
`apiGetBlob` and object URLs (`<img>` cannot send Authorization headers); public
pages use origin-resolved URLs. No base64, no storage keys, no filesystem paths.

## 6. State transitions

| State | UI actions |
| :--- | :--- |
| `PENDING` | Edit, deactivate/activate, delete |
| `APPROVED` | Edit (sensitive edit → `PENDING`), deactivate/activate, delete |
| `REJECTED` | Edit, **resubmit**, deactivate/activate, delete |
| `ACTIVE` | Deactivate |
| `INACTIVE` / `SOLD` | Activate |
| Soft-deleted | Invisible; every owner mutation returns `404` |

Moderation status and listing status are displayed and acted on separately.
Invalid transitions surface the backend `422` message instead of being hidden by
optimistic UI. Backend `404/409/413/415` responses are mapped to clear messages.

## 7. Security

- Owner identity is resolved server-side from the JWT; the frontend never sends
  owner or reviewer ids.
- `USER`/`PROVIDER` only (`RequireAuth roles`), admin moderation endpoints are
  never called from owner UI.
- Non-owned listings return the standard `404`; the UI shows “topilmadi”.
- Hidden buttons are not treated as security - the backend stays authoritative.

## 8. Defects found and fixed in this audit

1. **`apiClient` treated `204 No Content` as an error** - photo/listing delete
   would report failure after a successful backend delete. Fixed; covered by
   `apiClient.test.ts`.
2. **Photo urls were not origin-resolved** - in local dev (`5173` SPA, `8080`
   API) images pointed at Vite. Fixed via `resolvePhotoUrl`.
3. **Owner previews of non-public photos were unauthenticated** - `<img>` cannot
   send the bearer token. Fixed via `apiGetBlob` + `LivestockPhotoImage`.
4. **District was cleared when the edit form loaded** - the region `useEffect`
   ran after `reset()`. Fixed: clearing happens only on user region change.

## 9. Tests

Added/updated during F:

- `MyLivestockPage.test.tsx` (9): loading, retrieval with real statistics and
  separate badges, filters, empty, API error + retry, server pagination,
  confirmed soft delete, resubmit + status toggle, creation workspace navigation.
- `LivestockOwnerPages.test.tsx` (6): owner detail data, status action,
  confirmed delete → list, edit population + reapproval message, update payload
  (no owner/moderation fields), validation errors.
- `LivestockPhotoManager.test.tsx` (6): render, max 5, unsupported type,
  oversized file, real upload endpoint, remove/primary endpoints.
- `apiClient.test.ts` (3): 204 success, error envelope, JSON success.
- `photoUrl.test.ts` (3): origin resolution, passthrough, API path conversion.
- `LivestockCreateWorkspace.test.tsx` (7) and `livestockSchema.test.ts` (15)
  from the premium redesign remain green.

## 10. Results

Executed:

```bash
cd frontend
npm run typecheck   # exit 0
npm run test        # 39 files, 239 tests passed
npm run build       # exit 0 (Vite production build)
```

`git diff --check`: clean (exit `0`).

## 11. Browser verification

**Not performed.** No browser automation tooling is available in this
environment; jsdom tests are not claimed as browser QA. Manual visual checking at
1440/1280/768/390 px remains to be done.

## 12. Remaining limitations

- Status filters are client-side because the backend list endpoint exposes no
  status filter; filtered tabs operate on the newest 50 listings with a visible
  note.
- No per-file retry button: a failed upload can be retried by selecting the file
  again (the listing is never recreated).
- If the user cancels on the photo step, the listing already created remains
  (it can be soft-deleted from the list); the backend offers no cancel-create
  contract.
- Upload percentage is not shown - the `fetch`-based client has no upload
  progress; a pending state is shown instead.
- Bundle size warning (>500 kB) is pre-existing and unrelated.

## 13. Checkpoint F status

**COMPLETE** for the owner dashboard, detail, create, edit, photo management,
status actions, resubmit and soft delete. The only **PARTIAL** item is the
server-side status filter, which is limited by the existing backend contract and
is documented above. Checkpoint G (admin moderation) has **not** been started.
