# M05.2 Checkpoint B — Migration 007 + Persistence

> Scope: database migration `007`, JPA persistence adapters and PostgreSQL 16
> integration tests. Application services, controllers, photo filesystem storage
> and frontend are **not** part of this checkpoint. Status labels:
> **IMPLEMENTED** = code + tests; **DESIGNED** = agreed, not built; **FUTURE** =
> later milestone.

## 1. Migration 007 audit

`backend/src/main/resources/db/changelog/changes/007-create-livestock-tables.yaml`
already existed and is included in `db.changelog-master.yaml`. `001`–`006` are
untouched. The original changesets were reviewed and left unchanged for
Liquibase checksum stability:

- `007-create-livestock-listings-table` **IMPLEMENTED**
- `007-create-livestock-listing-photos-table` **IMPLEMENTED**
- `007-livestock-photo-order-unique-and-public-type-index` **IMPLEMENTED (added in Checkpoint B)**

## 2. Schema

### `livestock_listings` (IMPLEMENTED)

UUID PK; `owner_user_id` → `users`; title/description; `livestock_type`,
`gender`, `breed`, `age_in_months`, `weight_kg`, `quantity`, `price`,
`currency` (UZS-only), `region_id`/`district_id` FKs, optional `address`,
`contact_phone`; `moderation_status` + `listing_status` (independent);
`rejection_reason`, `reviewed_by`, `reviewed_at`, `is_owner_blocked`,
`created_at`/`updated_at` TIMESTAMPTZ, `deleted_at` soft delete.

CHECKs: type, gender, age 0–600, weight ≥ 0, quantity 1–10 000, price ≥ 0,
currency, moderation, listing status.

### `livestock_listing_photos` (IMPLEMENTED)

UUID PK; `listing_id` → `livestock_listings` `ON DELETE CASCADE`;
`storage_key` unique; `content_type` (JPEG/PNG/WebP); `size_bytes` (1–5 MB);
`display_order`; `is_primary`; `created_at`. Max 5 photos remains an
application/domain rule.

## 3. Constraints and indexes

- `uq_livestock_listing_photos_storage_key` — unique storage key.
- `uq_livestock_listing_photos_one_primary (listing_id) WHERE is_primary` — one primary.
- `uq_livestock_listing_photos_listing_order (listing_id, display_order) DEFERRABLE INITIALLY DEFERRED` — unique ordering checked at commit; replaces the non-unique order index.
- Public search: `(region_id,district_id,livestock_type,created_at DESC)`, `LOWER(title)`, `price`, and `(livestock_type,created_at DESC)`, all partial on `APPROVED + ACTIVE + unblocked + non-deleted`.
- Owner: `(owner_user_id,created_at DESC) WHERE deleted_at IS NULL`.
- Moderation: pending FIFO + status FIFO, both non-deleted.

## 4. Rollback

Each changeset defines rollback. Table rollback drops photos before listings
(FK order). The follow-up rollback drops the type index, recreates the old
non-unique photo-order index, then drops the unique ordering constraint.
Destructive rollback is **DESIGNED/verified structurally**, not executed against
the shared Testcontainers database because it would break concurrent tests.

## 5. Persistence (IMPLEMENTED)

- `LivestockListingRepositoryAdapter` — Spring Data JPA + `Specification`.
- `LivestockPhotoRepositoryAdapter` — ordered photos, count, delete by listing.
- `SpringDataLivestockListingRepository`, `SpringDataLivestockPhotoRepository`.
- Domain ports stay in `livestock.domain`; no JPA in controllers/services.

## 6. Query visibility

Public: `moderation_status=APPROVED` **and** `listing_status=ACTIVE` **and**
`is_owner_blocked=FALSE` **and** `deleted_at IS NULL`, always applied before
filters. Owner: scoped by authenticated `owner_user_id`, non-deleted. Moderation:
non-deleted, optional status, FIFO. Sort is whitelisted with an `id` tiebreaker.

## 7. Tests (IMPLEMENTED)

- `LivestockMigrationIntegrationTest` (7): columns, CHECKs, FKs, indexes, no
  unique owner, photo constraints, deferrable ordering, public type index.
- `LivestockPersistenceIntegrationTest` (9): full mapping, public visibility,
  owner scoping, filters/pagination/sort, moderation queue, photo ordering and
  primary, delete-by-listing, cascade, storage-key/order/primary invariants.
- PostgreSQL 16 via Testcontainers. No H2.

## 8. Results

- Checkpoint tests: 16 passed (7 migration + 9 persistence).
- Full backend suite: **31 test classes, 268 tests, 0 failures, 0 errors**.
- `git diff --check`: only a pre-existing trailing whitespace in
  `frontend/src/app/auth-flow.test.tsx` (unrelated work, not modified).

## 9. Remaining limitations

- Rollback is not exercised destructively in the shared test database (**DESIGNED**).
- Owner-block propagation from M06 is **FUTURE**; the column and query predicate exist.
- Max-5 photos is application/domain enforced, not a DB trigger.
- Application services, controllers, photo storage and frontend are outside
  Checkpoint B and are not claimed here.
