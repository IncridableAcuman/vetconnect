# VetConnect — M05.1 Livestock Marketplace Foundation

> **M05.1 (design) + M05.2 (implemented).** M05.1 produced this foundation design-only. **M05.2 has now implemented** `com.vetconnect.livestock` + `livestock_listings` + `livestock_listing_photos` + `007` + APIs + `LivestockPhotoStoragePort` + frontend (see `docs/DATABASE_DESIGN.md`, `docs/API_DESIGN.md`, `docs/SECURITY.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT_ROADMAP.md`). **No M06.** The **M05.1 DESIGNED** marks below are historical; current state is tracked as IMPLEMENTED.
>
> **Preserve M01–M04.** Identity, Veterinary, Pharmacy, shared kernel, existing `PENDING→APPROVED/REJECTED` conventions, `ApprovalStatus` usage, `LocationQueryPort`, `ApiResponse`/`PageResponse`/`ApiErrorResponse`, security, and existing migrations `001`–`006` are unchanged.
>
> **Clearly distinguished status labels used throughout:**
> - **IMPLEMENTED (M01–M04):** exists in code + tests.
> - **M05.1 DESIGNED:** contract designed here; not built.
> - **M05.2 FUTURE:** implementation work for the next milestone.
> - **M06 (FUTURE):** unified Moderation module; **not** started here.

---

## 1. Existing architecture inspected (evidence, not assumption)

| Area | Finding (verified in repo) |
| :--- | :--- |
| Modules | `com.vetconnect.{identity, veterinary, pharmacy, livestock, moderation, shared}`; modular monolith; `{api,application,domain,infrastructure}`; ArchUnit enforces no cycles + `api`-only cross-module imports + no cross-module repositories. |
| `com.vetconnect.livestock` | **Skeleton only**: `api/domain/application/infrastructure/package-info.java`. **Nothing implemented.** `package-info` currently says "implemented in M04" — **inaccurate**; M04 was Pharmacy; livestock is **M05.1 designed / M05.2 implementation**. |
| Shared kernel | `shared.api` `ApiResponse<T>`,`PageResponse<T>`,`ApiErrorResponse`,`ApiErrorDetail`; `GlobalExceptionHandler`; `BusinessException`/`ResourceNotFoundException`; `CurrentUserProvider`/`AuthenticatedUser`; `JpaAuditingConfig`; `BaseAuditableEntity`. |
| Location | `LocationQueryPort` (`findAllRegions`,`findDistrictsByRegionId`,`findRegionById`,`findDistrictById`,`isDistrictInRegion`); `Region`,`District`; `/api/v1/locations/**`; scalar `regionId`/`districtId` + DB FKs; region↔district validated on create+update. |
| Identity | `USER`,`PROVIDER`,`ADMIN`; `hasRole(...)`; `@PreAuthorize`; stateless JWT + DB re-read; `UserModerationPort`; `IdentityQueryPort`; provider-application → `PROVIDER`. **No second auth.** |
| M03 Veterinary | `ApprovalStatus{PENDING,APPROVED,REJECTED}`; `VeterinaryProfile`; `VeterinaryModerationPort`; sensitive-edit reapproval; `reviewedBy`/`reviewedAt`; provider≠reviewer; provider-owned vs public vs admin DTOs; soft delete; `isOwnerBlocked`. |
| M04 Pharmacy | `PharmacyBranch`; `PharmacyModerationPort`; same approval lifecycle; **provider can own many**; `pharmacy_branches`. |
| **File storage** | **NOT implemented in code.** There is **no** `FileStoragePort`, **no** `LocalFileStorageAdapter`, **no** `/api/v1/files`, **no** upload module. `docs/ARCHITECTURE.md` + `ADR-007` *plan* `FileStoragePort`/`LocalFileStorageAdapter`, but it is **not verified in source**. M05.1 does **not** assume it exists. |
| `docs/ARCHITECTURE.md` | `LivestockModerationPort` listed; **not in code** → **M06/M05.2 design**, not implemented. `Livestock` responsibilities listed; **not implemented**. `FileStoragePort`/`LocalFileStorageAdapter` listed; **not in code**. |
| `docs/DATABASE_DESIGN.md` | `livestock_listings` + `livestock_images` already **designed (not implemented)**; `VARCHAR+CHECK`; `TIMESTAMPTZ`; soft delete; partial indexes; scalar FKs; `is_owner_blocked`. (M05.1 proposal below names photos `livestock_listing_photos`; reconciles earlier `livestock_images` wording.) |
| `docs/API_DESIGN.md` §4.5 | baseline `/api/v1/livestock[/**]`, `/livestock/my`, `/images`, `ARCHIVED`. **M05.1 revises** to requirement contracts `/api/v1/my/livestock`, `livestockType`, `PENDING/APPROVED/REJECTED`, photos. Not implemented. |
| `docs/ARCHITECTURE_DECISIONS.md` | ADR-004 dual `moderation_status`+`listing_status`; ADR-005 `VARCHAR+CHECK`; ADR-007 `FileStoragePort`+`LocalFileStorageAdapter` (**planned, not in code**); ADR-010 UUID. Reused, not duplicated. |
| `docs/SECURITY.md` | livestock authz + ownership + `is_owner_blocked` + sensitive-edit reapproval + **file-upload security §7** (magic bytes, 5MB, count, path traversal, no trust client MIME/filename, no-op). **Not implemented** for livestock yet. |
| Frontend | React18+TS+Vite+Tailwind+shadcn/ui; simplified FSD `app/pages/widgets/features/entities/shared`; `@/` alias; React Router; TanStack Query; RHF+Zod; `apiClient`; `RequireAuth(roles)`; `DashboardLayout`; Uzbek. `entities/livestock` etc **not present yet**. |
| Git | user changes preserved; nothing discarded. |

