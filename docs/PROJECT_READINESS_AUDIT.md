# VetConnect — Project Readiness Audit

Date: 2026-12-06
Scope: full repository (`backend/`, `frontend/`, `docs/`, `infrastructure/`), running
PostgreSQL database, live HTTP checks against the backend, and both test suites.
Audit was read-only; the only source change made while auditing was removing an
unused `navigate` declaration in `frontend/src/pages/admin-dashboard/AdminDashboardPage.tsx`
that made `tsc -b` fail.

Status vocabulary used throughout: **COMPLETE**, **PARTIALLY COMPLETE**,
**BACKEND ONLY**, **FRONTEND ONLY**, **NOT IMPLEMENTED**, **BLOCKED**,
**NEEDS VERIFICATION**.

---

## 1. Method and evidence

| Evidence | What was actually run |
|---|---|
| Source inspection | 177 backend Java files, 223 frontend TS/TSX files, 15 Liquibase changeSets |
| Database | PostgreSQL 16.15 (`vetconnect-postgres`, port 5433); all 15 changeSets EXECUTED |
| Backend tests | `./gradlew test` → **325 tests, 1 failed** |
| Frontend checks | `npm run typecheck` (pass), `npm test` → **254 tests / 40 files pass**, `npm run build` (pass) |
| Live API | Backend started on `:8080`; 25+ requests with guest, USER, PROVIDER and ADMIN tokens |
| UI rendering | **Not verified** — no browser/Chrome available in the environment |

A feature is only called COMPLETE when request → business rules → database → response
was exercised. Where only source reading was possible, the item says so.

---

## 2. Overall completion estimate

The estimate is a weighted average of independently assessed areas. Weights reflect
MVP importance, not line count; each score is backed by the evidence sections below.

| Area | Weight | Score | Basis |
|---|---:|---:|---|
| Public directories & marketplace (UI + API) | 20% | 90% | 6/9/21 public records returned with correct filtering; detail pages and photos work; no browser verification |
| Identity & authentication | 15% | 95% | register/login/refresh rotation/logout/profile/provider application; no password reset or phone verification |
| Provider self-service | 15% | 90% | vet profile + pharmacy branch CRUD, moderation states, resubmit flows exist and serve owner data |
| Moderation & admin | 20% | 55% | dashboard + 3 queues + audit table work; no user management, no unified activity log, audit gaps, broken "ALL" vet filter |
| Data model & migrations | 10% | 95% | 12 domain tables, FKs, check constraints, partial indexes, append-only trigger all applied |
| Automated tests | 10% | 75% | 325 backend tests but suite is **red** (ArchUnit); 254 frontend tests green |
| Production/ops readiness | 10% | 25% | Docker Compose + health checks + profiles; no CI, backups, observability or migration verification |

Weighted result: **≈ 76%**.

Interpretation: the MVP's user-facing product is largely built and works end to end.
What is missing clusters in **admin breadth**, **dashboard polish**, and **production
hardening** — not in the core marketplace flows.

---

## 3. Backend readiness

### 3.1 Architecture

Hexagonal modular monolith (`api` / `application` / `domain` / `infrastructure`) with
cross-module ports (`IdentityQueryPort`, `VeterinaryModerationPort`,
`PharmacyModerationPort`, `LivestockModerationPort`, `AdminAuditPort`). Ownership is
always derived from the authenticated principal; DTOs deliberately exclude owner and
moderation fields. Domain aggregates enforce transitions (PENDING → APPROVED/REJECTED,
resubmit, soft delete, owner block).

### 3.2 Endpoint inventory (all verified to exist)

| Module | Endpoints |
|---|---|
| Shared | `GET /api/v1/health`, `GET /api/v1/locations/regions`, `GET /api/v1/locations/regions/{id}/districts`, `GET /actuator/health` |
| Identity | `POST /api/v1/auth/{register,login,refresh,logout}`, `GET/PUT /api/v1/users/me`, `GET/POST /api/v1/users/me/provider-applications` |
| Veterinary | `GET /api/v1/veterinarians[/{id}]`, `POST|GET|PUT /api/v1/provider/veterinary-profile[/me]`, `POST .../me/resubmit`, `GET /api/v1/admin/veterinarians[/{id}]`, `POST .../{id}/{approve,reject}` |
| Pharmacy | `GET /api/v1/pharmacies[/{id}]`, `POST|GET /api/v1/provider/pharmacies`, `GET/PUT .../{id}`, `POST .../{id}/resubmit`, `GET /api/v1/admin/pharmacies[/{id}]`, `POST .../{id}/{approve,reject}` |
| Livestock | `GET /api/v1/livestock[/{id}]`, `GET /api/v1/livestock/{id}/photos/{photoId}`, `POST|GET /api/v1/my/livestock`, `GET .../stats`, `GET/PUT/DELETE .../{id}`, `PATCH .../{id}/status`, `POST .../{id}/resubmit`, `POST .../{id}/photos`, `PUT .../photos/reorder`, `POST .../photos/{photoId}/primary`, `DELETE .../photos/{photoId}`, `GET /api/v1/admin/livestock[/{id}]`, `POST .../{id}/{approve,reject}` |
| Moderation | `GET /api/v1/admin/dashboard` |
| Admin identity | `GET /api/v1/admin/identity/provider-applications`, `POST .../{id}/{approve,reject}` |

