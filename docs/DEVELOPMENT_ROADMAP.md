# VetConnect — Development Roadmap (M00–M08)

## Overview

Delivery is structured into incremental milestones ordered strictly by architectural dependencies so every layer is verified with automated tests before the next builds on it.

```mermaid
flowchart LR
    M00["M00\nArchitecture & Docs"] --> M01["M01\nBootstrap & Shared"]
    M01 --> M02["M02\nIdentity & Security"]
    M02 --> M03["M03\nVeterinary"]
    M02 --> M04["M04\nPharmacy Directory"]
    M03 --> M51["M05.1\nLivestock Design"]
    M04 --> M51
    M51 --> M52["M05.2\nLivestock Impl"]
    M52 --> M06["M06\nModeration & Admin"]
    M06 --> M07["M07\nUzbek Polish & E2E"]
    M07 --> M08["M08\nProduction Readiness"]
```


---

## M00 — Architecture & Planning *(Completed)*
- **Responsibilities:** Inspect repository, define modular monolith boundaries, design database schema, REST API contracts, security model, FSD frontend structure, roadmap, and ADRs.
- **Dependencies:** None.
- **Acceptance Criteria:** All 7 architectural docs in `docs/` created, cross-checked for consistency, zero application code written, explicit PO approval received before M01.
- **Testing Requirements:** Architecture consistency review.

---

## M01 — Repository Bootstrap, Infrastructure & Shared Kernel
- **Responsibilities:**
  - Initialize Git repository, `.gitignore`, root `docker-compose.yml` (PostgreSQL 16+), `.env.example`.
  - Bootstrap Java 21 / Spring Boot 3.x Gradle project with the 5 empty module package roots (`identity`, `veterinary`, `pharmacy`, `livestock`, `moderation`) + `shared`.
  - Configure Liquibase, `regions` & `districts` tables + Uzbekistan seed dataset, OpenAPI/Swagger, `ApiErrorResponse` global handler, `PageResponse`, `LocationQueryPort`, and `/api/v1/locations/**`.
  - Bootstrap React + TypeScript + Vite + Tailwind CSS + shadcn/ui + React Router + TanStack Query + React Hook Form + Zod with simplified FSD folder skeleton.
- **Dependencies:** M00 approved.
- **Acceptance Criteria:** `docker compose up` starts PostgreSQL; backend boots cleanly and applies Liquibase location seed; Swagger UI reachable; frontend dev server renders placeholder shell; ArchUnit baseline package rule passes.
- **Testing Requirements:** Testcontainers PostgreSQL Liquibase migration smoke test; ArchUnit module dependency test; frontend build/typecheck (`tsc --noEmit`).

---

## M02 — Identity & Security Foundation *(Implemented)*
- **Responsibilities:**
  - Implement `Identity` domain (`User`, `Role`, `RefreshToken`, `ProviderApplication`), Liquibase migrations for `users`, `roles`, `user_roles`, `refresh_tokens`, `provider_applications`, and role seeding (`USER`, `PROVIDER`, `ADMIN`).
  - Implement registration (always `USER`), login, BCrypt hashing, JWT access tokens, refresh token rotation + family reuse detection, logout, provider application workflow, ADMIN bootstrap, `/api/v1/auth/**`, `/api/v1/users/**`, `/api/v1/admin/identity/**`, and `IdentityQueryPort` / `UserModerationPort`.
  - Implement frontend `auth` features (login, register, single-flight token refresh, in-memory access token, auth context, user profile page, provider application page, route guards, logout).
- **Dependencies:** M01.
- **Acceptance Criteria:** Users register only as `USER`, cannot self-register as `PROVIDER` or `ADMIN`, authenticate with JWT, rotate refresh tokens with reuse detection, manage their own profile, and submit provider applications that ADMIN can approve to grant `PROVIDER` transactionally. Blocked users are rejected immediately even with an unexpired access token. Secure ADMIN bootstrap works only when explicitly enabled.
- **Testing Requirements:** JUnit 5 unit tests for token rotation/reuse detection, phone normalization, password hashing, provider application transitions, and admin bootstrap; Testcontainers integration tests for `/auth/**`, `/users/**`, and `/admin/identity/**` security rules (401/403/409/422 checks); frontend tests for form validation, auth state, protected routes, logout, provider application submission, and refresh behavior.