---

## 2. Business scope (M05.1 design target; NOT implemented)

Moderated **livestock advertisement marketplace**. Owners publish listings; visitors discover livestock for sale. **No** online payments, delivery, buyer/seller chat, auctions, veterinary consultations, AI recommendations, GPS tracking, livestock-health/vaccination records, mobile apps, microservices, Redis, RabbitMQ, Elasticsearch, Kubernetes, PostGIS. **M06 Moderation not started.**

**Livestock types (`LivestockType`):** `CATTLE`, `SHEEP`, `GOAT`, `HORSE`, `OTHER`. (Cattle, Sheep, Goats, Horses + appropriate Other. Poultry/Camel **not** added unless product owner confirms; no field without business reason. Baseline docs used `category`; M05.1 names enum `LivestockType` + column `livestock_type`.)

**Listing fields** (relevant; no speculative fields): `title`, `description`, `livestockType`, `breed`, `gender`, `age`, `weightKg?`(optional), `quantity`, `price`, `currency`, `regionId`, `districtId`, `addressOrLocation`, `contactPhone`, photos (≤5, separate `livestock_listing_photos`), `listingStatus`, `moderationStatus`, `createdAt`, `updatedAt`, `deletedAt`, `isOwnerBlocked`, `reviewedBy`, `reviewedAt`, `rejectionReason`. (Age `ageMonths` integer; `ageUnit` not added; `age` nullable. No `experience`. No GPS.)

---

## 3. `LivestockListing` aggregate + types

Package `com.vetconnect.livestock`. `LivestockListing` `@Entity`, `BaseAuditableEntity`, scalar `ownerUserId`, `regionId`, `districtId`, no cross-module JPA.

**M05.1 DESIGNED types:** `LivestockListing`, `LivestockType`, `LivestockGender`, `LivestockListingStatus`, `ApprovalStatus`, `LivestockListingDetails`, `LivestockListingRepository`, `LivestockListingFilter`, `LivestockListingPage`, `LivestockSort`, `LivestockErrors`. **+ `LivestockPhoto`** (child, `livestock_listing_photos`). **+ `LivestockPhotoStoragePort`** (see §6). **+ `LivestockModerationPort`** (M06; mirrors `PharmacyModerationPort`, **not** implemented). 

