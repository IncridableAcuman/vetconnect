# VetConnect — Architecture Decision Records (ADRs)

This document captures key architectural decisions for the VetConnect MVP, including rationale, alternatives evaluated, and trade-offs.

---

## ADR-001: Modular Monolith over Microservices
- **Status:** Accepted
- **Context:** VetConnect requires clear domain separation across Identity, Veterinary, Pharmacy, Livestock, and Moderation while keeping infrastructure minimal for an MVP.
- **Decision:** Build a single Spring Boot **Modular Monolith** with strict internal package boundaries (`api`, `application`, `domain`, `infrastructure`) enforced by ArchUnit tests.
- **Alternatives Considered:**
  - *Microservices (5 separate Spring Boot services + API Gateway + Kafka/RabbitMQ):* Rejected due to operational overhead, distributed transactions, network latency, and explicit MVP exclusion of RabbitMQ/microservices.
  - *Unstructured Layered Monolith (shared controllers/services/repositories):* Rejected because cross-table coupling leads to spaghetti dependencies and hard-to-maintain code.
- **Consequences:** Single deployable JAR, ACID transactions across moderation actions and target module updates, zero network serialization between modules, and clear extraction seams if any module later needs independent scaling.

---

## ADR-002: Static Geographic Reference Data (`Region`, `District`) as Shared Reference Kernel
- **Status:** Accepted
- **Context:** `Veterinary`, `Pharmacy`, and `Livestock` all filter by Uzbekistan Regions and Districts, yet the architecture permits strictly five business modules without adding a sixth `Location` business module.
- **Decision:** Model `Region` and `District` as immutable, Liquibase-seeded reference tables inside `shared` (Shared Reference Kernel), exposed via `LocationQueryPort` and read-only `/api/v1/locations/**` endpoints.
- **Alternatives Considered:**
  - *Creating a 6th `Location` business module:* Rejected because it violates the 5-module constraint for static lookup data.
  - *Duplicating region/district enums in every module:* Rejected because ~200 districts across 14 regions are relational data requiring consistent IDs and Uzbek labels.
- **Consequences:** All modules share consistent geographic IDs with foreign-key integrity and zero cross-module business coupling.

---

## ADR-003: Phone Number (`+998...`) as Primary Login Identifier
- **Status:** Accepted *(pending PO confirmation on SMS OTP)*
- **Context:** Target users are livestock owners, rural farmers, veterinarians, and local pharmacies in Uzbekistan, many of whom do not actively use email.
- **Decision:** Use Uzbekistan E.164 phone number (`+998XXXXXXXXX`) as the required unique login identifier, with `email` as an optional profile field.
- **Alternatives Considered:**
  - *Email-only login:* Rejected due to high friction for rural livestock owners in Uzbekistan.
  - *Phone + mandatory SMS OTP at launch:* Deferred from initial schema/infrastructure until an external SMS provider (e.g., Eskiz.uz / PlayMobile) is approved by the Product Owner.
- **Consequences:** Smooth onboarding for target market; clean path to add OTP verification later without changing the `users.phone_number` identity key.

---

## ADR-004: Dual Status Model for Livestock Listings (`moderation_status` + `listing_status`)
- **Status:** Accepted
- **Context:** Livestock listings must undergo admin approval (`PENDING`, `APPROVED`, `REJECTED`) AND support seller lifecycle transitions (`ACTIVE`, `SOLD`, `INACTIVE`).
- **Decision:** Separate `moderation_status` and `listing_status` into two independent columns/enums rather than a single merged status enum.
- **Alternatives Considered:**
  - *Single combined status (`PENDING, APPROVED, REJECTED, SOLD, INACTIVE`):* Rejected because archiving or un-archiving a listing would overwrite or obscure whether the listing had passed moderation.
- **Consequences:** Clear invariant separation; public marketplace simply queries `moderation_status = 'APPROVED' AND listing_status = 'ACTIVE'`; sellers can mark listings sold/inactive independently of moderation state.

---

