# VetConnect — Database Design

## 1. Schema Principles & Conventions

- **Database Engine:** PostgreSQL 16+, managed strictly via **Liquibase** changelogs.
- **Primary Keys:**
  - `UUID` for all tables, including identity, business, audit, and static reference tables (`users`, `roles`, `user_roles`, `refresh_tokens`, `provider_applications`, `regions`, `districts`, `veterinarian_profiles`, `pharmacy_branches`, `livestock_listings`, `livestock_listing_photos`, `moderation_actions`), per ADR-010, to prevent sequential ID enumeration and avoid cross-module sequence coupling. Reference tables keep a unique human-readable `code` column for stable lookup.
- **Enum / Status Strategy:** Stored as `VARCHAR(32)` paired with PostgreSQL `CHECK` constraints (and `@Enumerated(EnumType.STRING)` in JPA) instead of native PostgreSQL `ENUM` types, making Liquibase schema evolution straightforward.
- **Audit Fields:**
  - Mutable entities carry `created_at TIMESTAMPTZ NOT NULL` and `updated_at TIMESTAMPTZ NOT NULL`.
  - Soft-deletable business entities (`veterinarian_profiles`, `pharmacy_branches`, `livestock_listings`) include `deleted_at TIMESTAMPTZ NULL` so moderation audit history (`moderation_actions.target_id`) remains meaningful after user deletion.
  - `moderation_actions` is append-only (`created_at TIMESTAMPTZ NOT NULL`, no `updated_at`).
- **Module Data Ownership:** Each module accesses **only** the tables it owns via its own Spring Data JPA repositories. Cross-module references use scalar IDs (`owner_user_id`, `region_id`, `district_id`) backed by PostgreSQL foreign keys for referential integrity (except `moderation_actions.target_id`, which is polymorphic across modules).

---

## 2. Entity Ownership Summary

| Table | Entity | Owning Module | Notes |
| :--- | :--- | :--- | :--- |
| `users` | `User` | **Identity** | Accounts, credentials, status (`ACTIVE` / `BLOCKED`). |
| `roles` | `Role` | **Identity** | Seeded system roles (`USER`, `PROVIDER`, `ADMIN`). |
| `user_roles` | *(join table)* | **Identity** | Maps users to one or more roles. |
| `refresh_tokens` | `RefreshToken` | **Identity** | Hashed revocable refresh tokens for rotation, family reuse detection & blocking. |
| `provider_applications` | `ProviderApplication` | **Identity** | USER requests for the PROVIDER role with PENDING/APPROVED/REJECTED review state. |
| `veterinarian_profiles` | `VeterinaryProfile` | **Veterinary** | 1:0..1 profile per provider (`UNIQUE(user_id)` when not deleted). |
| `pharmacy_branches` | `PharmacyBranch` | **Pharmacy** | 1:N independent branches per provider (no unique owner constraint). |
| `livestock_listings` | `LivestockListing` | **Livestock** | Marketplace animal listings with dual moderation/listing status. |
| `livestock_listing_photos` | `LivestockPhoto` | **Livestock** | Up to 5 ordered images per livestock listing. |
| `moderation_actions` | `ModerationAction` | **Moderation** | Immutable audit trail of admin approvals, rejections, blocks. |
| `regions` | `Region` | **Shared Reference Kernel** | Read-only Uzbekistan regions/city (*Viloyatlar*), Liquibase-seeded. |
| `districts` | `District` | **Shared Reference Kernel** | Read-only Uzbekistan districts (*Tumanlar*), Liquibase-seeded. |

*(Unnecessary tables such as standalone `permissions`, `user_sessions`, `notifications`, or generic `media_assets` are intentionally avoided for MVP.)*

---

## 3. Entity-Relationship Diagram

