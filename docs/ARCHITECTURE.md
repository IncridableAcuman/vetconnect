# VetConnect — System Architecture

## 1. Architectural Style

VetConnect is designed as a **Modular Monolith** built with **Java 21** and **Spring Boot 3.x** on the backend, paired with a **Single-Page Application (SPA)** built with **React**, **TypeScript**, and **Feature-Sliced Design (FSD)** on the frontend, backed by **PostgreSQL 16+**.

Key guiding principles:
- **Modular Monolith:** Single deployable backend artifact with strict compile-time/package boundaries between business modules. No distributed systems overhead (no microservices, no message brokers, no Redis).
- **Domain-Driven Design (DDD) & Clean Architecture per Module:** Each business module separates its REST/web adapters, application use cases, domain entities/rules, and persistence adapters.
- **Explicit Module Boundaries:** Modules communicate exclusively through defined application interfaces (ports/facades) and shared read-only contracts—never by injecting or querying another module's JPA repositories or internal entities.
- **Simplicity & Pragmatism:** Avoid premature abstractions, generic CRUD base services, or bloated event buses. Keep domain logic cohesive and testable.

---

## 2. System Context & Deployment Topology

```mermaid
flowchart LR
    User["Users / Providers / Admins\n(Web Browser - Uzbek UI)"]
    SPA["React + TypeScript SPA\n(Vite / Tailwind / shadcn/ui)"]
    API["VetConnect Modular Monolith\n(Spring Boot 3.x / Java 21)\n/api/v1/*"]
    DB[("PostgreSQL 16+\n(Liquibase Managed)")]
    FS[("Local Docker Volume\nUploaded Livestock Images")]

    User --> SPA
    SPA -->|HTTPS / REST JSON + JWT| API
    API -->|JDBC / Spring Data JPA| DB
    API -->|FileStoragePort| FS
```

Infrastructure components are strictly limited to **Docker**, **Docker Compose**, **PostgreSQL 16+**, and **Git**.

---

## 3. Backend Module Architecture

### 3.1 Exactly Five Business Modules

1. **Identity (`com.vetconnect.identity`)**
   - **Responsibilities:** User registration, authentication, JWT access token issuance, refresh token rotation/revocation with family reuse detection, user profile management, role assignment (`USER`, `PROVIDER`, `ADMIN`), provider application review, secure ADMIN bootstrap, and account status enforcement (`ACTIVE`, `BLOCKED`).
   - **Exposed Contracts:**
     - `IdentityQueryPort`: `findUserSummary(userId)` returning `IdentityUserSummary` (`id`, `phoneNumber`, `email`, `firstName`, `lastName`, `status`, `roles`) and `isUserActive(userId)` for the JWT filter and internal validation/display.
     - `UserModerationPort`: `blockUser(userId)`, `unblockUser(userId)` invoked solely by `Moderation`; blocking also revokes the user's refresh tokens.
   - **Security Filters:** `JwtAuthenticationFilter` authenticates bearer tokens and re-reads account state/roles from PostgreSQL on every request; `CookieAuthCsrfFilter` guards the cookie-authenticated refresh/logout endpoints. Both plug into `SecurityConfig` through `SecurityFilterContributor`, so the shared kernel never imports Identity internals.

2. **Veterinary (`com.vetconnect.veterinary`)** *(implemented in M03)*
   - **Responsibilities:** `VeterinaryProfile` aggregate creation/update/resubmission by PROVIDER owners (one active profile per provider, soft delete), professional title, specialization, experience, education, description, contact, shared `regionId`/`districtId` + address, approval lifecycle (`PENDING`, `APPROVED`, `REJECTED`), sensitive-edit reapproval, transactional ADMIN review recording `reviewedBy`/`reviewedAt`/`rejectionReason`, provider-owned vs public vs admin DTO separation, and public/admin search & filtering by name, specialization, region, district, minimum experience with stable sorting + pagination.
   - **REST:** public `GET /api/v1/veterinarians[/**]`; provider `POST/GET/PUT /api/v1/provider/veterinary-profile[/me]` + `POST .../me/resubmit`; admin `GET /api/v1/admin/veterinarians[/**]` + `POST .../{id}/approve|reject`.
   - **Persistence:** `veterinarian_profiles` (Liquibase `005-create-veterinary-tables.yaml`, additive, rollback); scalar `user_id`/`region_id`/`district_id` + DB FKs; partial unique active-provider index; partial public/moderation indexes; no Region/District duplication.
   - **Exposed Contracts:**
     - `VeterinaryModerationPort`: `approveProfile(profileId, reviewerId)`, `rejectProfile(profileId, reviewerId, reason)`, `suspendByOwner(userId)`, `restoreByOwner(userId)`, `countPendingReview()` for `Moderation`.