## ADR-005: `VARCHAR` + `CHECK` Constraints for Enums Instead of PostgreSQL Native `ENUM`
- **Status:** Accepted
- **Context:** Domain statuses and categories (`AnimalCategory`, `VeterinarySpecialization`, `ApprovalStatus`, etc.) may gain new values in future milestones.
- **Decision:** Store enums as `VARCHAR(32)` with PostgreSQL `CHECK` constraints managed in Liquibase, mapped via `@Enumerated(EnumType.STRING)`.
- **Alternatives Considered:**
  - *PostgreSQL native `CREATE TYPE ... AS ENUM`:* Rejected because altering or removing values in PostgreSQL enums requires awkward DDL migrations and JPA custom type mapping.
- **Consequences:** Simple Liquibase migrations, strict DB-level value enforcement, and effortless readability in SQL queries.

---

## ADR-006: Database-Backed Refresh Token Rotation + Denormalized `is_owner_blocked`
- **Status:** Accepted
- **Context:** Redis is excluded from the MVP stack, yet blocking a user by an Admin must revoke sessions promptly and hide the blocked user's public listings/profiles without cross-module SQL joins.
- **Decision:**
  1. Store SHA-256 hashed opaque refresh tokens in `refresh_tokens` (`Identity` module) with rotation and reuse detection, paired with 15-minute JWT access tokens and an active-user check.
  2. Maintain `is_owner_blocked` flag on `veterinarian_profiles`, `pharmacy_branches`, and `livestock_listings` updated transactionally via module ports when `Moderation` blocks/unblocks a user.
- **Alternatives Considered:**
  - *Stateless refresh JWTs with no DB table:* Rejected because blocked users or logged-out sessions could not be revoked.
  - *Cross-module SQL joins to `users` in every directory search:* Rejected because it breaks module data encapsulation and slows public queries.
- **Consequences:** Instant session revocation and public hiding on user block with zero Redis dependency and zero cross-module repository joins.

---

## ADR-007: Local Volume File Storage Behind `FileStoragePort`
- **Status:** Accepted *(planned; **`FileStoragePort`/`LocalFileStorageAdapter` not yet present in code** — verified; nothing claimed as implemented)*
- **Context:** Livestock listings require image uploads, while external object storage (S3/MinIO) is not part of the MVP infrastructure stack.
- **Decision:** Define a `FileStoragePort` abstraction in `shared` and implement `LocalFileStorageAdapter` backed by a persistent Docker volume, paired with strict magic-byte validation and `ImageIO` re-encoding. **M05.1 (Livestock) verifies no such class exists and does NOT assume it; it designs `LivestockPhotoStoragePort` instead.**
- **Alternatives Considered:**
  - *Storing image binaries in PostgreSQL `BYTEA`:* Rejected due to database bloat, backup overhead, and poor HTTP caching/streaming.
  - *Adding MinIO/S3 immediately:* Deferred to post-MVP multi-node scaling to keep Docker Compose minimal.
- **Consequences:** Zero extra infrastructure for MVP while keeping storage replacement (to S3/MinIO) a one-adapter change.

---

## ADR-008: Single React SPA with Simplified Feature-Sliced Design & Code-Split Admin
- **Status:** Accepted
- **Context:** The platform needs a public marketplace/directory, user account/listing management, and an admin moderation dashboard inside one React application.
- **Decision:** Use simplified FSD (`app`, `pages`, `widgets`, `features`, `entities`, `shared`) with `React.lazy` code-splitting for `/admin/*` routes guarded by `ADMIN` role.
- **Alternatives Considered:**
  - *Separate Admin React app:* Rejected by specification (admin dashboard must be part of the same React app) and avoids duplicating UI primitives, auth client, and entity types.
- **Consequences:** Shared Zod schemas, API client, and `shadcn/ui` components with clean layer boundaries and zero admin JS bloat for public visitors.

---