```mermaid
erDiagram
    regions ||--o{ districts : "contains"
    users }o--o{ roles : "assigned via user_roles"
    users ||--o{ refresh_tokens : "issues"
    users ||--o{ provider_applications : "submits / reviews"
    users ||--o| veterinarian_profiles : "owns (1:0..1)"
    users ||--o{ pharmacy_branches : "owns (1:N)"
    users ||--o{ livestock_listings : "owns (1:N)"
    livestock_listings ||--o{ livestock_listing_photos : "has (0..5)"
    regions ||--o{ veterinarian_profiles : "locates"
    districts ||--o{ veterinarian_profiles : "locates"
    regions ||--o{ pharmacy_branches : "locates"
    districts ||--o{ pharmacy_branches : "locates"
    regions ||--o{ livestock_listings : "locates"
    districts ||--o{ livestock_listings : "locates"
    users ||--o{ moderation_actions : "moderated by (admin)"

    users {
        uuid id PK
        varchar phone_number UK
        varchar email "nullable, UK when present"
        varchar password_hash
        varchar first_name
        varchar last_name
        varchar account_status
        timestamptz created_at
        timestamptz updated_at
    }

    roles {
        uuid id PK
        varchar name UK
        varchar description
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK
        uuid family_id
        timestamptz expires_at
        timestamptz revoked_at
        uuid replaced_by_token_id
        timestamptz created_at
    }

    provider_applications {
        uuid id PK
        uuid user_id FK
        varchar status
        text application_note
        uuid reviewed_by FK
        timestamptz reviewed_at
        text rejection_reason
        timestamptz created_at
        timestamptz updated_at
    }

    regions {
        uuid id PK
        varchar code UK
        varchar name_uz
        varchar name_ru
    }

    districts {
        uuid id PK
        uuid region_id FK
        varchar code UK
        varchar name_uz
        varchar name_ru
    }

    veterinarian_profiles {
        uuid id PK
        uuid user_id FK
        varchar first_name
        varchar last_name
        varchar professional_title
        varchar specialization
        integer experience_years
        text education
        text description
        varchar phone
        uuid region_id FK
        uuid district_id FK
        varchar address
        varchar approval_status
        text rejection_reason
        uuid reviewed_by FK
        timestamptz reviewed_at
        boolean is_owner_blocked
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    pharmacy_branches {
        uuid id PK
        uuid provider_user_id FK
        varchar name
        text description
        varchar phone
        uuid region_id FK
        uuid district_id FK
        varchar address
        varchar working_hours
        varchar approval_status
        text rejection_reason
        uuid reviewed_by FK
        timestamptz reviewed_at
        boolean is_owner_blocked
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    livestock_listings {
        uuid id PK
        uuid user_id FK
        varchar title
        varchar category
        varchar breed
        integer age_months
        varchar gender
        numeric price
        varchar currency
        integer quantity
        text description
        varchar contact_phone
        uuid region_id FK
        uuid district_id FK
        varchar moderation_status
        varchar listing_status
        text rejection_reason
        boolean is_owner_blocked
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    livestock_listing_photos {
        uuid id PK
        uuid listing_id FK
        varchar storage_key UK
        varchar content_type
        bigint size_bytes
        smallint display_order
        boolean is_primary
        timestamptz created_at
    }

    moderation_actions {
        uuid id PK
        uuid moderator_id FK
        varchar target_type
        uuid target_id
        varchar action_type
        text reason
        timestamptz created_at
    }
```

---

## 4. Detailed Table Definitions

### 4.1 Identity Module Tables

#### `users`
- **PK:** `id UUID`
- **Columns:**
  - `phone_number VARCHAR(20) NOT NULL` — normalized Uzbekistan E.164 format (`+998XXXXXXXXX`), primary login identifier.
  - `email VARCHAR(255) NULL` — optional contact/account email.
  - `password_hash VARCHAR(255) NOT NULL` — BCrypt hash (cost factor 12).
  - `first_name VARCHAR(60) NOT NULL`
  - `last_name VARCHAR(60) NOT NULL`
  - `account_status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE'` — `CHECK (account_status IN ('ACTIVE', 'BLOCKED'))`.
  - `created_at TIMESTAMPTZ NOT NULL`, `updated_at TIMESTAMPTZ NOT NULL`
- **Unique Constraints:** `uq_users_phone_number (phone_number)`, partial unique index `uq_users_email_lower (LOWER(email)) WHERE email IS NOT NULL`.
- **Indexes:** `idx_users_account_status (account_status)`.

#### `roles` & `user_roles`
- `roles`: `id UUID PK`, `name VARCHAR(32) NOT NULL UNIQUE` (`CHECK (name IN ('USER', 'PROVIDER', 'ADMIN'))`), `description VARCHAR(255)`. Seeded with deterministic UUIDs (`...0001` USER, `...0002` PROVIDER, `...0003` ADMIN).
- `user_roles`: Composite PK `(user_id, role_id)` with `FK user_id -> users(id) ON DELETE CASCADE`, `FK role_id -> roles(id)`.
- **Indexes:** `idx_user_roles_role_id (role_id)`.

