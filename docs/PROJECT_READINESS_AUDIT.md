# VetConnect — Project Readiness Audit

Date: 2026-12-07 (re-audit; first pass 2026-12-06, before commit `17adaef`
"admin panel refactored")
Scope: full repository (`backend/`, `frontend/`, `docs/`, `infrastructure/`), running
PostgreSQL database, live HTTP checks against the backend, both test suites, and
headless-browser checks of the main pages.
Changes made during this re-audit (working tree, not yet committed):
`AdminDashboardService` now aggregates through cross-module `api` ports
(`moderationStats()`), the admin-veterinarian `ALL` filter is fixed on both
backend and frontend, and the seed runner can restore cleared photo binaries
(`DevSeedPhotoRepair`).

Status vocabulary used throughout: **COMPLETE**, **PARTIALLY COMPLETE**,
**BACKEND ONLY**, **FRONTEND ONLY**, **NOT IMPLEMENTED**, **BLOCKED**,
**NEEDS VERIFICATION**.

---

## 1. Method and evidence

| Evidence | What was actually run |
|---|---|
| Source inspection | 177 backend Java files, 223 frontend TS/TSX files, 15 Liquibase changeSets |
| Database | PostgreSQL 16.15 (`vetconnect-postgres`, port 5433); all 15 changeSets EXECUTED |
| Backend tests | `./gradlew test` → **325 tests, 0 failed** (ArchUnit green after the port refactor) |
| Frontend checks | `npm run typecheck` (pass), `npm test` → **268 tests / 43 files pass**, `npm run build` (pass) |
| Live API | Backend started on `:8080`; guest/USER/PROVIDER/ADMIN requests incl. admin queues, `status=ALL`, owner stats and photo serving |
| UI rendering | **Verified** with headless Firefox (Playwright): `/`, `/veterinarians` (6), `/pharmacies` (9), `/livestock` (21), `/login`, `/profile`, `/provider/pharmacies`, `/admin`, `/admin/users`, `/admin/settings`, `/admin/veterinarians` incl. the "Barchasi" (ALL) filter |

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
| Moderation & admin | 20% | 60% | dashboard + 3 queues + audit table work, vet "ALL" filter fixed; still no user management directory, no unified activity log, and approve/reject audit gaps in 3 modules |
| Data model & migrations | 10% | 95% | 12 domain tables, FKs, check constraints, partial indexes, append-only trigger all applied |
| Automated tests | 10% | 100% | 325 backend tests green incl. ArchUnit and Testcontainers integration; 268 frontend tests green |
| Production/ops readiness | 10% | 25% | Docker Compose + health checks + profiles; no CI, backups, observability or migration verification |

Weighted result: **≈ 80%** (revised from ≈76% on 2026-12-06: backend suite now fully
green, the admin vet "ALL" filter works end to end, and the main pages were verified
in a real browser).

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
| Admin dashboard | real API (`/admin/dashboard`) | COMPLETE (browser-verified 2026-12-07) |
| Admin veterinarians / pharmacies / livestock | real API | COMPLETE — vet "Barchasi" filter fixed on both sides and browser-verified |
| Admin users (`/admin/users`) | real aggregate stats; table area shows explicit "endpoint missing" state | FRONTEND ONLY (partial) |
| Admin settings (`/admin/settings`) | session profile + i18n; platform section read-only, no save API | FRONTEND ONLY (read-only) |
| User dashboard home (`/profile`) | **placeholder widgets** (`—` metrics) | PARTIALLY COMPLETE |

`ActivityOverview` still renders `—` for every metric and `RecentListings` renders a
"no listings" empty state, although `/my/livestock/stats` and `/my/livestock` exist and
are already used by `MyLivestockPage`. Their comments ("the API does not exist yet")
are stale.

Responsive layouts, loading skeletons, error states with retry, and empty states are
present on public and admin pages. Main pages were visually inspected in headless
Firefox on 2026-12-07 (screenshots taken); detail-page click-throughs and
approve/reject button clicks were **not** exercised in the browser (they would mutate
seeded pending rows).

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
| Veterinary: admin moderation | COMPLETE | Queue 3 pending; "ALL" filter fixed; **no audit row written** on approve/reject |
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
| ADMIN vet `status=ALL` / `status=FOO` | 200 (10 items) / 400 `INVALID_PARAMETER` (fixed; frontend now always sends `status`) |