---

## M03 — Veterinary Module *(Veterinary implemented; Pharmacy moved to M04)*
- **Responsibilities:**
  - Implement `Veterinary` module (`VeterinaryProfile` aggregate, `ApprovalStatus` `PENDING`/`APPROVED`/`REJECTED`, additive Liquibase `005-create-veterinary-tables.yaml` `veterinarian_profiles` table/indexes with rollback, `VeterinaryModerationPort`, PROVIDER-owned create/update/resubmit, ADMIN approve/reject transactional review recording `reviewedBy`/`reviewedAt`/`rejectionReason`, public filtered search, sensitive-edit reapproval, one-active-profile-per-provider, soft delete, region/district validation via `LocationQueryPort`).
  - Implement public directory `GET /api/v1/veterinarians[/**]`, provider `/api/v1/provider/veterinary-profile[/me|.../resubmit]`, admin `/api/v1/admin/veterinarians[/**]`, public vs provider vs admin DTOs, and frontend pages `/veterinarians`, `/veterinarians/:id`, `/provider/veterinary-profile`, `/provider/veterinary-profile/status`, `/admin/veterinarians` + dashboard integration. React Hook Form + Zod + TanStack Query; existing auth/role guards; no second auth system.
  - *Pharmacy directory moved to M04.*
- **Dependencies:** M02 (auth, roles, `IdentityQueryPort`, PROVIDER role), M01 (`LocationQueryPort`).
- **Acceptance Criteria:** Providers can create/update/resubmit their own profile; non-approved profiles are hidden from `GUEST`/`USER`; editing an approved profile resets status to `PENDING`; rejected profiles require meaningful reason + can be edited/resubmitted; only ADMIN approves/rejects and cannot self-approve; no client-controlled moderation fields; region/district + specialization filters return stable paginated results; no internal moderation data in public DTOs.
- **Testing Requirements:** Domain state-transition unit tests; application-service tests; Testcontainers Liquibase + API integration tests (public visibility, duplicate active profile, ownership/IDOR, ADMIN authorization, reapproval, resubmission, region/district); frontend directory/filter/form/status/moderation/protected-route tests; typecheck + build.

---

## M04 — Pharmacy Directory & Branch Management *(Implemented)*
- **Responsibilities:**
  - Implement `Pharmacy` module (`PharmacyBranch` aggregate, `ApprovalStatus` `PENDING`/`APPROVED`/`REJECTED`, additive Liquibase `006-create-pharmacy-branches.yaml` `pharmacy_branches` table/indexes with rollback, `PharmacyModerationPort`, `PharmacyBranchRepository`).
  - **Multiple branches per provider:** one PROVIDER can own many independent pharmacy branches; **no** one-profile-per-provider constraint and **no** unique constraint on `provider_user_id`. Each branch has its own approval status + location.
  - Approval workflow: new branches `PENDING`; only `ADMIN` approves/rejects (reason required, meaningful); rejected branches can be edited + resubmitted (`REJECTED → PENDING`); sensitive edits to approved branches return to `PENDING`; provider cannot self-approve; providers cannot modify moderation fields; every review records `reviewedBy` + `reviewedAt`; owner block/restore via port hides/restores every owned branch; soft delete; region/district validated via `LocationQueryPort`.
  - REST: public `GET /api/v1/pharmacies[/{id}]`; provider `POST/GET/PUT /api/v1/provider/pharmacies[/{id}]` + `POST .../{id}/resubmit`; admin `GET /api/v1/admin/pharmacies[/{id}]` (`status` filter, `PENDING` default) + `POST .../{id}/approve|reject`.
  - **Moderation contract:** `com.vetconnect.pharmacy.api.PharmacyModerationPort` — `approveBranch`, `rejectBranch`, `suspendByOwner`, `restoreByOwner`, `countPendingReview`; transactional; no Pharmacy→Moderation dependency; Moderation module not implemented here.
  - Frontend (simplified FSD): public `/pharmacies`, `/pharmacies/:id`, provider `/provider/pharmacies`, admin `/admin/pharmacies`; React Hook Form + Zod + TanStack Query; existing auth/role guards; dashboard integration for USER/PROVIDER/ADMIN with real API data. React + TypeScript + Vite + Tailwind + shadcn/ui.
