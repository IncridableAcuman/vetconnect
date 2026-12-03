# VetConnect — Development Roadmap (M00–M07)

## Overview

Delivery is structured into eight incremental milestones (**M00–M07**), ordered strictly by architectural dependencies so every layer is verified with automated tests before the next builds on it.

```mermaid
flowchart LR
    M00["M00\nArchitecture & Docs"] --> M01["M01\nBootstrap & Shared"]
    M01 --> M02["M02\nIdentity & Security"]
    M02 --> M03["M03\nVet & Pharmacy"]
    M02 --> M04["M04\nLivestock & Media"]
    M03 --> M05["M05\nModeration & Admin"]
    M04 --> M05
    M05 --> M06["M06\nUzbek Polish & E2E"]
    M06 --> M07["M07\nProduction Readiness"]
```

---

## M00 — Architecture & Planning *(Current Milestone)*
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

## M02 — Identity & Security Foundation
- **Responsibilities:**
  - Implement `Identity` domain (`User`, `Role`, `RefreshToken`), Liquibase migrations for `users`, `roles`, `user_roles`, `refresh_tokens`, and role seeding (`USER`, `PROVIDER`, `ADMIN`).
  - Implement registration, login, BCrypt hashing, JWT access tokens, refresh token rotation + reuse detection, logout, `/api/v1/auth/**`, `/api/v1/users/**`, and `IdentityQueryPort` / `UserModerationPort`.
  - Implement frontend `auth` feature (login, register, token refresh interceptor, auth context, user profile page, route guards).
- **Dependencies:** M01.
- **Acceptance Criteria:** Users register as `USER` or `PROVIDER`, cannot self-register as `ADMIN`, authenticate with JWT, rotate refresh tokens, and manage own profile. Blocked users are rejected immediately.
- **Testing Requirements:** JUnit 5 unit tests for token rotation/reuse detection and password validation; Testcontainers integration tests for `/auth/**` and `/users/**` security rules (401/403 checks).

---

## M03 — Veterinary & Pharmacy Directories
- **Responsibilities:**
  - Implement `Veterinary` module (`VeterinarianProfile`, Liquibase table/indexes, `VeterinaryModerationPort`, owner CRUD, public filtered search).
  - Implement `Pharmacy` module (`PharmacyProfile`, Liquibase table/indexes, `PharmacyModerationPort`, owner CRUD, public filtered search).
  - Implement frontend directories (filterable Vet & Pharmacy lists, detail pages, provider profile creation/edit pages, status badges showing `PENDING`/`REJECTED` reasons).
- **Dependencies:** M02 (auth, roles, `IdentityQueryPort`), M01 (`LocationQueryPort`).
- **Acceptance Criteria:** Providers can create/update/delete their own profiles; non-approved profiles are hidden from `GUEST` and other users; editing an approved profile resets status to `PENDING`; region/district/specialization filters return paginated results.
- **Testing Requirements:** Domain state-transition unit tests; Testcontainers repository/query & ownership-authorization integration tests (`403` when non-owner edits).

---

## M04 — Livestock Marketplace & Media Upload
- **Responsibilities:**
  - Implement `Livestock` module (`LivestockListing`, `LivestockImage`, Liquibase tables/indexes, `LivestockModerationPort`, owner CRUD, lifecycle `ACTIVE`/`SOLD`/`ARCHIVED`, search/filtering).
  - Implement `LocalFileStorageAdapter` behind `FileStoragePort` with magic-byte validation, size/count limits, ImageIO re-encoding/metadata stripping, path-traversal protection, and `/api/v1/files/**`.
  - Implement frontend Livestock Marketplace (filters for category, breed, age, gender, price, location), listing detail gallery, My Listings page, and multi-image listing wizard.
- **Dependencies:** M02, M01.
- **Acceptance Criteria:** Authenticated users publish livestock listings with up to 5 validated images, set primary image, mark listings `SOLD`/`ARCHIVED`, and search marketplace with combined filters. Malicious/oversized files are rejected (`413`/`415`).
- **Testing Requirements:** Unit tests for listing state transitions and file validator (magic bytes, path traversal); Testcontainers integration tests for multipart upload, image limit enforcement, and search filters.

---

## M05 — Moderation Module & Admin Dashboard
- **Responsibilities:**
  - Implement `Moderation` module (`ModerationAction` Liquibase table, admin queue queries, approve/reject endpoints for vets, pharmacies, and livestock, user list & block/unblock workflow).
  - Wire transactional cross-module moderation orchestration (`Moderation` -> `Identity`, `Veterinary`, `Pharmacy`, `Livestock` ports) ensuring blocked users' tokens are revoked and their content is hidden.
  - Implement code-split Admin Dashboard inside the React app (`/admin/*`: pending queues, rejection reason modal, user block/unblock view, moderation audit log).
- **Dependencies:** M03, M04.
- **Acceptance Criteria:** Only `ADMIN` can access `/api/v1/admin/moderation/**` and `/admin/*`; approvals make content public; rejections require a reason visible to the owner; blocking a user revokes refresh tokens, rejects access tokens, hides their public items, and logs a `ModerationAction`.
- **Testing Requirements:** End-to-end Testcontainers integration tests covering full submit -> moderate -> public visibility lifecycle and admin-only RBAC enforcement; ArchUnit verification confirming zero circular dependencies.

---

## M06 — Uzbek Localization, Public Polish & End-to-End Verification
- **Responsibilities:**
  - Complete Uzbek UI copy, enum translations, region/district labels, empty states, and Uzbek validation error messages across frontend and backend.
  - Build public Home landing page connecting the three MVP journeys (Find Vet, Find Pharmacy, Livestock Market).
  - Mobile-first responsive review for rural/mobile browser users, accessibility audit, and PostgreSQL query plan (`EXPLAIN ANALYZE`) check on search indexes.
- **Dependencies:** M05.
- **Acceptance Criteria:** Complete user journeys work seamlessly in Uzbek across desktop and mobile viewports; all public & protected API contracts match `API_DESIGN.md` and OpenAPI spec.
- **Testing Requirements:** Full backend test suite (unit + Testcontainers + ArchUnit) green; frontend typecheck + production Vite build + component tests for critical forms/guards.

---

## M07 — Production Readiness & Deployment Packaging
- **Responsibilities:**
  - Multi-stage production `Dockerfile`s for Spring Boot backend and static frontend (Nginx reverse proxy routing `/api` and SPA fallback).
  - Production `docker-compose.prod.yml` with persistent volumes for PostgreSQL data and uploaded images.
  - Spring Boot Actuator health/readiness endpoints (`/actuator/health`), structured JSON logging, backup/restore script & runbook for PostgreSQL + upload volume, and security configuration checklist (secrets, CORS, TLS headers).
- **Dependencies:** M06.
- **Acceptance Criteria:** Full stack deploys cleanly via Docker Compose in production profile; healthchecks pass; backup & restore procedure verified; no MVP scope creep introduced.
- **Testing Requirements:** Smoke test against containerized production stack; verification of security headers, file volume persistence across container restarts, and full regression suite pass.