**Enums:**
- `LivestockType { CATTLE, SHEEP, GOAT, HORSE, OTHER }`
- `LivestockGender { MALE, FEMALE, MIXED }` (Uzbek `Erkak`/`Urg'ochi`/`Aralash` in UI)
- `LivestockListingStatus { ACTIVE, SOLD, INACTIVE }` — **separate from moderation.** Baseline `ARCHIVED` reconciled: `INACTIVE` for owner-deactivated; `SOLD` terminal-for-sale; soft-delete `deleted_at` separate. (M05.1 uses requirement `ACTIVE/SOLD/INACTIVE`.) Requirement says "evaluate + document appropriate lifecycle (ACTIVE/SOLD/INACTIVE)". 
- `ApprovalStatus { PENDING, APPROVED, REJECTED }` — **reuse M03/M04 naming**, separate enum in `com.vetconnect.livestock.domain` (no reuse of `veterinary`/`pharmacy` types; no shared-module move; ArchUnit).
- (`moderationStatus` column = `approvalStatus`.)

**`LivestockListingDetails`** immutable value object: owner-editable only; **no** `ownerUserId`,`id`,`approvalStatus`,`moderationStatus`,`rejectionReason`,`reviewedBy`,`reviewedAt`,`isOwnerBlocked`,`deletedAt`. `LivestockListing.create(ownerUserId, details)`. `updateDetails`. `markSold`,`markInactive`,`markActive`. `approve`,`reject`,`resubmit`,`softDelete`,`markOwnerBlocked/Unblocked`,`isPubliclyVisible`,`isOwnedBy`. 

### Business rules (M05.1; enforce in domain + service; NOT yet coded)

1. **Ownership:** only authenticated `USER` **or** `PROVIDER` (account not blocked, per M02) may create. `ownerUserId` from `CurrentUserProvider`; **never** client. Owner manages only own (`isOwnedBy`); non-owned→`404`; no IDOR. ADMIN moderates (not owns).
2. **Moderation separate from listing status.** `PENDING→APPROVED|REJECTED`. New listings **PENDING**. Only `ADMIN`. **Public = `moderationStatus=APPROVED` AND `listingStatus=ACTIVE` AND `deletedAt IS NULL` AND `is_owner_blocked=FALSE`.** (`SOLD`/`INACTIVE` not public.) Rejected can be edited + **resubmitted** (`REJECTED→PENDING`). Reviewer≠owner. Record `reviewedBy`+`reviewedAt`. No client moderation fields. Providers can't self-approve.
3. **Sensitive-edit reapproval:** important changes to `APPROVED` listing → `PENDING`, removed from public, until re-approved. Sensitive = `title`,`description`,`livestockType`,`breed`,`gender`,`age`,`weight`,`quantity`,`price`,`currency`,`regionId`,`districtId`,`addressOrLocation`,`contactPhone`, photos. **Non-sensitive** = listing status change (`ACTIVE/SOLD/INACTIVE`) via `PATCH .../status`, no reapproval. Editing `REJECTED` keeps rejected until `resubmit`. (M05.1 **recommendation;** M05.2 confirm exact sensitive list.) 
4. **Rejection** requires meaningful reason (trimmed ≥3 ≤2000), recorded; `rejectionReason` only owner+admin. 
5. **Region/district consistent** via `LocationQueryPort.isDistrictInRegion` + DB FKs, checked create+update. region/district ids scalar; no PostGIS. 
6. **Quantity** `1..10000` int. **Price** `>=0`, `NUMERIC(15,2)`, no payments. **Currency** `UZS` (default; `USD` optional? baseline `UZS/USD`; M05.1 recommend `UZS`-only MVP — **open question §11**). 
7. **Photos ≤5**; ordered; one primary; upload/removal owner-only; no unauthorized access; content-type+size validated; don't trust client filename/MIME. 
8. **Soft delete** `deleted_at`; owner-block `is_owner_blocked` (M06 via `LivestockModerationPort.suspendByOwner/restoreByOwner`, **designed, not implemented**). 
9. **`LivestockListingStatus` independent**; listing not deleted + moderation approved + active for public. 
10. **No unnecessary uniqueness**; no `UNIQUE(owner)`. 