3. **Pharmacy (`com.vetconnect.pharmacy`)** *(implemented in M04)*
   - **Responsibilities:** `PharmacyBranch` aggregate creation/update/soft-delete by PROVIDER owners, **many independent branches per provider** (no one-profile-per-provider constraint), address and working hours management, approval status lifecycle (`PENDING`, `APPROVED`, `REJECTED`), sensitive-edit reapproval, rejected-branch resubmission, transactional ADMIN review recording `reviewedBy`/`reviewedAt`/`rejectionReason`, provider-owned vs public vs admin DTO separation, owner block/restore across all owned branches, and public/admin search & filtering by name, region, and district with stable sorting + pagination.
   - **REST:** public `GET /api/v1/pharmacies[/{id}]`; provider `POST/GET /api/v1/provider/pharmacies`, `GET/PUT /api/v1/provider/pharmacies/{id}`, `POST .../{id}/resubmit`; admin `GET /api/v1/admin/pharmacies[/{id}]` + `POST .../{id}/approve|reject`.
   - **Persistence:** `pharmacy_branches` (Liquibase `006-create-pharmacy-branches.yaml`, additive, rollback); scalar `provider_user_id`/`region_id`/`district_id` + DB FKs; **no unique constraint on the owner**; partial public/moderation/owner indexes; reuses shared Region/District entities.
   - **Exposed Contracts:**
     - `PharmacyModerationPort`: `approveBranch(branchId, reviewerId)`, `rejectBranch(branchId, reviewerId, reason)`, `suspendByOwner(userId)`, `restoreByOwner(userId)`, `countPendingReview()` for `Moderation`.

4. **Livestock (`com.vetconnect.livestock`)** *(M05.1 designed; **M05.2 IMPLEMENTED**. See `docs/M05_1_LIVESTOCK_FOUNDATION.md`. No M06.)*
   - **Responsibilities (M05.1 target):** `LivestockListing` aggregate; `LivestockType` (`CATTLE`,`SHEEP`,`GOAT`,`HORSE`,`OTHER`); `LivestockGender`; `LivestockListingStatus` (`ACTIVE`,`SOLD`,`INACTIVE`, separate from moderation); `ApprovalStatus` (`PENDING`,`APPROVED`,`REJECTED`, reuse M03/M04 naming); `LivestockListingDetails`; `LivestockListingRepository`; `LivestockListingFilter`; `LivestockListingPage`; `LivestockSort`; `LivestockErrors`; ≤5 photos (`LivestockPhoto`, separate `livestock_listing_photos`); ownership from authenticated `USER`/`PROVIDER`; sensitive-edit reapproval; soft delete; owner block; region/district via `LocationQueryPort`; public `APPROVED+ACTIVE`+unblocked+non-deleted. **No** payments/delivery/chat/auctions/GPS/health.
   - **Persistence (M05.2):** additive `007-create-livestock-tables.yaml` `livestock_listings` + `livestock_listing_photos`; scalar `owner_user_id`/`region_id`/`district_id` + DB FKs; `VARCHAR+CHECK`; partial public/owner/moderation indexes; public type index; stable `id`; rollback; PG16; **no unique owner**. UZS-only; `moderation_status`≠`listing_status`; `age_in_months`; `address`. `LivestockListingRepositoryAdapter` (Spring Data JPA + Specifications) and `LivestockPhotoRepositoryAdapter` enforce public visibility in the query (`APPROVED`+`ACTIVE`+unblocked+non-deleted), owner scoping, moderation FIFO, whitelisted sort + `id` tiebreaker; photo ordering is a `DEFERRABLE` unique constraint. Checkpoint B integration tests cover mapping, soft delete, visibility, filters, pagination, cascade and DB invariants.
   - **Exposed Contracts (M06; contract implemented in Livestock, M06 module not started):**
     - `LivestockModerationPort`: `approveListing`, `rejectListing`, `suspendByOwner`, `restoreByOwner`, `countPendingReview` for `Moderation`.
   - **Photo storage (M05.2 Checkpoint D):** `LivestockPhotoStoragePort` + `LocalLivestockPhotoStorageAdapter` (local FS, server keys, `nosniff`, no raw paths, no cloud) and `LivestockPhotoOrphanCleanup` (scheduled, root-confined, grace period, disabled by default). Docker persists binaries through the `livestock_photos` named volume. `FileStoragePort` in shared not present.