## ADR-009: Unified API Response Envelope & Correlation ID Tracking (M01 Refinement)
- **Status:** Accepted
- **Context:** M01 standardizes cross-cutting observability and client parsing via a uniform API envelope (`success`, `data`/`error`, `timestamp`, `correlationId`) across all endpoints. (M00 `API_DESIGN.md` originally showed unwrapped payloads and top-level `fieldErrors`.)
- **Decision:** Wrap all REST responses in `ApiResponse<T>` (`success: true`, `data`, `timestamp`, `correlationId`) and all errors in `ApiErrorResponse` (`success: false`, `error: { code, message, details }`, `timestamp`, `correlationId`), backed by a servlet `CorrelationIdFilter` propagating `X-Correlation-Id` into MDC logs and response headers.
- **Consequences:** Consistent client error/success handling in the frontend API client and end-to-end request tracing in structured logs. `API_DESIGN.md` endpoint contracts remain valid inside the `data` field of `ApiResponse<T>`.

---

## ADR-010: UUID Primary Keys for `regions` and `districts` Reference Tables (M01 Refinement)
- **Status:** Accepted
- **Context:** M00 `DATABASE_DESIGN.md` initially proposed `SMALLINT`/`INTEGER` PKs for `regions` and `districts`. M01 mandates UUID primary keys across PostgreSQL tables (`regions.id` and `districts.id` as `UUID`).
- **Decision:** Use deterministic v4/name-based UUIDs for seeded `regions` and `districts` rows in Liquibase (`id UUID PRIMARY KEY`), keeping unique `code` columns (`VARCHAR(32)`/`VARCHAR(64)`) and `region_id UUID` foreign key on `districts`. Future business tables (`veterinarian_profiles`, `pharmacy_branches`, `livestock_listings`) will reference `regions(id)` and `districts(id)` as `UUID`.
- **Consequences:** Uniform `UUID` identifier type across the entire schema and frontend/API DTOs without mixed `Short`/`Integer`/`UUID` ID handling.


---

## ADR-011: USER-Only Public Registration with Provider Applications (M02)
- **Status:** Accepted
- **Context:** M00 `API_DESIGN.md`/`SECURITY.md` originally allowed `register` to accept `accountType` (`USER`/`PROVIDER`), but M02 requires that public registration never grant a trusted role and that `PROVIDER` access come from an approved application.
- **Decision:** `POST /api/v1/auth/register` accepts only `phoneNumber`, `password`, `firstName`, `lastName`, and optional `email`, and always assigns the seeded `USER` role. A `USER` submits `provider_applications`; only an `ADMIN` can approve, and approval grants `PROVIDER` in the same transaction as the review record. A partial unique index allows at most one `PENDING` application per user while permitting reapplication after rejection.
- **Alternatives Considered:**
  - *Keep `accountType` on registration and grant `PROVIDER` immediately:* Rejected because it lets anyone self-assign a trusted role and bypasses moderation.
  - *Require ADMIN to edit the user's roles directly:* Rejected because it lacks an auditable application/review trail and role assignment would be easy to misuse.
- **Consequences:** Clear privilege-escalation boundary, auditable provider onboarding, and a frontend flow that shows `PENDING`/`APPROVED`/`REJECTED` application states. M03 professional profiles can build on the approved role instead of re-implementing approval.

---

## ADR-012: HttpOnly Refresh Cookie with Custom CSRF Check (M02)
- **Status:** Accepted
- **Context:** Refresh tokens must be usable across reloads but unreadable by JavaScript, while the API is stateless JWT and cannot rely on a server session for CSRF tokens.
- **Decision:** Store the raw refresh token only in an `HttpOnly`, `Secure` (production), `SameSite=Lax` cookie scoped to `/api/v1/auth`. Protect `POST /auth/refresh` and `POST /auth/logout` with a custom `X-CSRF-Protection: 1` header plus an `Origin`/`Referer` check against `CORS_ALLOWED_ORIGINS`. Keep Spring CSRF disabled for the bearer API, but use a module-contributed `CookieAuthCsrfFilter`. The frontend keeps only the access token in memory and performs a single-flight refresh with `credentials: 'include'`.
- **Alternatives Considered:**
  - *Refresh token in `localStorage`:* Rejected because any XSS can exfiltrate a long-lived credential.
  - *Spring session-based CSRF tokens:* Rejected because the API is stateless and has no server session store.
  - *Cookie with `SameSite=Strict`:* Rejected because the SPA and API may be on different origins in development, breaking the refresh flow.