---

## 4. Database design (ADDITIVE Liquibase; NOT executed in M05.1)

Future migration `007-create-livestock-listings.yaml` (+ append `007` to master; **do not modify `001`–`006`**; rollback `DROP TABLE ...`). PostgreSQL 16. `VARCHAR+CHECK`. `TIMESTAMPTZ`. 

### `livestock_listings`
`id UUID PK`; `owner_user_id UUID NOT NULL → users(id)`; `title VARCHAR(160) NOT NULL`; `description TEXT NOT NULL`; `livestock_type VARCHAR(32) NOT NULL CHECK (livestock_type IN ('CATTLE','SHEEP','GOAT','HORSE','OTHER'))`; `breed VARCHAR(100) NULL`; `gender VARCHAR(16) NOT NULL CHECK (gender IN ('MALE','FEMALE','MIXED'))`; `age_months INTEGER NULL CHECK (age_months IS NULL OR (age_months>=0 AND age_months<=600))`; `weight_kg NUMERIC(10,2) NULL CHECK (weight_kg IS NULL OR weight_kg>=0)`; `quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity>=1 AND quantity<=10000)`; `price NUMERIC(15,2) NOT NULL CHECK (price>=0)`; `currency VARCHAR(3) NOT NULL DEFAULT 'UZS' CHECK (currency IN ('UZS','USD'))` *(M05.2 decide UZS-only)*; `region_id UUID NOT NULL → regions(id)`; `district_id UUID NOT NULL → districts(id)`; `address_or_location VARCHAR(255) NOT NULL`; `contact_phone VARCHAR(32) NOT NULL`; `moderation_status VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (...PENDING/APPROVED/REJECTED)`; `listing_status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (listing_status IN ('ACTIVE','SOLD','INACTIVE'))`; `rejection_reason TEXT NULL`; `reviewed_by UUID NULL → users(id)`; `reviewed_at TIMESTAMPTZ NULL`; `is_owner_blocked BOOLEAN NOT NULL DEFAULT FALSE`; `created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`; `updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`; `deleted_at TIMESTAMPTZ NULL`. 

**Region/district consistency:** FKs + `LocationQueryPort.isDistrictInRegion`. Can't enforce cross-table `district.region_id=region_id` in a plain FK; **recommend** composite FK `(district_id, region_id) → districts(id, region_id)` IF `districts` has `UNIQUE(id, region_id)` added in a *new* `007` (not modifying `001`; **open question §11**), else app-level check. No PostGIS. 

**Indexes:** `idx_livestock_public_search (region_id,district_id,livestock_type,created_at DESC) WHERE moderation_status='APPROVED' AND listing_status='ACTIVE' AND is_owner_blocked=FALSE AND deleted_at IS NULL`; `idx_livestock_public_name (LOWER(title)) WHERE ...public...`; `idx_livestock_public_price (price) WHERE ...public...`; `idx_livestock_owner (owner_user_id, created_at DESC) WHERE deleted_at IS NULL`; `idx_livestock_moderation_pending (created_at ASC) WHERE moderation_status='PENDING' AND deleted_at IS NULL`; `idx_livestock_moderation_status (moderation_status, created_at ASC) WHERE deleted_at IS NULL`; `idx_livestock_listing_status ...`. Stable sort `id` tiebreaker. **No unnecessary uniqueness.** 