5. **Moderation (`com.vetconnect.moderation`)** *(M06.0: audit foundation implemented; admin management surface planned for M06.1–M06.5)*
   - **Responsibilities:** Admin moderation workflow orchestration (approve/reject veterinarian profiles, pharmacy profiles, livestock listings; block/unblock users) and immutable audit logging via `ModerationAction`. The audit is written through a shared `AdminAuditPort` implemented here, so every admin mutation path records exactly one append-only action. User block/unblock orchestrates the Identity account change plus the target modules' owner-suspend/restore ports in one transaction.
   - **Exposed Contracts:** `AdminAuditPort` (shared interface, implemented here) and read/admin services; no target module depends on `Moderation`. See `docs/M06_ADMIN_MANAGEMENT_PLAN.md`.

### 3.2 Shared Technical Layer & Reference Kernel (`com.vetconnect.shared`)

`shared` is **not** a business module. It holds cross-cutting technical primitives and static read-only administrative reference data:
- **Security context helpers:** `CurrentUserProvider` (extracts authenticated `userId`, `roles` from Spring `SecurityContext`).
- **Common web/error primitives:** `PageResponse<T>`, `ApiErrorResponse`, global `@RestControllerAdvice`, OpenAPI configuration.
- **Static Location Reference Kernel:** Read-only `Region` and `District` lookup entities, `LocationQueryPort` (validates `districtId` belongs to `regionId`), and public read-only `/api/v1/locations/**` controller for dropdown data.
- **File Storage Abstraction (PLANNED, not in code):** ADR-007 *plans* a `FileStoragePort` + `LocalFileStorageAdapter`, but **no such class exists in `com.vetconnect.shared`** today. M05.1 (Livestock) does not assume it; `docs/M05_1_LIVESTOCK_FOUNDATION.md` designs `LivestockPhotoStoragePort`. No cloud storage.

---

## 4. Internal Module Structure (Clean Architecture)

Each of the five business modules follows a uniform four-layer internal package layout:

```text
com.vetconnect.<module>/
├── api/                    # Public cross-module ports/contracts & DTOs (ONLY package other modules may import)
├── application/            # Use-case services (@Service, @Transactional), command/query handlers, mappers
├── domain/                 # Rich domain entities, value objects, enums, domain invariants, repository interfaces
└── infrastructure/         # Spring Data JPA entities/repositories, REST controllers, module-specific adapters
```

### Key Clean Architecture Rules Within Modules
- **Domain Purity:** Domain entities encapsulate state transitions and invariants (e.g., `listing.markAsSold()`, `listing.resubmitAfterEdit()`, `profile.approve()`, `profile.reject(reason)`), avoiding anemic services that mutate raw fields everywhere.
- **Controller Isolation:** REST controllers reside in `infrastructure/web` (or `web`), delegate immediately to `application` use cases, and perform input DTO validation via Bean Validation (`@Valid`).
- **Transaction Boundary:** Application services define `@Transactional` boundaries. Moderation operations execute in a single ACID transaction covering both the target module's status update (via port) and `ModerationAction` persistence.

---

## 5. Module Dependency Rules (Acyclic Graph)