#### `refresh_tokens`
- **PK:** `id UUID`
- **FK:** `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- **Columns:**
  - `token_hash VARCHAR(64) NOT NULL` — SHA-256 hex digest of the opaque refresh token; raw tokens are never stored.
  - `family_id UUID NOT NULL` — rotation lineage root shared by every token from the same login.
  - `expires_at TIMESTAMPTZ NOT NULL`
  - `revoked_at TIMESTAMPTZ NULL`
  - `replaced_by_token_id UUID NULL` — link to the rotation replacement.
  - `created_at TIMESTAMPTZ NOT NULL`
- **Unique Constraints:** `uq_refresh_tokens_token_hash (token_hash)`.
- **Indexes:** `idx_refresh_tokens_user_active (user_id) WHERE revoked_at IS NULL`, `idx_refresh_tokens_family_id (family_id)`.

#### `provider_applications`
- **PK:** `id UUID`
- **FKs:**
  - `user_id UUID NOT NULL REFERENCES users(id)` — applicant.
  - `reviewed_by UUID NULL REFERENCES users(id)` — reviewing ADMIN.
- **Columns:**
  - `status VARCHAR(32) NOT NULL DEFAULT 'PENDING'` — `CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))`.
  - `application_note TEXT NULL`
  - `reviewed_at TIMESTAMPTZ NULL`
  - `rejection_reason TEXT NULL` — required by domain validation for `REJECTED`.
  - `created_at TIMESTAMPTZ NOT NULL`, `updated_at TIMESTAMPTZ NOT NULL`
- **Unique Constraints:** Partial unique index `uq_provider_applications_pending_user (user_id) WHERE status = 'PENDING'` — a user can have at most one pending application while remaining free to reapply after rejection.
- **Indexes:** `idx_provider_applications_user (user_id, created_at DESC)`, `idx_provider_applications_status (status, created_at)`.

---

### 4.2 Shared Reference Tables (`regions`, `districts`)

#### `regions`
- **PK:** `id UUID` (14 regions seeded via Liquibase)
- **Columns:** `code VARCHAR(32) NOT NULL UNIQUE`, `name_uz VARCHAR(100) NOT NULL`, `name_ru VARCHAR(100) NULL`.

#### `districts`
- **PK:** `id UUID` (seeded via Liquibase)
- **FK:** `region_id UUID NOT NULL REFERENCES regions(id)`
- **Columns:** `code VARCHAR(64) NOT NULL UNIQUE`, `name_uz VARCHAR(120) NOT NULL`, `name_ru VARCHAR(120) NULL`.
- **Indexes:** `idx_districts_region_id (region_id)`.

---

### 4.3 Veterinary Module Tables

#### `veterinarian_profiles` *(implemented in M03 — Liquibase changeSet `005-create-veterinarian-profiles-table`, additive migration `005-create-veterinary-tables.yaml`, with rollback)*
- **PK:** `id UUID`
- **FKs:**
  - `user_id UUID NOT NULL REFERENCES users(id)` — owning PROVIDER (scalar, no cross-module JPA join; Java field `providerUserId`). Never accepted from request payloads.
  - `region_id UUID NOT NULL REFERENCES regions(id)`
  - `district_id UUID NOT NULL REFERENCES districts(id)` — district must belong to `region_id` (validated via `LocationQueryPort.isDistrictInRegion`, 400 on mismatch)
  - `reviewed_by UUID NULL REFERENCES users(id)` — reviewing ADMIN recorded on every review action
- **Columns:**
  - `first_name VARCHAR(100) NOT NULL`, `last_name VARCHAR(100) NOT NULL`
  - `professional_title VARCHAR(150) NOT NULL`
  - `specialization VARCHAR(100) NOT NULL` — MVP free-text professional specialization; matched case-insensitively for filtering (no restrictive CHECK so new specializations need no schema change)
  - `experience_years INTEGER NOT NULL` — `CHECK (experience_years >= 0 AND experience_years <= 80)`
  - `education TEXT NULL`
  - `description TEXT NULL`
  - `phone VARCHAR(32) NOT NULL` — public contact phone
  - `address VARCHAR(255) NOT NULL`
  - `approval_status VARCHAR(32) NOT NULL DEFAULT 'PENDING'` — `CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED'))`
  - `rejection_reason TEXT NULL` — required (meaningful, trimmed, ≥3 chars) for `REJECTED`; cleared on approve/resubmit
  - `reviewed_at TIMESTAMPTZ NULL` — timestamp of the last review action
  - `is_owner_blocked BOOLEAN NOT NULL DEFAULT FALSE` — denormalized flag set transactionally via `VeterinaryModerationPort.suspendByOwner/restoreByOwner` when an ADMIN blocks/unblocks a user (M05); hides public visibility without deleting
  - `created_at TIMESTAMPTZ NOT NULL`, `updated_at TIMESTAMPTZ NOT NULL`, `deleted_at TIMESTAMPTZ NULL` (soft delete)