### `livestock_listing_photos`
Separate table (≤5). `id UUID PK`; `listing_id UUID NOT NULL → livestock_listings(id) ON DELETE CASCADE`; `storage_key VARCHAR(255) NOT NULL UNIQUE`; `original_filename` NOT stored/trusted (server discards); `content_type VARCHAR(64) NOT NULL CHECK (jpeg/png/webp)`; `size_bytes BIGINT NOT NULL CHECK (>0 AND <=5242880)`; `display_order SMALLINT NOT NULL DEFAULT 0 CHECK (>=0)`; `is_primary BOOLEAN NOT NULL DEFAULT FALSE`; `created_at TIMESTAMPTZ NOT NULL`. `CHECK ≤5 per listing` enforced in domain + trigger/service; partial unique `uq_livestock_listing_photos_one_primary (listing_id) WHERE is_primary`; `idx_livestock_listing_photos_listing_order (listing_id, display_order)`. Storage path server-generated `livestock/<listingId>/<uuid>.<ext>`; no client filename; path-traversal safe. **Naming note:** reconciles earlier `livestock_images`; nothing implemented. 

**Orphan-file cleanup (document; not implemented):** deleting a photo row + removing stored object transactionally; orphan sweeper job reconciles storage keys vs DB; soft-deleted listing photos retained for audit + swept later; failed upload cleanup. 

---

## 5. API contracts (ApiResponse/PageResponse; NOT implemented in M05.1)

**Conventions:** `/api/v1`, `Authorization: Bearer`, UUID, ISO-8601 UTC, `ApiResponse<T>`, `PageResponse`, `ApiErrorResponse`, `page`0-based/`size`1..50, stable `sort`, `404` hide non-public, `400 VALIDATION_ERROR`, `401`,`403`,`404`,`409`,`413`,`415`,`422`. Owner identity from token. No moderation fields from client. 

### Public (GUEST+any role)
`GET /api/v1/livestock` — `APPROVED+ACTIVE`, unblocked, non-deleted. Filters `q`,`livestockType`,`breed`,`gender`,`minAgeMonths`,`maxAgeMonths`,`minPrice`,`maxPrice`,`regionId`,`districtId`; `page`,`size`,`sort`(`createdAt`,`price`,`title`,`ageMonths`,`id`-tiebreaker; unknown→`createdAt,desc`). `PageResponse<LivestockPublicDto>`. 
`GET /api/v1/livestock/{id}` — public detail + ordered photos; non-public→`404`. **`LivestockPublicDto`:** `id`,`title`,`description`,`livestockType`,`breed`,`gender`,`ageMonths`,`weightKg`,`quantity`,`price`,`currency`,`regionId`,`regionNameUz`,`districtId`,`districtNameUz`,`addressOrLocation`,`contactPhone`,`listingStatus`,`photos[](id,url,displayOrder,isPrimary)`,`createdAt`,`updatedAt`. **No** `ownerUserId`,`moderationStatus`,`rejectionReason`,`reviewedBy`,`reviewedAt`,`isOwnerBlocked`,`deletedAt`,internal storage keys. 

### Owner (`USER` or `PROVIDER`; own only)
`POST /api/v1/my/livestock`; `GET /api/v1/my/livestock` (all own statuses, `moderationStatus`,`listingStatus`, pagination); `GET /api/v1/my/livestock/{id}`; `PUT /api/v1/my/livestock/{id}`; `PATCH /api/v1/my/livestock/{id}/status` (`listingStatus`, no reapproval); `POST /api/v1/my/livestock/{id}/resubmit`. Owner `LivestockOwnerDto` = public + `ownerUserId`,`moderationStatus`,`rejectionReason`,`listingStatus`. **`CreateLivestockCommand`/`UpdateLivestockCommand`:** `title`,`description`,`livestockType`,`breed?`,`gender`,`ageMonths?`,`weightKg?`,`quantity`,`price`,`currency`,`regionId`,`districtId`,`addressOrLocation`,`contactPhone`. Unknown/moderation/owner fields ignored. 

