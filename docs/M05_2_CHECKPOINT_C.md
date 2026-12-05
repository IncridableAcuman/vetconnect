# M05.2 Checkpoint C — Application Services, DTOs, Controllers, Security

> Scope: audit + verification of the livestock application/API/security layer,
> plus API integration tests. Checkpoints A/B covered domain and persistence.
> Status labels: **IMPLEMENTED** = code + tests; **DESIGNED** = agreed, not
> built; **FUTURE** = later work.

## 1. Audit result

The application services, DTOs, controllers, security rules and exception
handling already existed in the repository. This checkpoint verified them
against the mission and added the missing API test coverage. No duplicate
classes or endpoints were created.

## 2. Application services (IMPLEMENTED, verified)

`LivestockListingService` (`@Transactional`):

- Public: `listPublic`, `getPublicById`.
- Owner: `createListing`, `listMyListings`, `getMyListing`, `updateMyListing`,
  `updateMyListingStatus`, `resubmitMyListing`.
- Photos: `addPhoto`, `removePhoto`, `reorderPhotos`, `setPrimaryPhoto`,
  `loadPhoto`.
- Admin: `listForModeration`, `getForModeration`, `approve`, `reject`.
- `LivestockModerationPort` contract: `approveListing`, `rejectListing`,
  `suspendByOwner`, `restoreByOwner`, `countPendingReview` (M06 wiring is
  **FUTURE**).

Owner identity is passed from `CurrentUserProvider` in the controllers; no
owner ID is read from request bodies.

## 3. DTOs and mapping (IMPLEMENTED)

`LivestockDtos`: `CreateLivestockCommand`, `UpdateLivestockCommand`,
`UpdateListingStatusCommand`, `RejectLivestockCommand`, `ReorderPhotosCommand`,
`LivestockPhotoDto`, `LivestockPublicDto`, `LivestockOwnerDto`,
`LivestockModerationDto`. Request DTOs contain no owner/reviewer/moderation
fields; public DTOs contain no moderation internals or storage keys. JPA
entities are never returned.

## 4. Public endpoints (IMPLEMENTED)

- `GET /api/v1/livestock` — filters `q`/`name`, `livestockType`, `breed`,
  `gender`, age/price ranges, `regionId`, `districtId`; `page`/`size`; `sort`.
- `GET /api/v1/livestock/{id}`.
- `GET /api/v1/livestock/{id}/photos/{photoId}` — controlled photo serving.

Visibility is enforced in the repository query: `APPROVED` + `ACTIVE` +
`is_owner_blocked=false` + `deleted_at IS NULL`. Non-public detail returns
`404`.

## 5. Owner endpoints (IMPLEMENTED)

`POST/GET /api/v1/my/livestock`, `GET/PUT /api/v1/my/livestock/{id}`,
`PATCH .../{id}/status`, `POST .../{id}/resubmit`, plus photo upload/remove/
reorder/primary. `@PreAuthorize("hasAnyRole('USER','PROVIDER')")`; own-only
(others → `404`); blocked accounts rejected by the JWT filter.

## 6. Admin endpoints (IMPLEMENTED)

`GET /api/v1/admin/livestock` (`status` default `PENDING`, `ALL`, pagination),
`GET .../{id}`, `POST .../{id}/approve`, `POST .../{id}/reject`.
`@PreAuthorize("hasRole('ADMIN')")` + `/api/v1/admin/**` URL rule; reviewer from
authentication; reviewer ≠ owner; rejection reason validated (≥3 chars).

## 7. Security summary

- Guests: public GET only; create/modify → `401`.
- `USER`/`PROVIDER`: own listings only; no IDOR; no client moderation.
- `ADMIN`: moderation; cannot self-approve.
- Blocked account: `403` for create/update even with a valid token.
- Non-owned resources return `404`, not `403`, to avoid existence leaks.
- No second authentication system; no broad `permitAll` added.

## 8. Location validation (IMPLEMENTED)

`LocationQueryPort` in the service validates region exists, district exists,
and district belongs to region. Domain only requires both UUIDs.

## 9. Exception handling (IMPLEMENTED)

Existing `GlobalExceptionHandler` + `LivestockErrors`: not found (`404`),
forbidden/self-review (`403`), validation (`400`), invalid transition (`422`),
conflict via data integrity, unknown moderation status (`400`). No second
handler; no stack traces exposed.

## 10. Tests added (this checkpoint)

Extended `LivestockApiIntegrationTest` from 11 to **17 tests**:

- public hides `PENDING`, `REJECTED`, `SOLD`, `INACTIVE`, soft-deleted and
  owner-blocked listings in list/detail;
- public filters (type, price), sorting and pagination metadata;
- owner list scoping;
- blocked account cannot create/modify;
- DTO validation (quantity, blank title, unknown enum);
- admin queue status filtering + unknown status `400`;
- nonexistent district rejection and valid location acceptance (existing
  region/district test expanded).

Existing tests (owner/guest/provider creation, IDOR, spoofed fields,
self-moderation, rejection/resubmission, reapproval, location mismatch,
photo limit/oversize) remain unchanged and passing.

## 11. Results

- Livestock suite: **17 API + 7 migration + 9 persistence + 10 service + 3
  validator + 45 domain tests, all passing**.
- Full backend suite: **31 test classes, 274 tests, 0 failures, 0 errors**.
- `git diff --check`: only the pre-existing trailing whitespace in
  `frontend/src/app/auth-flow.test.tsx` (unrelated).

## 12. Remaining limitations

- Owner soft delete: domain supports `softDelete`, but no owner API endpoint is
  defined by M05.1 → **FUTURE**.
- Global moderation module, `ModerationAction` audit, and owner-block
  propagation are **M06 FUTURE**.
- Photo filesystem storage/frontend are separate checkpoints and not claimed
  here.