```mermaid
flowchart TD
    Moderation["Moderation Module"]
    Veterinary["Veterinary Module"]
    Pharmacy["Pharmacy Module"]
    Livestock["Livestock Module"]
    Identity["Identity Module"]
    Shared["Shared Technical & Location Kernel"]

    Moderation -->|api ports| Veterinary
    Moderation -->|api ports| Pharmacy
    Moderation -->|api ports| Livestock
    Moderation -->|api ports| Identity

    Veterinary -->|api ports| Identity
    Pharmacy -->|api ports| Identity
    Livestock -->|api ports| Identity

    Veterinary --> Shared
    Pharmacy --> Shared
    Livestock --> Shared
    Identity --> Shared
    Moderation --> Shared
```

### Non-Negotiable Dependency Constraints
1. **No Circular Dependencies:** `Identity`, `Veterinary`, `Pharmacy`, and `Livestock` MUST NOT depend on `Moderation`. `Veterinary`, `Pharmacy`, and `Livestock` MUST NOT depend on one another.
2. **Contract-Only Imports:** A module may only import types from another module's `<module>.api` package (interfaces and immutable DTO records). Importing `<module>.domain`, `<module>.application`, or `<module>.infrastructure` across module boundaries is forbidden.
3. **No Cross-Module JPA Joins or Foreign Keys to Unowned Entities:** Business modules store scalar `UUID ownerUserId` (not `@ManyToOne User`) and `UUID regionId` / `UUID districtId` (verified via `LocationQueryPort`). Database-level FKs to `users`, `regions`, and `districts` enforce relational integrity at PostgreSQL level while keeping JPA domain models decoupled.
4. **Enforceable via Tests:** ArchUnit tests (added in M01/M02) will automatically fail the build if any module violates package visibility or introduces a dependency cycle.

---

## 6. Frontend Architecture (Simplified Feature-Sliced Design)

The frontend is a single **React + TypeScript + Vite** SPA serving both public users and admins, structured using simplified **Feature-Sliced Design (FSD)**:

```text
src/
├── app/          # App entry, Router, React Query client, AuthProvider, global Tailwind styles, layouts
├── pages/        # Route-level pages (PublicHome, Login, Register, VeterinariansPage, VetDetailPage,
│                 #   PharmaciesPage, PharmacyDetailPage, ProviderPharmaciesPage, AdminPharmaciesPage,
│                 #   LivestockMarketPage, LivestockDetailPage,
│                 #   ProfilePage, MyListingsPage, MyProviderProfilePage, AdminModerationPage)
├── widgets/      # Composite blocks: Header, Footer, DirectoryFilters, LivestockGrid,
│                 #   ProviderProfileCard, AdminQueueTable, UserManagementTable
├── features/     # User actions & mutations: auth-login, auth-register, create-livestock,
│                 #   edit-livestock, upload-livestock-images, manage-vet-profile,
│                 #   manage-pharmacy, pharmacy-moderation, moderation-review, user-blocking
├── entities/     # Domain models, Zod schemas, TanStack Query hooks/keys, presentational cards:
│                 #   user, veterinarian, pharmacy, livestock, location, moderation-action
└── shared/       # Axios/fetch client with JWT refresh queue, shadcn/ui primitives,
                  #   Uzbek localization constants/helpers, formatters, validation utils
```

### Frontend Architectural Rules
1. **Strict Unidirectional Imports:** `app -> pages -> widgets -> features -> entities -> shared`. Lower layers never import from upper layers; slices within the same layer do not import each other directly.
2. **Unified Application with Role-Guarded Admin Routes:** The Admin Dashboard resides under `/admin/*` inside the same React app, protected by a `RoleGuard` (`ADMIN`) and code-split via `React.lazy` so regular visitors do not download admin bundle code.
3. **State Separation:**
   - **Server state** (listings, profiles, queues, user profile, regions/districts) is managed exclusively by **TanStack Query** with explicit query key factories per entity.
   - **Form state & client validation** use **React Hook Form + Zod** mirroring backend Bean Validation rules and presenting clear Uzbek validation messages.
   - **Auth session state** (access token in memory/session context + refresh trigger) lives in `app`/`shared` API interceptors.
4. **Uzbek-First UI:** All navigation, form labels, status badges, enums (e.g., `CATTLE -> Qoramol`), and user-facing validation errors render in Uzbek.