**Photos (owner-only):** `POST /api/v1/my/livestock/{id}/photos` `multipart/form-data` (`files`, ≤5 total, 5MB each; `413`; `415`; magic-byte verify; ignore client filename/MIME; `201`); `DELETE /api/v1/my/livestock/{id}/photos/{photoId}` (`204`); `PUT /api/v1/my/livestock/{id}/photos/{photoId}` reorder/`displayOrder`; `POST /api/v1/my/livestock/{id}/photos/{photoId}/primary` set primary. (baseline `/images` reconciled; name `photos`.) 

### Admin (`ADMIN`)
`GET /api/v1/admin/livestock` (`moderationStatus` default `PENDING`, filter, pagination, FIFO `createdAt,id`); `GET /api/v1/admin/livestock/{id}` (`LivestockModerationDto` + owner + photos); `POST /api/v1/admin/livestock/{id}/approve`; `POST /api/v1/admin/livestock/{id}/reject` `{reason}` required meaningful. **`LivestockModerationDto`** = owner + public + `moderationStatus`,`rejectionReason`,`reviewedBy`,`reviewedAt`,`isOwnerBlocked`,`deletedAt`. reviewer≠owner. (Separate `/api/v1/admin/moderation/**` orchestration = **M06**.) 

### `LivestockModerationPort` (M06; DESIGNED not implemented)
`approveListing`,`rejectListing`,`suspendByOwner`,`restoreByOwner`,`countPendingReview`. `@Transactional`. No Livestock→Moderation. 

---

## 6. Photo storage approach (M05.1; NOT implemented)

**Verified: no `FileStoragePort` in code.** Do not assume `ADR-007`. 

**Decision:** `com.vetconnect.livestock.api`-external `LivestockPhotoStoragePort` (in `com.vetconnect.livestock.api` or reuse a future shared `FileStoragePort`): `store(listingId, contentType, size, InputStream) -> storageKey`, `delete(storageKey)`, `open/storageUrl(storageKey)`, `exists`. **Provider abstraction so local-now/S3-later swap = one adapter; NO cloud-provider dependency in M05.1/M05.2-MVP.** 

**MVP impl (M05.2):** `LocalLivestockPhotoStorageAdapter` → configured upload root (Docker volume); server-generated `UUID` names; `nosniff`; path-traversal-safe resolve; serve via controlled `GET .../photos/{id}` (owner) / public for `APPROVED+ACTIVE` photos. **Validate content type + size + magic bytes; don't trust client filename/MIME; ≤5.** (Reuse `shared` `FileStoragePort` if M05.2 creates it; **not duplicating** M03/M04 since none exists.) Security `docs/SECURITY.md §7` conventions apply. 

**Orphan cleanup:** §4. No image processing / no cloud / no CDN in M05.1. 

---

## 7. Frontend simplified-FSD plan (NOT implemented in M05.1)

`entities/livestock` (`LivestockListing`,`LivestockPublic`,`LivestockPhoto`,`LivestockType`,`LivestockGender`,`LivestockListingStatus`,`ApprovalStatus`,`LivestockFilters`,query keys+api,`LivestockCard`); `features/manage-livestock` (`LivestockForm` RHF+Zod mirroring validation; create/edit; status); `features/livestock-moderation` (`LivestockModerationActions` approve/reject+reason); `widgets/livestock-card`; `widgets/livestock-filters`; `pages/livestock` `/livestock`; `pages/livestock-detail` `/livestock/:id`; `pages/my-livestock` `/my/livestock`; `pages/admin-livestock` `/admin/livestock`. 

Routes `/livestock`,`/livestock/:id`,`/my/livestock`,`/admin/livestock`. `/my/*` + `/admin/livestock` `RequireAuth`; `/my/livestock` `USER`/`PROVIDER`; `/admin/livestock` `ADMIN`. Unidirectional FSD; existing `RequireAuth`, `apiClient`, TanStack keys, dashboard tokens; **don't redesign dashboard**; real API data; no fake stats. (Requirement says owner `/api/v1/my/livestock` backend + `/my/livestock` frontend.) 

