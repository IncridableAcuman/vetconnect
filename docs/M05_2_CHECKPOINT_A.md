# M05.2 Checkpoint A — Livestock Domain Model

> **Scope:** `com.vetconnect.livestock.domain` only. This checkpoint does not
> claim database, API, storage, or frontend work. The repository already tracks
> the broader M05.2 implementation separately in
> `docs/M05_1_LIVESTOCK_FOUNDATION.md`.

Status labels: **IMPLEMENTED** = exists in code + tests; **DESIGNED** = agreed
contract, not built; **FUTURE** = later milestone.

## 1. Decisions resolved

| # | Decision | Status | Reasoning |
| :-- | :--- | :--- | :--- |
| A1 | `ApprovalStatus` stays module-local in `livestock.domain` | **IMPLEMENTED** | The project has one enum per module (`veterinary`, `pharmacy`, `livestock`). ArchUnit forbids cross-module domain imports; moving the enum to `shared` would modify M01–M04. This matches M05.1 §3. |
| A2 | Domain entities may carry JPA annotations | **IMPLEMENTED** | Existing M03/M04 aggregates are JPA entities in `domain` (rich domain model). No Spring/HTTP dependency is introduced; persistence adapters stay in `infrastructure`. |
| A3 | Region/district consistency is an application concern | **IMPLEMENTED** | Requires external location reference lookup via `LocationQueryPort`; the domain only validates that both UUIDs are present. |
| A4 | Currency is `UZS` only | **IMPLEMENTED** | M05.1 §11 decision 1. |
| A5 | Listing status is independent from moderation | **IMPLEMENTED** | `ACTIVE`/`SOLD`/`INACTIVE` changes never trigger reapproval; sensitive content edits do. |
| A6 | Listing-status transitions are owner-controlled and permissive | **IMPLEMENTED** | An owner may mark sold, deactivate, or reactivate; M05.1 does not define a forbidden transition matrix. |
| A7 | Photo collection invariants | **IMPLEMENTED (partly)** | `LivestockPhoto` owns metadata invariants; max-5, unique order and one-primary are enforced by the application service and the `007` partial unique index. An aggregate-embedded photo collection is **DESIGNED, not adopted** (would duplicate persistence). |
| A8 | Pagination boundaries | **IMPLEMENTED** | The application service clamps `page >= 0` and `1 <= size <= 50`; the domain page carries only items + total. |

## 2. Domain types IMPLEMENTED

`LivestockListing`, `LivestockType`, `LivestockGender`,
`LivestockListingStatus`, `ApprovalStatus` (module-local),
`LivestockListingDetails`, `LivestockPhoto`, `LivestockListingRepository`,
`LivestockPhotoRepository`, `LivestockListingFilter`, `LivestockListingPage`,
`LivestockSort`, `LivestockErrors`.

## 3. Lifecycle rules IMPLEMENTED

- Creation: `PENDING` moderation + `ACTIVE` listing + not public.
- Public visibility: `APPROVED` + `ACTIVE` + owner not blocked + not deleted.
- `approve`: only from `PENDING`; reviewer required; reviewer ≠ owner; records
  `reviewedBy`/`reviewedAt`.
- `reject`: not from `REJECTED`; meaningful reason (trimmed ≥ 3); reviewer ≠
  owner; records metadata.
- `resubmit`: only from `REJECTED` → `PENDING`; clears the reason.
- Sensitive owner edit or photo change on `APPROVED` → `PENDING`.
- Editing a `REJECTED` listing keeps it rejected until resubmit.
- Non-sensitive listing-status change never triggers reapproval.
- Deleted listings reject update/status/photo/moderation/resubmit/delete.
- Owner block/unblock only affects public visibility.

## 4. Validation IMPLEMENTED

- Required title, description, livestock type, gender, contact phone, region,
  district, price.
- Title ≤ 160, breed ≤ 100, address ≤ 255, contact phone ≤ 32 characters.
- Age 0–600 months; weight ≥ 0; quantity 1–10 000; price ≥ 0 and ≤
  9 999 999 999 999.99, normalized to scale 2; currency `UZS`.
- Blank optional breed/address become `null`; text is trimmed.
- Filter ranges: age/price non-negative and `min <= max`.
- Sort: whitelisted fields only, unknown → `createdAt,desc`.

## 5. Photo invariants

- `MAX_PHOTOS_PER_LISTING = 5`; `MAX_PHOTO_BYTES = 5 MB`.
- Content type restricted to JPEG/PNG/WebP (case-normalized).
- Storage key required; display order non-negative; at most one primary.
- Primary replacement/removal and reordering are handled by the application
  service; filesystem operations stay outside the domain.

## 6. Tests added / expanded

- `LivestockListingTest` (18): lifecycle, public visibility, reapproval,
  deleted-state guards, invalid transitions, reviewer rules, owner block,
  price-scale comparison.
- `LivestockListingDetailsTest` (8): required fields, length limits, ranges,
  currency, location, normalization.
- `LivestockPhotoTest` (6): metadata validation, content type, size, primary,
  ordering.
- `LivestockSortTest` (4), `LivestockListingFilterTest` (7),
  `LivestockListingPageTest` (2).

## 7. Remaining limitations / unresolved

- No aggregate-embedded photo collection; collection invariants live in the
  service + database (**DESIGNED**, not adopted).
- Region/district consistency needs the application service.
- `isOwnerBlocked` propagation from M06 is **FUTURE**; only the domain flag and
  public-visibility predicate exist now.
- Listing-status transition matrix is intentionally permissive; a stricter
  matrix would need a product decision.