### 3.3 Validation and errors

Bean Validation on request DTOs, domain-level invariants (price/quantity/age/weight,
rejection reason ≥ 3 chars, reviewer ≠ owner), location consistency checks against the
geo kernel, uniform `ApiResponse` envelope, `GlobalExceptionHandler` mapping to
`ApiErrorResponse` with correlation id. Verified live: `403` for USER → admin endpoint,
`400 INVALID_PARAMETER` for `status=ALL` on the veterinary queue.

### 3.4 File storage

`LocalLivestockPhotoStorageAdapter` writes UUID-named keys under the configured root,
verifies magic bytes (`image/png|jpeg|webp`), enforces 5 MB, constrains paths to the
root, serves bytes only through `GET /livestock/{id}/photos/{photoId}` with
`nosniff` and cache headers. Verified: seeded photo returned `HTTP 200`,
`Content-Type: image/png`, 16 355 bytes, PNG signature `89504e470d0a1a0a`.

---

## 4. Frontend readiness

55 route/page components on React 18 + React Router 6 + TanStack Query. All data
access goes through typed `entities/*/api.ts` clients; no mock-data or TODO markers
were found in application code.

| Page | Data source | Status |
|---|---|---|
| Landing (`/`) | real API (featured sections with loading/error/empty states) | COMPLETE |
| Veterinarians + detail | real API | COMPLETE |
| Pharmacies + detail | real API | COMPLETE |
| Livestock + detail | real API, photos via controlled endpoint | COMPLETE |
| Login / Register | real API | COMPLETE |
| Profile / profile edit / settings | real API | COMPLETE |
| My livestock (list/create/edit/view) | real API incl. stats and photo manager | COMPLETE |
| Provider application | real API | COMPLETE |
| Provider vet profile + status | real API | COMPLETE |
| Provider pharmacies | real API | COMPLETE |
| Admin dashboard | real API (`/admin/dashboard`) | PARTIALLY COMPLETE — activity tables fine |
| Admin veterinarians / pharmacies / livestock | real API | COMPLETE except vet "Barchasi" filter (defect #2) |
| User dashboard home (`/profile`) | **placeholder widgets** | PARTIALLY COMPLETE |

`ActivityOverview` still renders `—` for every metric and `RecentListings` renders a
"no listings" empty state, although `/my/livestock/stats` and `/my/livestock` exist and
are already used by `MyLivestockPage`. Their comments ("the API does not exist yet")
are stale.

Responsive layouts, loading skeletons, error states with retry, and empty states are
present on public and admin pages. Not visually inspected in a browser.

---

## 5. Database readiness

12 domain tables + 2 Liquibase tables:

`regions`, `districts`, `roles`, `users`, `user_roles`, `refresh_tokens`,
`provider_applications`, `veterinarian_profiles`, `pharmacy_branches`,
`livestock_listings`, `livestock_listing_photos`, `moderation_actions`.

| Aspect | Finding |
|---|---|
| Reference data | 14 regions, 175 districts seeded and verified |
| Non-null/FK | All ownership and location FKs present; 0 orphans found |
| Check constraints | statuses, price ≥ 0, quantity 1–10000, age 0–600, weight ≥ 0, currency = UZS, photo size/type/order |
| Uniqueness | phone, email (case-insensitive), role name, one active vet profile per provider, one PENDING provider application per user, one primary photo per listing, photo `(listing_id, display_order)` unique |
| Partial indexes | public-visibility indexes for vet, pharmacy, livestock; moderation queue indexes |
| Soft delete | `deleted_at` on profiles/branches/listings, filtered from all owner/public/moderation queries |
| Audit | `moderation_actions` append-only trigger rejects UPDATE/DELETE; moderator FK `ON DELETE RESTRICT` |
| Migration state | All 15 changeSets EXECUTED; `ddl-auto: validate` |

No destructive behavior or DB constraint is weakened by the project.

---

## 6. Authentication and security readiness

| Control | Status |
|---|---|
| JWT access tokens (15 min), role claims | COMPLETE |
| Opaque refresh token, SHA-256 hash stored, rotation + family reuse detection | COMPLETE |
| Refresh cookie scoped to `/api/v1/auth`, `SameSite`, custom CSRF header | COMPLETE |
| BCrypt (strength 12) password hashing | COMPLETE |
| Stateless config, method security (`@PreAuthorize`), ADMIN-only URL rule | COMPLETE |
| Timing-equalized login for unknown phone numbers | COMPLETE |
| Blocked-account handling on login/refresh | COMPLETE |
| Admin provisioning only via env-configured bootstrap | COMPLETE |
| Password reset / phone verification / 2FA | NOT IMPLEMENTED |
| API rate limiting | NOT IMPLEMENTED |

Live authorization checks: USER token → `GET /admin/dashboard` = **403**; provider
token → owner endpoints OK; admin token → all queues OK.

---

## 7. Module-by-module status

| Module / feature | Status | Notes |
|---|---|---|
| Identity: register, login, logout, refresh rotation | COMPLETE | Tested, live-verified |
| Identity: profile view/update | COMPLETE | Live-verified |
| Identity: provider applications (submit/list/review) | COMPLETE | Review records audit; live-verified |
| Identity: user management for admins (list/search/block/unblock) | BACKEND ONLY | `UserModerationService` exists, no controller/endpoints/UI (M06.2) |
| Veterinary: public directory + filters + detail | COMPLETE | 6 approved returned; pending/rejected hidden (verified: name search = 0) |
| Veterinary: provider CRUD + resubmit | COMPLETE | Domain re-approval on sensitive edit |
| Veterinary: admin moderation | COMPLETE | Queue 3 pending; **no audit row written** |
| Pharmacy: public directory + detail | COMPLETE | 9 approved returned |
| Pharmacy: multi-branch provider CRUD | COMPLETE | Provider with 1 branch verified |
| Pharmacy: admin moderation | COMPLETE | Queue 2 pending; **no audit row written** |
| Livestock: public marketplace, filters, sort, pagination | COMPLETE | 21 public (25 approved − 4 sold) |
| Livestock: owner CRUD, status, soft delete, stats | COMPLETE | Owner with 5 listings verified via API |
| Livestock: photos (upload, order, primary, serve) | COMPLETE | 28 files stored and served |
| Livestock: admin moderation | COMPLETE | Queue 7 pending; **no audit row written** |
| Moderation: audit foundation (table/service/trigger) | COMPLETE | 54 rows from seed; append-only enforced |
| Moderation: admin dashboard statistics | COMPLETE | Users 27, vet 10, pharmacy 12, livestock 35, applications 14 |
| Moderation: unified activity log / filters | NOT IMPLEMENTED | Only "recent 10" embedded in dashboard |
| Moderation: user block/unblock via admin UI | NOT IMPLEMENTED | Domain support exists |
| Shared: geography kernel | COMPLETE | 14/175 records |
| Frontend: public pages | COMPLETE | API-verified, not browser-verified |
| Frontend: dashboards | PARTIALLY COMPLETE | Placeholder metrics on `/profile` |
| Ops: Compose, Dockerfiles, health checks | COMPLETE | Working, local |
| Ops: CI/CD, backups, observability | NOT IMPLEMENTED | M08 |

---

## 8. API integration status

Every frontend client path was matched against a controller mapping; no missing URL or
method mismatches were found. Live contract checks:

| Check | Result |
|---|---|
| Guest `GET /veterinarians?size=50` | 200, 6 items, names returned |
| Guest `GET /pharmacies?size=50` | 200, 9 items |
| Guest `GET /livestock?size=50` | 200, 21 items, 19 with photos, all ACTIVE |
| Guest `GET /livestock/{id}` + photo | 200, real PNG bytes |
| Pending vet excluded from public search | 0 results |
| USER login → `/my/livestock/stats` | 200, `{total:5, active:5, pending:0, sold:0, rejected:0}` |
| USER → `/admin/dashboard` | 403 |
| PROVIDER login → `/provider/veterinary-profile/me` | 200, status APPROVED |
| PROVIDER → `/provider/pharmacies` | 200, 1 branch |
| ADMIN → `/admin/dashboard` | 200 with all stat blocks + recent activity |
| ADMIN → vet/pharmacy/livestock/application queues | 200, 3/2/7/3 pending |
| ADMIN vet `status=ALL` | **400** (defect) |

---

## 9. Tests: actual results

### Backend
`./gradlew test` → **325 tests completed, 1 failed**.

Failing test: `com.vetconnect.architecture.ModularArchitectureTest`
(rule: `com.vetconnect.moderation..` must not depend on other modules'
`domain`/`application`/`infrastructure` packages), 30 violations, all in the
**uncommitted** `AdminDashboardService`. It injects
`VeterinaryProfileRepository`, `PharmacyBranchRepository`,
`LivestockListingRepository` and `ProviderApplicationStatus` directly instead of using
cross-module query ports.

### Frontend
`npm test` → **40 files / 254 tests passed**. `npm run typecheck` and `npm run build`
pass after removing the unused `navigate` declaration described above.

---

## 10. Broken or incomplete workflows

1. **Admin veterinary "Barchasi" tab** returns only PENDING. The client omits the
   `status` param for `ALL`, so the backend default `PENDING` applies; sending
   `status=ALL` is rejected with 400 because the endpoint binds the enum directly.
   *Fix:* send `status=ALL` and parse `ALL` → `null` server-side (as livestock does).
2. **User dashboard home** shows placeholder metrics and an empty "recent listings"
   card although the owner stats and listings endpoints exist.
3. **Admin moderation audit** is only recorded for provider applications. Approving or
   rejecting a veterinarian, pharmacy branch or livestock listing leaves no
   `moderation_actions` row, so the activity log does not reflect most admin work.
4. **Admin user management** has no HTTP surface: no list, search, block or unblock.
5. **Provider blocking**: `suspendByOwner`/`restoreByOwner` ports exist and are called
   by `UserModerationService`, but no admin endpoint exposes them.

## 11. Critical bugs

| Severity | Bug |
|---|---|
| High (build gate) | Backend test suite fails: ArchUnit module-boundary violation in `AdminDashboardService` (uncommitted). Prevents a green `./gradlew build`. |
| Medium | Admin veterinary status filter: "ALL" silently shows pending-only / 400 on explicit ALL. |
| Medium | Moderation audit gaps for vet/pharmacy/livestock approve/reject. |
| Low | Dashboard widgets ignore available APIs. |
| Low (fixed) | `AdminDashboardPage.tsx` unused `navigate` broke `tsc -b` / production build. |

## 12. Technical debt

- `AdminDashboardService` bypasses module ports; needs `veterinary.api` /
  `pharmacy.api` / `livestock.api` count ports or a read-model query.
- Three separate `ApprovalStatus` enums duplicate the same values.
- `docs/DEVELOPMENT_ROADMAP.md` still marks M05.1 "not implemented" and M06 "planned"
  even though both are largely built — documentation drift.
- Audit is invoked from seed/identity but not from the admin controllers of the other
  three modules; the shared `AdminAuditPort` is under-used.
- No pagination cap on the provider's own branch list (`Math.max(size,1)`), unlike
  public endpoints.
- Test suite has no seeded end-to-end HTTP tests; module boundary rules are the only
  structural guard and are currently red.

## 13. Missing features (relative to the documented M06–M08 plan)

- Admin user management (list/search/filter/block/unblock) and its UI.
- Unified moderation activity log page with filters.
- Provider application management UI is limited to the applicant's own view; review is
  API-only (no admin page in the router).
- Appointments/consultations, favorites, buyer-seller messaging, medicine inventory,
  ordering and payments — intentionally outside the current MVP.
- Phone verification, password reset, 2FA, rate limiting.
- CI pipeline, backup/restore runbook, metrics/log aggregation, production secrets
  management, staging environment.

## 14. Recommended next milestones

1. **Green the build**: replace the repository injections in `AdminDashboardService`
   with query ports; make `./gradlew test` pass.
2. **Close moderation audit gaps**: record `AdminAuditPort` events from veterinary,
   pharmacy and livestock approve/reject (same transaction), then add an activity-log
   read endpoint.
3. **Fix the admin vet filter** and finish admin user management (endpoints + UI).
4. **Wire the user dashboard** to `/my/livestock/stats` and `/my/livestock`.
5. **Add end-to-end tests** for the seeded public/owner/admin flows and a browser smoke
   test for landing, directories, login and dashboards.
6. **M08**: CI, staging compose, backup/restore, structured logging and rate limiting.