- **Unique Constraints:** Partial unique index `uq_veterinarian_profiles_active_user (user_id) WHERE deleted_at IS NULL` (one active profile per provider; soft-deleting frees the constraint).
- **Indexes:**
  - `idx_vet_public_search (region_id, district_id, specialization) WHERE approval_status = 'APPROVED' AND is_owner_blocked = FALSE AND deleted_at IS NULL`
  - `idx_vet_public_experience (experience_years) WHERE approval_status = 'APPROVED' AND is_owner_blocked = FALSE AND deleted_at IS NULL`
  - `idx_vet_public_name (LOWER(first_name), LOWER(last_name)) WHERE approval_status = 'APPROVED' AND is_owner_blocked = FALSE AND deleted_at IS NULL`
  - `idx_vet_moderation_pending (created_at ASC) WHERE approval_status = 'PENDING' AND deleted_at IS NULL`
  - `idx_vet_moderation_status (approval_status, created_at ASC) WHERE deleted_at IS NULL`
  - `idx_vet_user_id (user_id) WHERE deleted_at IS NULL`

---

### 4.4 Pharmacy Module Tables

#### `pharmacy_branches` *(implemented in M04 — Liquibase changeSet `006-create-pharmacy-branches-table`, additive migration `006-create-pharmacy-branches.yaml`, with rollback)*
- **PK:** `id UUID`
- **FKs:**
  - `provider_user_id UUID NOT NULL REFERENCES users(id)` — owning PROVIDER (scalar, no cross-module JPA join; Java field `providerUserId`). Never accepted from request payloads.
  - `region_id UUID NOT NULL REFERENCES regions(id)`
  - `district_id UUID NOT NULL REFERENCES districts(id)` — district must belong to `region_id` (validated via `LocationQueryPort.isDistrictInRegion`, 400 on mismatch)
  - `reviewed_by UUID NULL REFERENCES users(id)` — reviewing ADMIN recorded on every review action
- **Columns:**
  - `name VARCHAR(150) NOT NULL`
  - `description TEXT NULL`
  - `phone VARCHAR(32) NOT NULL` — public contact phone
  - `address VARCHAR(255) NOT NULL`
  - `working_hours VARCHAR(150) NOT NULL`
  - `approval_status VARCHAR(32) NOT NULL DEFAULT 'PENDING'` — `CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED'))`
  - `rejection_reason TEXT NULL` — required (meaningful, trimmed, ≥3 chars) for `REJECTED`; cleared on approve/resubmit
  - `reviewed_at TIMESTAMPTZ NULL` — timestamp of the last review action
  - `is_owner_blocked BOOLEAN NOT NULL DEFAULT FALSE` — denormalized flag set transactionally via `PharmacyModerationPort.suspendByOwner/restoreByOwner` when an ADMIN blocks/unblocks a user (M05); hides public visibility without deleting
  - `created_at TIMESTAMPTZ NOT NULL`, `updated_at TIMESTAMPTZ NOT NULL`, `deleted_at TIMESTAMPTZ NULL` (soft delete)
- **Constraints:** **No unique constraint on `provider_user_id`** — a provider may own multiple active branches. Soft-deleting one branch never affects the others.
- **Indexes:**
  - `idx_pharmacy_public_search (region_id, district_id) WHERE approval_status = 'APPROVED' AND is_owner_blocked = FALSE AND deleted_at IS NULL`
  - `idx_pharmacy_public_name (LOWER(name)) WHERE approval_status = 'APPROVED' AND is_owner_blocked = FALSE AND deleted_at IS NULL`
  - `idx_pharmacy_moderation_pending (created_at ASC) WHERE approval_status = 'PENDING' AND deleted_at IS NULL`
  - `idx_pharmacy_moderation_status (approval_status, created_at ASC) WHERE deleted_at IS NULL`
  - `idx_pharmacy_provider_user_id (provider_user_id) WHERE deleted_at IS NULL` (non-unique)