- **Dependencies:** M02 (auth, roles, `IdentityQueryPort`, PROVIDER role), M01 (`LocationQueryPort`), M03 (established moderation patterns).
- **Acceptance Criteria:** Providers can create/update/resubmit own branches and manage multiple active branches; non-approved/deleted/blocked branches hidden from `GUEST`/`USER`; editing approved resets `PENDING`; rejection requires meaningful reason; only ADMIN moderates and cannot self-approve; no client-controlled moderation/owner fields; no IDOR; region/district consistency; stable paginated filtering; no internal moderation data in public DTOs. Livestock marketplace + media upload are out of M04 scope.
- **Testing Requirements:** Domain state-transition unit tests; application-service tests (multiple branches, ownership/IDOR, region/district, reapproval, resubmission, moderation-port); Testcontainers PostgreSQL 16 Liquibase migration test; API integration tests (public visibility, authorization, ADMIN, blocked owner, soft delete); frontend directory/filter/form/status/moderation/protected-route tests; typecheck + test + build.

---

## M05.1 — Livestock Marketplace: Architecture, Domain Model, Database Design & API Contracts *(M05.1 designed; not implemented)*
- **Responsibilities:** Inspection + **design-only** foundation. See `docs/M05_1_LIVESTOCK_FOUNDATION.md`. `LivestockListing` aggregate + `LivestockType`/`LivestockGender`/`LivestockListingStatus`/`ApprovalStatus` + `LivestockListingDetails`/`LivestockListingRepository`/`LivestockListingFilter`/`LivestockListingPage`/`LivestockSort`/`LivestockErrors`; business invariants; ownership (`USER`/`PROVIDER`, no client owner, no IDOR); moderation separate from listing status; `PENDING→APPROVED/REJECTED`; resubmit; sensitive-edit reapproval; reviewer+timestamp; region/district; ≤5 photos + `LivestockPhotoStoragePort` (no cloud; **no `FileStoragePort` in code**); **additive `007` schema designed, NOT executed**; API contracts `/api/v1/livestock`,`/api/v1/my/livestock`,`/api/v1/admin/livestock`; `LivestockModerationPort` (M06); simplified-FSD frontend plan. **No code, no migration, no M05.2, no M06.**
- **Dependencies:** M01–M04.
- **Acceptance Criteria:** design documented + clearly labeled not-implemented; `docs/` updated; nothing planned marked implemented; builds not broken; existing changes preserved.
- **Testing Requirements:** N/A (design milestone); no migration run; no new tests required; existing suites remain green.

---

## M05.2 — Livestock Marketplace Implementation *(IMPLEMENTED)*
- **Responsibilities:** `com.vetconnect.livestock` domain; `ApprovalStatus`; persistence + `007` additive Liquibase (`livestock_listings`+`livestock_listing_photos`, PG16, rollback); `@Transactional` service; `LocationQueryPort`; public+owner+admin endpoints; public/owner/admin DTOs; `@PreAuthorize`; ownership; no-client-moderation; `LivestockPhotoStoragePort` + local adapter + upload validation + orphan cleanup; FSD `entities/livestock`,`features/manage-livestock`,`features/livestock-moderation`,`widgets/livestock-card`,`widgets/livestock-filters`,`pages/{livestock,livestock-detail,my-livestock,admin-livestock}`; tests; docs sync.
- **Dependencies:** M05.1.
- **Acceptance Criteria:** public approved+active marketplace; owner CRUD + status + resubmit; ≤5 validated photos; only `ADMIN` moderates; sensitive reapproval; no IDOR; no public moderation leakage; no unnecessary uniqueness.
- **Testing Requirements:** domain + service; Testcontainers PG16 migration + API; security; frontend; typecheck+test+build.

---