- **Consequences:** Refresh tokens are protected from XSS reads, cross-site POSTs lack credentials, and forged refresh/logout requests fail before reaching controllers. Concurrent frontend refreshes share one request, preventing refresh storms and infinite loops.

---

## ADR-013: Veterinary Profile Modeling & Approval Workflow (M03)
- **Status:** Accepted
- **Context:** M03 implements the Veterinary module. Providers need a single trusted professional profile; content must pass admin review before public listing; edits after approval must not silently bypass review; the existing schema docs (M00) differ from the M03 field set.
- **Decision:**
  1. **`VeterinaryProfile` aggregate** in `com.vetconnect.veterinary`, table `veterinarian_profiles`, `UUID` PK, scalar `user_id`/`region_id`/`district_id` + DB FKs (no cross-module JPA joins; no duplicated `Region`/`District`; validation via shared `LocationQueryPort`, extended additively with `findRegionById`/`findDistrictById`).
  2. **One active profile per provider:** partial unique index `uq_veterinarian_profiles_active_user (user_id) WHERE deleted_at IS NULL` + service check → `409 DUPLICATE_VETERINARY_PROFILE`; **soft delete** (`deleted_at`) frees the constraint; deleted profiles never public.
  3. **Approval workflow:** `ApprovalStatus` `PENDING`/`APPROVED`/`REJECTED`, `VARCHAR(32)` + `CHECK`. New = `PENDING`. Only `ADMIN` approves/rejects (security + domain), transactionally, recording `reviewedBy` + `reviewedAt`; rejection requires a **meaningful** `rejectionReason` (trimmed ≥3); reviewer ≠ owner. Only `APPROVED`, unblocked, non-deleted profiles are public. `REJECTED` can be edited + `POST .../me/resubmit`. **Sensitive edits** to `APPROVED` return to `PENDING` (cleared `rejectionReason`); no-op edits keep approval; `PENDING` stays pending.
  4. **No client-controlled state:** owner DTO has only content fields; `providerUserId` comes from the authenticated principal; moderation fields server-set; `/me` provider endpoints + `@PreAuthorize`. Provider cannot self-approve; no IDOR.
  5. **DTO separation:** `VeterinarianPublicDto` (no moderation/provider/internal fields) vs provider `VeterinaryProfileDto` vs admin `VeterinaryModerationDto`.
  6. **Specialization** is a validated free-text `VARCHAR(100)` (not a restrictive enum CHECK) with case-insensitive filtering; curated suggestions are frontend-only. **Stable sorting:** whitelisted `sort` + `id` tiebreaker; moderation queue FIFO `createdAt,id`.
  7. **`VeterinaryModerationPort`** for M05 (`approveProfile`, `rejectProfile`, `suspendByOwner`, `restoreByOwner`, `countPendingReview`); denormalized `is_owner_blocked` (default false, filtered on public, not exposed publicly); blocking itself is M05.
  8. **Additive Liquibase** `005-create-veterinary-tables.yaml`, never modifying M01/M02 changeSets; rollback `DROP TABLE`.
  9. **M03 scope:** only the Veterinary module; **Pharmacy** remains unimplemented; no Moderation-orchestration module, no extra features.
- **Alternatives Considered:** combined status with listing lifecycle; client-supplied provider id; single DTO; separate `veterinarian_specializations` table; restrictive specialization enum; non-transactional review; hard delete.
- **Consequences:** consistent with ADR-001/002/005/006/009/010/011; M05 can wire `VeterinaryModerationPort` + `ModerationAction` without reworking the domain; public queries are index-backed.

---