---

### 4.5 Livestock Module Tables

> **Status: M05.2 IMPLEMENTED.** `livestock_listings` + `livestock_listing_photos` added additive `007-create-livestock-tables.yaml` (changeSets `007-create-livestock-listings-table`, `007-create-livestock-listing-photos-table`, rollback `DROP TABLE`, appended `007` to `db.changelog-master.yaml`; `001`–`006` unmodified; PostgreSQL 16; verified). A follow-up changeSet `007-livestock-photo-order-unique-and-public-type-index` adds the deferrable photo-order uniqueness + public type index without altering the original changesets (Liquibase checksum stability). `LivestockListing` + `LivestockPhoto`. Nothing in M06. (M05.1 earlier said `livestock_listing_photos`/`category`/`age_months`/`address_or_location`; **M05.2 resolves**: `livestock_listing_photos`, `livestock_type`, `age_in_months`, `address`, UZS-only, `moderation_status`, `contact_phone`.)

#### `livestock_listings`
- **PK:** `id UUID`
- **FKs:** `owner_user_id UUID NOT NULL → users(id)`; `region_id UUID NOT NULL → regions(id)`; `district_id UUID NOT NULL → districts(id)`; `reviewed_by UUID NULL → users(id)`. Region↔district via `LocationQueryPort` + FKs. No unique owner. No PostGIS.
- **Columns:** `title VARCHAR(160) NOT NULL`; `description TEXT NOT NULL`; `livestock_type VARCHAR(32) NOT NULL CHECK (livestock_type IN ('CATTLE','SHEEP','GOAT','HORSE','OTHER'))`; `breed VARCHAR(100) NULL`; `gender VARCHAR(16) NOT NULL CHECK (gender IN ('MALE','FEMALE','MIXED'))`; `age_in_months INTEGER NULL CHECK (age_in_months IS NULL OR (age_in_months>=0 AND age_in_months<=600))`; `weight_kg NUMERIC(10,2) NULL CHECK (weight_kg IS NULL OR weight_kg>=0)`; `quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity>=1 AND quantity<=10000)`; `price NUMERIC(15,2) NOT NULL CHECK (price>=0)`; `currency VARCHAR(3) NOT NULL DEFAULT 'UZS' CHECK (currency IN ('UZS'))`; `address VARCHAR(255) NULL`; `contact_phone VARCHAR(32) NOT NULL`; `moderation_status VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (moderation_status IN ('PENDING','APPROVED','REJECTED'))`; `listing_status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (listing_status IN ('ACTIVE','SOLD','INACTIVE'))`; `rejection_reason TEXT NULL`; `reviewed_at TIMESTAMPTZ NULL`; `is_owner_blocked BOOLEAN NOT NULL DEFAULT FALSE`; `created_at TIMESTAMPTZ NOT NULL`, `updated_at TIMESTAMPTZ NOT NULL`, `deleted_at TIMESTAMPTZ NULL`. Listing status independent of moderation. Public = `APPROVED+ACTIVE+unblocked+non-deleted`. No experience.
- **Indexes:** `idx_livestock_public_search (region_id,district_id,livestock_type,created_at DESC) WHERE public...`; `idx_livestock_public_name (LOWER(title)) WHERE public...`; `idx_livestock_public_price (price) WHERE public...`; `idx_livestock_owner_user_id (owner_user_id,created_at DESC) WHERE deleted_at IS NULL` (non-unique); `idx_livestock_moderation_pending (created_at ASC) WHERE moderation_status='PENDING' AND deleted_at IS NULL`; `idx_livestock_moderation_status (moderation_status,created_at ASC) WHERE deleted_at IS NULL`; `idx_livestock_public_type (livestock_type,created_at DESC) WHERE public...` (supports type-only public filtering; the composite search index starts with region/district). Stable `id` tiebreaker. No unnecessary uniqueness.

