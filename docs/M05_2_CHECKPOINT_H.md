# M05.2 Checkpoint H — End-to-End Integration & MVP Stability Audit

> Scope: end-to-end verification of Identity & Access, Veterinary, Pharmacy,
> Livestock, Public Marketplace, Owner Dashboard, Admin Moderation and Photo
> Storage; no new business capability was developed.
>
> Status: **COMPLETE WITH DOCUMENTED LIMITATIONS**

## 1. Initial working tree

- Branch `main`, last commits: `af442a1 livestock added`, `2c5e5a2 livestock added`, `1b94ef6 checkpoint d complated`.
- `git status --short` → empty; `git diff --stat` → empty; `git diff --check` → exit `0`. The tree was clean before the audit.
- Nothing was reset, cleaned, stashed or checked out during this checkpoint.

## 2. Existing concurrent sessions

- No uncommitted work existed at the start (see §1).
- During the audit a concurrent agent wrote to the same tree (not touched by me):
  - modified `frontend/src/app/router/AppRouter.tsx`
  - new `frontend/src/pages/admin-dashboard/`
  - new `frontend/src/widgets/admin-layout/`
  - new `frontend/src/shared/ui/loading.tsx`
  - new `docs/ADMIN_DASHBOARD_UI.md`
  - (the set kept growing while this audit ran; it is the concurrent session's work)
- These changes were preserved untouched; my changes are limited to the two
  backend files in §17. Docker containers (`vetconnect-postgres`,
  `vetconnect-backend`, `vetconnect-frontend`) were stopped at the start and
  were left stopped again after testing. Volumes were never removed.

## 3. Baseline test results

| Suite | Baseline (Checkpoint G / docs) | Re-measured before changes |
| :--- | :--- | :--- |
| Backend | 33 classes, 296 tests (Checkpoint D doc; stored JUnit XML) | **33 classes, 296 tests, 0 failures, 0 errors, 0 skipped** |
| Frontend | 40 files, 254 tests (`M05_2_CHECKPOINT_G.md`) | **40 files, 254 tests passed** |
| Frontend typecheck | exit 0 | exit 0 |
| Frontend build | exit 0 | exit 0 |

No test was removed, skipped or weakened.

## 4. Authentication E2E (Flow A)

Executed over HTTP against the Docker stack (real PostgreSQL 16, real Spring
Security/JWT), plus browser login via the real UI.

| Check | Result |
| :--- | :--- |
| Register with invalid payload (bad phone, short password, blank names) | `400 VALIDATION_ERROR` |
| Register valid | `201`, roles = `USER` only |
| Duplicate phone | `409` |
| Login correct / wrong password | `200` / `401` |
| `GET /users/me` with token / without token | `200` / `401` |
| Refresh cookie | `HttpOnly`, `Path=/api/v1/auth`, `SameSite=Lax` |
| Refresh without `X-CSRF-Protection` header | `403` |
| Refresh with header but foreign `Origin` | `403` |
| Refresh rotation | first `200`, second `200` with a new cookie |
| Replay of consumed refresh token | `401`, entire token family revoked |
| Family token after replay | `401` |
| Logout | `204`, cookie cleared |
| Refresh after logout | `401` |
| Blocked account (`account_status=BLOCKED` in DB) | existing access token → `403 ACCOUNT_BLOCKED`; login → `403`; refresh (fresh family) → `403 ACCOUNT_BLOCKED` |
| CORS | allowed origin echoed with `Access-Control-Allow-Credentials: true`; `http://evil.example` not echoed |

BCrypt hashing is used (`BCryptPasswordEncoder(12)`); access tokens are kept in
memory by the frontend and the refresh token only in the HttpOnly cookie. No
credential or token was written to the report logs.

## 5. Veterinary E2E (Flow B)

| Check | Result |
| :--- | :--- |
| `USER` accesses `/provider/veterinary-profile/me` | `403` |
| Provider application submitted and approved by `ADMIN` | `201` / `200`; role resolved per request |
| Approved provider creates profile | `201`, starts `PENDING` |
| Pending profile in public list / public detail | absent / `404` |
| Admin sees pending detail | `200`, `reviewedBy` empty before review |
| Admin approve | `200`; `reviewedBy` = authenticated admin |
| Approved profile public detail | `200` |
| Re-approve | `422 INVALID_STATE_TRANSITION` |
| District from another region | `400 VALIDATION_ERROR` |
| Unknown region id | `400 VALIDATION_ERROR` |

Frontend: `/veterinarians`, `/veterinarians/:id`, `/provider/veterinary-profile`,
`/admin/veterinarians` rendered with no console errors at all four viewports
(public) / 1440×900 (provider/admin); loading/empty/error/retry states are covered
by `VeterinariansPage.test.tsx`, `VeterinarianDetailPage.test.tsx`,
`ProviderVeterinaryProfilePage.test.tsx`, `AdminVeterinariansPage.test.tsx`.

## 6. Pharmacy E2E (Flow C)

| Check | Result |
| :--- | :--- |
| One provider creates two branches | `201` / `201` |
| Provider list contains both | yes |
| Pending branch public detail | `404` |
| Admin approves branch 1 | `200`, reviewer from principal |
| Branch 1 public detail | `200` |
| Branch 2 (pending) public detail | still `404` |
| Non-owner `PROVIDER` GET / PUT branch | `404` / `404` (no IDOR) |
| `USER` on provider endpoint | `403` |

Public listing supports region/district filtering and pagination through the
shared page contract; detail hides provider/moderation fields
(`PharmacyPublicDto`). No medicine ordering, inventory or payment was added.

## 7. Livestock E2E (Flow D)

| Check | Result |
| :--- | :--- |
| Create listing | `201`, `PENDING` + `ACTIVE`, appears in owner dashboard |
| Public list/detail while pending | absent / `404` |
| Foreign owner GET / PUT / DELETE / status | `404` / `404` / `404` / `404` |
| PNG upload | `201`; response `{id,url,displayOrder,primary}` contains **no storage key**; first photo primary |
| Fake JPEG (wrong magic bytes) | `415 UNSUPPORTED_MEDIA_TYPE` (documented contract) |
| 6 MB upload | `413` |
| 6th photo | `422 TOO_MANY_PHOTOS` (documented contract) |
| Reorder with incomplete id set | `422 INVALID_PHOTO` |
| Delete photo | `204`, remaining photos renumbered, primary preserved |
| Owner preview of pending photo | `200` |
| Guest / admin on pending photo | `404` / `200` |
| Admin approves | `200`; public detail `200`; guest photo `200` |
| Region filter | listing included; unknown region → empty page |
| Sensitive owner edit of approved listing | returns to `PENDING`, hidden from public |
| `ACTIVE → INACTIVE`, `ACTIVE → SOLD` | `200`; `SOLD` hidden from public |
| Reject approved listing, then owner resubmit | `REJECTED` → `PENDING` |
| Soft delete | `204`; owner detail `404`; admin detail `404` |
| Mass assignment (`ownerUserId`, `moderationStatus`, `reviewedBy`, `isOwnerBlocked`) | ignored; owner = principal, status `PENDING` |

## 8. Location integration

- Single shared kernel: `shared/location` (`LocationQueryPort`), used by
  veterinary, pharmacy and livestock services; frontend uses one
  `entities/location` API (`/locations/regions`, `/locations/regions/{id}/districts`).
- Seed: 14 regions and 175 districts (`002-seed-uzbekistan-geo.sql`).
- Invalid region id → `400 VALIDATION_ERROR` on profile/branch/listing writes.
- District belonging to another region → `400 VALIDATION_ERROR`.
- Unknown district → `400 VALIDATION_ERROR`.
- Public filtering with an unknown region id → empty result, not an error.
- Public DTOs include server-resolved `regionNameUz` / `districtNameUz`; empty
  labels degrade to `null`/`'—'` in the UI, not crashes.
- `LocationLabel` is used where an entity only carries scalar ids (owner/admin
  livestock views); forms across all three modules reuse the same query keys.
- No new location table or duplicate service was created.

## 9. Security cross-module audit

| Action | Guest | USER | PROVIDER | ADMIN |
| :--- | :--- | :--- | :--- | :--- |
| Public veterinary / pharmacy / livestock | allow | allow | allow | allow |
| Create livestock | `401` | allow | allow (USER capability retained) | denied by owner endpoint policy |
| Manage own listing / branch / profile | `401` | own only | own only | existing policy (`404`/`403`) |
| Admin moderation | `401` | `403` | `403` (route guard + `hasRole('ADMIN')`) | allow |

Verified findings:

- **IDOR**: foreign GET/PUT/DELETE on livestock → `404`; foreign pharmacy branch
  → `404`; owner ids come from the principal only.
- **Broken access control**: `/admin/**` requires `ADMIN`; provider endpoints
  require `PROVIDER`; owner livestock endpoints require `USER`/`PROVIDER`.
- **Owner/reviewer spoofing**: no request DTO contains owner or reviewer ids;
  injected JSON fields are ignored.
- **Mass assignment**: verified on livestock create (see §7).
- **Blocked account**: enforced on every request from the DB, on login and refresh (§4).
- **Deleted resources**: soft-deleted listings/photos behave as absent (`404`).
- **Public data leakage**: public DTOs exclude owner, moderation, reviewer,
  blocked flag, deleted flag and storage keys (asserted by integration tests).
- **Private photos**: guest cannot fetch hidden listing photos; owner/admin can.
- **CSRF**: custom header + Origin allowlist enforced on refresh/logout.
- **Refresh token reuse**: replay revokes the whole family.
- No authorization bypass was found in the audited surface.

## 10. API contract audit

- Envelopes match: `ApiResponse<T>`, `PageResponse<T>`, `ApiErrorResponse`
  (frontend `shared/types/api.ts` ↔ backend `shared/api`).
- Every path/method the frontend calls exists in the backend controllers;
  pagination is 0-based on both sides; enum values match
  (`PENDING/APPROVED/REJECTED`, `ACTIVE/SOLD/INACTIVE`, livestock types/genders,
  `CATTLE/…/OTHER`, `MALE/FEMALE/MIXED`).
- `apiClient`, `apiGetBlob`, `resolvePhotoUrl`/`toApiPath`, TanStack query keys
  and invalidation (`livestockQueryKeys.all` after moderation) were checked.
- `204 No Content` is handled as success (delete/logout).
- Multipart upload sends the field name `file` and no manual `Content-Type`.
- Minor observations (not changed):
  - `isOwnerBlocked` naming is inconsistent across modules (veterinary DTO uses
    `ownerBlocked`; pharmacy/livestock use `isOwnerBlocked`). The frontend
    pharmacy model already tolerates both.
  - `apiPostForm` does not retry once after a `401` refresh, unlike `apiGet` /
    `apiGetBlob`; a photo upload right after token expiry can fail once.
  - The admin provider-application API
    (`/admin/identity/provider-applications`) has no frontend consumer yet.
- No backend contract was changed.

## 11. Database & storage audit

- Liquibase runs from `001`–`007` on PostgreSQL 16; the full Testcontainers
  suite applied them on a clean database (33 classes, 296 tests).
- Foreign keys, `CHECK` constraints, partial public indexes, photo `UNIQUE
  (listing_id, display_order) DEFERRABLE` and the one-primary partial unique
  index are present in `007-create-livestock-tables.yaml`.
- Audit fields (`created_at`, `updated_at`), soft delete (`deleted_at`) and
  transaction boundaries (`@Transactional` on service use cases) verified by
  code review and persistence tests.
- Docker Compose health checks: postgres `healthy`, backend `healthy`,
  frontend `healthy` (`HTTP 200` on `:5173`).
- Photo persistence across a real backend container restart:

| Step | Result |
| :--- | :--- |
| Upload PNG | `201` |
| Owner fetch before restart | `200`, md5 `ee76702403cd15dbc71587365494cbe5` |
| Stored files in `livestock_photos` volume | 5 |
| `docker restart vetconnect-backend` | healthy again |
| Owner fetch after restart | `200`, identical md5 |
| Stored files after restart | 5 |

The PostgreSQL volume and the livestock photo volume were preserved; no volume
or database was dropped.

## 12. Frontend integration & UI

Pages exercised with a real browser: landing, login, register, veterinary
directory + detail, pharmacy directory + detail, livestock marketplace +
detail, owner profile/overview/listings/settings, create-listing form, admin
veterinarians/pharmacies/livestock, 404, guest redirect to login, mobile owner
dashboard.

- Loading/error/empty/retry/auth-failure behavior is covered by the 40 jsdom
  suites (e.g. `AdminLivestockPage.test.tsx`, `MyLivestockPage.test.tsx`,
  `LivestockCreateWorkspace.test.tsx`, `apiClient.test.ts`, `RequireAuth.test.tsx`).
- FSD audit: no `feature → feature` imports; `entities` and `shared` never
  import from higher layers; widgets import features (allowed direction).
  No refactoring was performed.

## 13. Browser QA

Performed with real Firefox (Playwright build `firefox-1466`, driven by
`playwright-core@1.49.1` installed outside the repository in `/tmp`). Viewports:
**1440×900, 1280×800, 768×1024, 390×844**.

- **108 checks passed, 0 failed**:
  - no horizontal overflow on any tested page/viewport;
  - no runtime or console errors;
  - guest `/profile` → `/login?redirect=%2Fprofile`;
  - admin login through the UI and all three admin pages render;
  - owner registration/login through the UI and owner pages render;
  - create-listing form renders 13 inputs.
- Screenshots were saved under `/tmp/opencode/shots` (not committed).
- jsdom tests were not counted as browser QA; this section is real-browser QA.

## 14. Performance observations

- Potential N+1: livestock list/moderate mapping performs one photo query plus
  region/district lookups per item; veterinary and pharmacy do two location
  lookups per item. A 20-item page can issue ~60 queries. `LocationQueryService`
  has no cache. No optimization was made (reference data is small and caching
  would be a wider change).
- Frontend bundle: `index-0_UurHsS.js` 706.59 kB (gzip 186.23 kB) with the
  pre-existing >500 kB Vite warning; no code splitting.
- Photo serving loads the file into memory (max 5 MB) and the frontend revokes
  object URLs on unmount.
- Duplicate form submissions are disabled while pending in moderation/owner
  flows (covered by tests); no duplicate-submission defect was observed.
- Backend unhandled exceptions are mapped to a generic `500` envelope by
  `GlobalExceptionHandler` without leaking stack traces.

## 15. Bugs found

| # | Finding | Severity | Status |
| :--- | :--- | :--- | :--- |
| 1 | Hidden (pending/rejected/inactive) listing photos were served with `Cache-Control: public, max-age=86400` even to the owner/admin preview, allowing a shared cache to store non-public images. | Low | **Fixed** |
| 2 | Documentation drift: `SECURITY.md` / `ARCHITECTURE.md` describe `/api/v1/admin/moderation/**` user block/unblock, but the Moderation module is an empty placeholder (`UserModerationPort` exists, nothing invokes it). | Medium (doc/feature gap) | Documented, not implemented (M06 scope) |
| 3 | No admin frontend for provider-application review, although the backend endpoint exists. | Medium (feature gap) | Documented |
| 4 | N+1 location/photo lookups on list endpoints. | Low | Documented |
| 5 | `apiPostForm` does not retry after a `401` refresh. | Low | Documented |
| 6 | `isOwnerBlocked` vs `ownerBlocked` naming inconsistency across module DTOs. | Info | Documented |

No critical or high-severity vulnerability, data leak or broken E2E flow was found.

## 16. Bugs fixed

Bug 1: `PublicLivestockController.photo` now returns
`Cache-Control: public, max-age=86400` only for guests (who can only reach
publicly visible photos) and `private, max-age=86400` for authenticated callers
(owner/admin previews). Regression assertions were added to
`LivestockApiIntegrationTest.publicPhotoRetrievalFollowsListingVisibility`
(public response contains `public`; owner preview contains `private` and not
`public`). The targeted test class and the full suite pass.

## 17. Files changed

Mine:

- `backend/src/main/java/com/vetconnect/livestock/infrastructure/web/PublicLivestockController.java`
- `backend/src/test/java/com/vetconnect/integration/LivestockApiIntegrationTest.java`
- `docs/M05_2_CHECKPOINT_H.md` (this document)

Build artifact regenerated by running the frontend build/typecheck (tracked in git
from before): `frontend/tsconfig.app.tsbuildinfo`.

Concurrent agent work, preserved and not modified by me:
`frontend/src/app/router/AppRouter.tsx` (modified),
`frontend/src/pages/admin-dashboard/`, `frontend/src/widgets/admin-layout/`,
`frontend/src/shared/ui/loading.tsx`, `docs/ADMIN_DASHBOARD_UI.md` (untracked).

## 18. Backend test results

```bash
cd backend
./gradlew test bootJar
# BUILD SUCCESSFUL in 53s
# 33 test classes, 296 tests, 0 failures, 0 errors, 0 skipped
# artifact: backend/build/libs/vetconnect-backend-0.1.0-SNAPSHOT.jar
# exit 0
```

Integration tests run against PostgreSQL 16 via Testcontainers (Docker).

## 19. Frontend test results

```bash
cd frontend
npm run test
# Test Files  40 passed (40)
#      Tests  254 passed (254)
# exit 0
```

## 20. Typecheck / build

```bash
cd frontend
npm run typecheck   # exit 0
npm run build       # exit 0 (only the pre-existing >500 kB chunk warning; 706.59 kB / 186.23 kB gzip)
```

Repository checks after the changes:

```bash
git diff --check    # exit 0
git status --short  # my 2 backend files + build artifact + concurrent agent files
git diff --stat     # 4 tracked files (2 mine, 2 concurrent/artifact)
```

## 21. Remaining limitations

- User block/unblock admin API and owner-content suspension are not implemented
  (M06 Moderation module is a placeholder); blocking was verified by changing
  `account_status` directly, and auth enforcement works.
- No frontend admin page for provider applications.
- N+1 location/photo lookups and the single large frontend bundle remain.
- Browser QA used a Playwright Firefox cached outside the repo; it is not part
  of project dependencies and screenshots were not committed.
- A `403 ACCOUNT_BLOCKED` keeps the frontend in its current session until the
  next navigation/refresh; the backend restriction is immediate.
- The concurrent agent's admin-dashboard changes were outside this audit and are
  not evaluated here.

## 22. Release readiness

**READY FOR MVP RELEASE WITH DOCUMENTED LIMITATIONS.**

Evidence: full backend (296) and frontend (254) suites pass, typecheck and both
builds exit `0`, all required E2E flows (auth, veterinary, pharmacy, livestock,
photos, moderation, location, owner dashboard, admin) were exercised against a
real PostgreSQL-backed stack, real-browser QA passed 108/108 checks at four
viewports, and photo persistence survived a backend container restart. The
remaining limitations are known feature gaps (M06 moderation UI/API, admin
provider-application screen) and low-risk performance/UX observations, not
release blockers for the current MVP scope.