## M06 — Admin Management & Moderation *(IN PROGRESS: M06.0 and M06.1 implemented; see `docs/M06_ADMIN_MANAGEMENT_PLAN.md`)*
- **Resolved product decisions (review):** no admin can block another admin through the normal workflow; the last active admin can never be blocked or demoted; `PROVIDER` keeps `USER` capabilities unless blocked; `/admin/settings` is not presented as working; per-module moderation APIs stay backward compatible; unified moderation is a UX/aggregation layer; no fabricated historical audit; audit metadata excludes secrets and unnecessary PII.
- **Responsibilities:**
  - Implement the `Moderation` module foundation: append-only `moderation_actions` audit (Liquibase `008`, DB append-only trigger), `AdminAuditPort` shared contract, audit read model.
  - Admin dashboard with real statistics (users/providers/vet/pharmacy/livestock + pending counts) and recent activity from the audit log.
  - Admin user management: searchable/filterable user list, detail, block/unblock with reason, last-active-admin and self-block protection, refresh-token revocation and owner-content suspension via existing ports.
  - Provider application review: admin list/detail/approve/reject with audit (reusing the existing Identity workflow).
  - Unified moderation UX across veterinary/pharmacy/livestock while preserving each module's existing API contract.
  - Admin activity log with filters and pagination.
- **Sub-milestones:**
  - **M06.0** Moderation foundation & admin audit (DB `008`, aggregate, shared audit port, trigger). *(implemented)*
  - **M06.1** Admin dashboard statistics (+ recent activity). *(implemented — `docs/M06_1_ADMIN_DASHBOARD.md`)*
  - **M06.2** User management (list/detail/block/unblock, audit).
  - **M06.3** Provider applications (detail endpoint, admin UI, audit).
  - **M06.4** Unified moderation UX + aggregated pending read model.
  - **M06.5** Admin activity log (API + UI).
  - **M06.6** *(optional)* End-to-end admin verification and docs sync.
- **Dependencies:** M03, M04, M05.2; M06.0 precedes M06.1–M06.5.
- **Acceptance Criteria:** Only `ADMIN` can access `/api/v1/admin/**` and `/admin/*` (URL + method security); the dashboard shows only real data; an admin can block a user with a reason and the user's sessions die, public content disappears and one immutable audit row is written; the last active admin cannot be blocked and an admin cannot block themselves; provider approvals/rejections are audited; each module's existing moderation API contract still works; the activity log is read-only and filterable.
- **Testing Requirements:** Testcontainers PG16 Liquibase + API integration tests (RBAC 401/403, self-block, last admin, block/unblock effects, audit immutability, IDOR/mass assignment, pagination/search validation); domain/application unit tests; ArchUnit zero cycles; frontend component/route tests; real-browser admin QA; typecheck + test + build.

---

## M07 — Uzbek Localization, Public Polish & End-to-End Verification
- **Responsibilities:**
  - Complete Uzbek UI copy, enum translations, region/district labels, empty states, and Uzbek validation error messages across frontend and backend.
  - Build public Home landing page connecting the three MVP journeys (Find Vet, Find Pharmacy, Livestock Market).
  - Mobile-first responsive review for rural/mobile browser users, accessibility audit, and PostgreSQL query plan (`EXPLAIN ANALYZE`) check on search indexes.
- **Dependencies:** M06.
- **Acceptance Criteria:** Complete user journeys work seamlessly in Uzbek across desktop and mobile viewports; all public & protected API contracts match `API_DESIGN.md` and OpenAPI spec.
- **Testing Requirements:** Full backend test suite (unit + Testcontainers + ArchUnit) green; frontend typecheck + production Vite build + component tests for critical forms/guards.

---

## M08 — Production Readiness & Deployment Packaging
- **Responsibilities:**
  - Multi-stage production `Dockerfile`s for Spring Boot backend and static frontend (Nginx reverse proxy routing `/api` and SPA fallback).
  - Production `docker-compose.prod.yml` with persistent volumes for PostgreSQL data and uploaded images.
  - Spring Boot Actuator health/readiness endpoints (`/actuator/health`), structured JSON logging, backup/restore script & runbook for PostgreSQL + upload volume, and security configuration checklist (secrets, CORS, TLS headers).
- **Dependencies:** M07.
- **Acceptance Criteria:** Full stack deploys cleanly via Docker Compose in production profile; healthchecks pass; backup & restore procedure verified; no MVP scope creep introduced.
- **Testing Requirements:** Smoke test against containerized production stack; verification of security headers, file volume persistence across container restarts, and full regression suite pass.