#### `livestock_listing_photos`
- **PK:** `id UUID`. **FK:** `listing_id UUID NOT NULL → livestock_listings(id) ON DELETE CASCADE`.
- **Columns:** `storage_key VARCHAR(255) NOT NULL UNIQUE`; `content_type VARCHAR(64) NOT NULL CHECK (content_type IN ('image/jpeg','image/png','image/webp'))`; `size_bytes BIGINT NOT NULL CHECK (size_bytes>0 AND size_bytes<=5242880)`; `display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order>=0)`; `is_primary BOOLEAN NOT NULL DEFAULT FALSE`; `created_at TIMESTAMPTZ NOT NULL`. **Max 5 per listing enforced at domain/application.** Partial unique `uq_livestock_listing_photos_one_primary (listing_id) WHERE is_primary=TRUE`. Unique constraint `uq_livestock_listing_photos_listing_order (listing_id,display_order) DEFERRABLE INITIALLY DEFERRED` guarantees unique ordering at commit while allowing the service's in-transaction renumbering swaps; its index replaces the earlier non-unique `idx_livestock_listing_photos_listing_order`. Server-generated key; no client filename; no raw paths. Orphan cleanup documented.
- **Rollback:** `DROP TABLE livestock_listing_photos;` / `DROP TABLE livestock_listings;`. Follow-up changeSet rollback drops the type index, recreates the non-unique photo-order index, then drops the unique ordering constraint (reverse dependency order). Destructive rollback is verified structurally, not executed against the shared Testcontainers database.
- **Persistence (M05.2 Checkpoint B):** `LivestockListingRepositoryAdapter` (Spring Data JPA + `Specification`) and `LivestockPhotoRepositoryAdapter`. Public queries always add `moderation_status=APPROVED`, `listing_status=ACTIVE`, `is_owner_blocked=FALSE`, `deleted_at IS NULL`; owner queries scope by `owner_user_id` + non-deleted; moderation queries exclude deleted and sort FIFO. Pagination is clamped in the service; sort fields are whitelisted with an `id` tiebreaker.

---

### 4.6 Moderation Module Tables

> **Status: M06.0 IMPLEMENTED (Liquibase `008-create-moderation-actions.yaml`).**
> The reviewed design (constraints, metadata allowlist, append-only trigger,
> FK deletion behavior) is in `docs/M06_ADMIN_MANAGEMENT_PLAN.md` §6. Summary:

#### `moderation_actions`
- **PK:** `id UUID`
- **FK:** `moderator_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT` (an admin with audit history cannot be hard-deleted; the MVP has no user deletion)
- **Columns:**
  - `target_type VARCHAR(32) NOT NULL` — `CHECK (target_type IN ('VETERINARIAN_PROFILE', 'PHARMACY_PROFILE', 'LIVESTOCK_LISTING', 'USER', 'PROVIDER_APPLICATION'))`
  - `target_id UUID NOT NULL` — logical reference to target entity ID (no cross-module polymorphic FK; survives target deletion)
  - `action_type VARCHAR(32) NOT NULL` — `CHECK (action_type IN ('APPROVE', 'REJECT', 'BLOCK_USER', 'UNBLOCK_USER'))`
  - `reason TEXT NULL` — required (trimmed ≥3) by DB CHECK for `REJECT` and `BLOCK_USER`
  - `metadata JSONB NULL` — `CHECK (jsonb_typeof(metadata) = 'object')`; allowlisted non-sensitive keys only
  - `created_at TIMESTAMPTZ NOT NULL` (no `updated_at`; append-only)
- **Indexes:**
  - `idx_moderation_actions_target (target_type, target_id, created_at DESC)`
  - `idx_moderation_actions_moderator (moderator_id, created_at DESC)`
  - `idx_moderation_actions_created_at (created_at DESC)`
- **Tamper resistance:** trigger `trg_moderation_actions_append_only` rejects `UPDATE` and `DELETE`; the repository exposes insert/find only and there is no HTTP mutation route.

---

## 5. Indexing & Query Performance Strategy

1. **Partial Indexes for Hot Public Queries:** Because public directories and the livestock marketplace only query records that are `APPROVED`, unblocked, non-deleted (and `ACTIVE` for livestock), PostgreSQL partial indexes keep index size tiny and query plans fast without needing Elasticsearch.
2. **Moderation Queue Partial Indexes:** `WHERE approval_status = 'PENDING' AND deleted_at IS NULL` allows FIFO admin review sorting (`ORDER BY created_at ASC`) with zero table scan overhead.
3. **Denormalized `is_owner_blocked` Flag:** Maintained transactionally when `Moderation` blocks or unblocks a user (`UserAccount` -> `Veterinary`, `Pharmacy`, `Livestock` ports). This eliminates cross-module joins to `users` on every public search query.
4. **Search Text Filtering (MVP):** Keyword search on titles/names/breeds uses PostgreSQL `ILIKE` with optional `pg_trgm` GIN indexes if query volume grows in M06/post-MVP; no external search engine is required.