---

## 9. Tests: actual results

### Backend
`./gradlew test` → **325 tests completed, 0 failed** (2026-12-07 re-run).

The previously failing `ModularArchitectureTest` is now green: `AdminDashboardService`
was refactored to use only cross-module `api` ports. Each module port gained a
`moderationStats()` aggregate (identity: `providerApplicationStats()`), so Moderation
no longer imports other modules' domain repositories or enums.

### Frontend
`npm test` → **43 files / 268 tests passed**; `npm run typecheck` and `npm run build`
pass.

---

## 10. Broken or incomplete workflows

1. **User dashboard home** shows placeholder metrics (`—`) and an empty "recent listings"
   card although the owner stats and listings endpoints exist (confirmed in browser
   screenshot 2026-12-07).
2. **Admin moderation audit** is only recorded for provider applications. Approving or
   rejecting a veterinarian, pharmacy branch or livestock listing leaves no
   `moderation_actions` row, so the activity log does not reflect most admin work.
3. **Admin user management** has no HTTP surface: no list, search, block or unblock
   (the `/admin/users` page shows real aggregate stats plus an explicit
   "endpoint missing" state).
4. **Provider blocking**: `suspendByOwner`/`restoreByOwner` ports exist and are called
   by `UserModerationService`, but no admin endpoint exposes them.
5. **Seed photo storage is fragile**: photo binaries live in a temp storage root;
   when it is cleared, DB rows remain and URLs 404. The dev seeder now repairs
   missing seeded PNGs (`DevSeedPhotoRepair`, verified) but production must use a
   persistent volume/backup for the storage root.

## 11. Critical bugs

| Severity | Bug |
|---|---|
| Medium | Moderation audit gaps for vet/pharmacy/livestock approve/reject. |
| Low | Dashboard widgets ignore available APIs. |
| Fixed (2026-12-07) | Backend ArchUnit suite was red (`AdminDashboardService` direct repository injection) — refactored to `api` ports, suite green. |
| Fixed (2026-12-07) | Admin veterinary status filter: "ALL" showed pending-only / 400 on explicit ALL — backend parses `ALL`, frontend always sends `status`. |
| Fixed (2026-12-06) | `AdminDashboardPage.tsx` unused `navigate` broke `tsc -b` / production build. |

## 12. Technical debt

- (Resolved 2026-12-07) `AdminDashboardService` no longer bypasses module ports;
  each port exposes a `moderationStats()` aggregate.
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

- Admin user management backend (list/search/filter/block/unblock); the
  `/admin/users` page shell exists and shows real aggregate stats only.
- Admin platform settings persistence (`/admin/settings` is read-only by design).
- Unified moderation activity log page with filters.
- Provider application management UI is limited to the applicant's own view; review is
  API-only (no admin page in the router).
- Appointments/consultations, favorites, buyer-seller messaging, medicine inventory,
  ordering and payments — intentionally outside the current MVP.
- Phone verification, password reset, 2FA, rate limiting.
- CI pipeline, backup/restore runbook, metrics/log aggregation, production secrets
  management, staging environment.

## 14. Recommended next milestones

1. ~~**Green the build**~~ — done 2026-12-07 (ports refactor; `./gradlew test` passes).
2. **Close moderation audit gaps**: record `AdminAuditPort` events from veterinary,
   pharmacy and livestock approve/reject (same transaction), then add an activity-log
   read endpoint.
3. ~~**Fix the admin vet filter**~~ — done 2026-12-07. Next: finish admin user
   management (paginated endpoint + block/unblock) behind the existing page shell.
4. **Wire the user dashboard** to `/my/livestock/stats` and `/my/livestock`.
5. **Keep the browser smoke checks** (landing, directories, login, dashboards, admin
   queues) in CI once a CI pipeline exists; approve/reject click-throughs are still
   not covered (would mutate seeded pending rows).
6. **M08**: CI, staging compose, backup/restore (incl. photo storage volume),
   structured logging and rate limiting.