## ADR-014: M05.1 Livestock Marketplace Foundation (Design, Not Implemented)
- **Status:** Accepted *(M05.1 designed; **not implemented** in code; no migration executed)*
- **Context:** M05.1 is a planning/foundation milestone for the `com.vetconnect.livestock` module, which is currently a package skeleton. M01–M04 (Identity, Veterinary, Pharmacy, shared kernel) are implemented and must be preserved.
- **Decision:** Reuse existing conventions rather than invent parallel ones: `ApprovalStatus{PENDING,APPROVED,REJECTED}` (M03/M04 naming, separate livestock enum); `moderation_status` **separate** from `listing_status` (`ACTIVE`/`SOLD`/`INACTIVE`, ADR-004); `VARCHAR+CHECK`; `TIMESTAMPTZ`; `BaseAuditableEntity`; soft delete; `is_owner_blocked`; scalar `owner_user_id`/`region_id`/`district_id` + DB FKs; `LocationQueryPort.isDistrictInRegion`; `ApiResponse`/`PageResponse`/`ApiErrorResponse`; `@PreAuthorize` + ownership; no client-controlled moderation/owner fields; sensitive-edit reapproval. `LivestockListing` aggregate + `LivestockType`/`LivestockGender`/`LivestockListingStatus`/`LivestockListingDetails`/`LivestockListingRepository`/`LivestockListingFilter`/`LivestockListingPage`/`LivestockSort`/`LivestockErrors`. Additive `007` `livestock_listings` + `livestock_listing_photos` (≤5, ordered, one primary; **no unnecessary uniqueness**; no PostGIS) **documented, not executed**; do not modify `001`–`006`. Photos via `LivestockPhotoStoragePort`; **no cloud provider dependency; no `FileStoragePort` in code** (ADR-007 planned only). `LivestockModerationPort` designed for **M06**, not implemented. Public `APPROVED+ACTIVE`+unblocked+non-deleted. Owner = authenticated `USER`/`PROVIDER`.
- **Alternatives Considered:** reusing `PharmacyBranch`/`VeterinaryProfile`; a shared `ApprovalStatus` module move; implementing now; executing migration; cloud storage; `livestock_images` name. 
- **Consequences:** Clean M05.2 implementation path; honest "designed not implemented" status; no coupling to `Moderation`; preserve M01–M04. **Full design + open questions + M05.2 plan: `docs/M05_1_LIVESTOCK_FOUNDATION.md`.** No M05.2/M06 started.

---

## ADR-015: M05.2 Livestock Marketplace Implementation (Resolved M05.1 Questions)
- **Status:** Accepted *(M05.2 implemented; no M06)*
- **Context:** M05.1 designed `LivestockListing` + open questions; M05.2 implements.
- **Decisions (resolve M05.1):**
  - **Currency UZS only** (`currency='UZS'`, DB `CHECK currency IN ('UZS')`, domain enforces; no USD).
  - **Photo table `livestock_listing_photos`** + `LivestockPhoto`; supersedes earlier `livestock_images`.
  - `LivestockType`=CATTLE/SHEEP/GOAT/HORSE/OTHER; `livestock_type`. 
  - `LivestockGender`=MALE/FEMALE/MIXED. 
  - `LivestockListingStatus`=ACTIVE/SOLD/INACTIVE, **separate** `moderation_status`=PENDING/APPROVED/REJECTED; non-sensitive status no reapproval.
  - **age = `ageInMonths`** int (`age_in_months`, optional, 0..600); `weightKg` optional; **address** optional `address` + `contactPhone`.
  - `price NUMERIC(15,2)`, `weight_kg NUMERIC(10,2)`, `quantity 1..10000`; no extra fields.
  - `LivestockPhotoStoragePort` + `LocalLivestockPhotoStorageAdapter`; **local filesystem; no cloud/CDN; shared `FileStoragePort` not created** (ADR-007 planned only). ≤5; 5MB; JPEG/PNG/WebP; magic bytes; no client filename/MIME; server keys; path-traversal; `nosniff`; owner-only; orphan compensation + cleanup doc.
  - `LivestockModerationPort` implemented as livestock contract for **M06**, **M06 module not started**. `approveListing`,`rejectListing`,`suspendByOwner`,`restoreByOwner`,`countPendingReview`.
- **Consequences:** reuse M03/M04 conventions; no cross-module refactor; `007` additive + rollback; preserve M01–M04. 