---

## 8. Already implemented vs M05.1 designed vs M05.2 future

- **IMPLEMENTED (M01–M04):** everything in §1. 
- **M05.1 DESIGNED (this doc):** `LivestockListing` + types; rules; `livestock_listings` + `livestock_listing_photos` schema; API contracts; `LivestockPhotoStoragePort`; `LivestockModerationPort` (M06); FSD plan. 
- **M05.2 FUTURE:** migration `007`; `com.vetconnect.livestock` code; photo storage adapter; endpoints; frontend; tests. 
- **M06 FUTURE:** `Moderation` module; `ModerationAction`; `LivestockModerationPort` wiring; block/restore. **Not started.** 

---

## 9. Out of scope (not added)

Online payments; delivery; buyer/seller chat; auctions; veterinary consultations; AI recommendations; GPS tracking; livestock health records; vaccination history; mobile apps; microservices; Redis; RabbitMQ; Elasticsearch; Kubernetes; PostGIS. 

---

## 10. Recommended M05.2 next milestone

**M05.2 — Livestock Marketplace implementation.** Order: (1) `com.vetconnect.livestock` domain + `ApprovalStatus`/`LivestockListingStatus` + invariants + `LivestockListingDetails`; (2) additive `007-create-livestock-listings.yaml` (+`livestock_listing_photos`, reconcile `livestock_images`, rollback) on PG16; (3) `LivestockListingRepository` + JPA adapter; `@Transactional` `LivestockListingService`; `LocationQueryPort` region/district; (4) public + owner + admin controllers; public vs owner vs admin DTOs; `@PreAuthorize`; ownership; no-client-moderation; `RequireAuth` mapping; (5) `LivestockPhotoStoragePort` + local adapter + upload validation + orphan cleanup + `photo` endpoints; (6) FSD `entities/features/widgets/pages`; (7) unit + Testcontainers PG16 + security tests; docs sync. **STOP after M05.1; do not begin M05.2 here; M06 Moderation not started.** 

---

## 11. Unresolved questions / risks (need product-owner confirmation; NOT blocking M05.1)

1. **Currency: RESOLVED UZS-only (M05.2).** 
2. **Photos table name: RESOLVED `livestock_listing_photos` (M05.2).** (earlier `livestock_images` baseline replaced.) 
3. **Type enum: RESOLVED `LivestockType`=CATTLE/SHEEP/GOAT/HORSE/OTHER (M05.2).** `livestock_type`; baseline `category`/`POULTRY`/`CAMEL` replaced. 
4. **`LivestockListingStatus`: RESOLVED `ACTIVE/SOLD/INACTIVE` (M05.2).** (`ARCHIVED` replaced.) 
5. **Listing-status change: RESOLVED non-sensitive, no reapproval (M05.2).** 
6. **Sensitive-field list** for reapproval exact set; `weight`/`age` reapproval. 
7. **address: RESOLVED `address` (optional), `contactPhone` (M05.2).** (`addressOrLocation` not used.) 
8. **age: RESOLVED `ageInMonths` int (`age_in_months`, optional) (M05.2).** 
9. **Region/district composite FK** `(district_id,region_id)→districts(id,region_id)` requiring new `UNIQUE` in `007` vs app-only. 
10. **File storage port: RESOLVED `LivestockPhotoStoragePort` + `LocalLivestockPhotoStorageAdapter` (M05.2); shared `FileStoragePort` not created.** 
11. **Owner role: RESOLVED `USER`+`PROVIDER`, account-not-blocked (M05.2).** 
12. **`isOwnerBlocked`** propagation = M06 `LivestockModerationPort`. 
13. **`PENDING→APPROVED` only** vs `REJECTED→...`; `PENDING|APPROVED→REJECTED`. 
