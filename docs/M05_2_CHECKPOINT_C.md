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
  `updateMyListingStatus`, `resubmitMyListing`, `deleteMyListing`
  (soft-delete; added by the Checkpoint C completion pass, §13), `getOwnerStats`
  (dashboard aggregate counts, §14).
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
`PATCH .../{id}/status`, `POST .../{id}/resubmit`,
`DELETE .../{id}` (soft-delete → `204`; see §13), `GET .../stats` (owner
dashboard aggregate; §14), plus photo upload/remove/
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

- Owner soft delete: domain supported `softDelete` without an owner API
  endpoint; **now IMPLEMENTED** by the Checkpoint C completion pass (§13).
- Global moderation module, `ModerationAction` audit, and owner-block
  propagation are **M06 FUTURE**.
- Photo filesystem storage/frontend are separate checkpoints and not claimed
  here.

## 13. Checkpoint C completion pass (2026-12-06)

A re-audit against the formal Checkpoint C contract found three gaps in the
implementation above; all are now closed without touching Checkpoint A/B
behavior:

1. **Owner soft-delete endpoint** — `LivestockListingService.deleteMyListing`
   + `DELETE /api/v1/my/livestock/{id}` → `204`. Guarded like every owner op
   (pure `ADMIN` → `403`, guest → `401`, non-owner/already-deleted → `404`);
   afterwards the listing is `404` for public detail, owner get/list,
   update/status/resubmit/re-delete and admin load. Photos are retained for
   audit cleanup (Checkpoint D scope).
2. **Database-level public detail** — new `LivestockListingRepository.findPublicById`
   applies the same four predicates as the public list query
   (`APPROVED` + `ACTIVE` + unblocked + non-deleted) in the persistence
   adapter; `getPublicById` uses it (domain predicate kept as defense in depth).
3. **Owner list clamp** — `listMyListings` now clamps `size` to `1..50`
   (`clampSize`), matching the documented API contract.

Tests added: API soft-delete flow + invalid-transition `422`s
(`LivestockApiIntegrationTest`, now **19**), persistence
`findPublicById` predicates (`LivestockPersistenceIntegrationTest`, now
**10**), unit soft-delete + clamp
(`LivestockListingServiceTest`, now **12**).

Results of the completion pass: full backend suite **31 test classes,
279 tests, 0 failures, 0 errors, 0 skipped**; `git diff --check` clean.
Checkpoint D (photo storage) has **not** been started; no photo code was
modified. Unrelated uncommitted frontend work was preserved untouched.

## 14. Final verification pass (2026-12-06)

- Fixed the missing `LivestockOwnerStats` imports in `LivestockListingService`
  and `LivestockListingRepositoryAdapter` (main sources did not compile after
  the owner-stats addition).
- Added `ownerStatsAggregateListingAndModerationCounts`
  (`LivestockListingServiceTest`, now **13**), covering the
  `GET /api/v1/my/livestock/stats` aggregate: soft-deleted listings excluded;
  `active` = `listingStatus ACTIVE`, `pending`/`rejected` = moderation status,
  `sold` = listing status.
- Re-ran the complete backend suite with
  `./gradlew cleanTest test --no-daemon --no-parallel --max-workers=1 --console=plain`:
  **31 test classes, 280 tests, 0 failures, 0 errors, 0 skipped**.
- `git diff --check`: clean (exit `0`).
- Checkpoint D was not started in this pass; photo code was not modified.
