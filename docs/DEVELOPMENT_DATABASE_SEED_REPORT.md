# VetConnect — Development Database Seed Report

Date: 2026-12-06
Database: `vetconnect` on PostgreSQL 16.15 (`vetconnect-postgres`, host port `5433`)
Seeder: `SPRING_PROFILES_ACTIVE=dev-seed` (see `backend/src/main/java/com/vetconnect/devseed/`)
Full audit: [PROJECT_READINESS_AUDIT.md](./PROJECT_READINESS_AUDIT.md)
Accounts: [DEVELOPMENT_TEST_ACCOUNTS.md](./DEVELOPMENT_TEST_ACCOUNTS.md)

---

## A. Project readiness

The application is a working MVP. Public directories, marketplace, authentication,
provider self-service and admin moderation all operate against the database; the
weighted completion estimate in the audit is **≈ 76%**, with the remaining work
concentrated in admin breadth, dashboard polish and production hardening.

| Area | Status | Notes |
|---|---|---|
| Identity & auth | COMPLETE | Login, register, refresh rotation, logout, profile, provider applications. Password reset/2FA absent. |
| Veterinary | COMPLETE | Public directory, provider profile CRUD, admin moderation. Audit row missing on approve/reject. |
| Pharmacy | COMPLETE | Public directory, multi-branch CRUD, moderation. Audit row missing. |
| Livestock | COMPLETE | Public marketplace with photos, owner CRUD/stats, moderation. Audit row missing. |
| Moderation | PARTIALLY COMPLETE | Dashboard + 3 queues + append-only audit table; no user management UI, no unified activity log. |
| Frontend public | COMPLETE (API-verified) | No browser available for visual verification. |
| Frontend dashboards | PARTIALLY COMPLETE | `/profile` home still renders placeholder metrics and an empty "recent listings" card. |
| Production readiness | EARLY | Compose + health checks only; no CI, backups or observability. |

Critical missing functionality: admin user management, moderation audit for three
modules, admin "Barchasi" veterinary filter, dashboard wiring, green backend test suite.

---

## B. Seeded data summary

Counts below are actual values read from PostgreSQL after seeding.

| Entity | Records created | Existing records reused | Notes |
|---|---:|---:|---|
| Users | 21 | 5 | 10 providers, 9 marketplace users, 2 applicant-only accounts. Reused: 5 pre-existing accounts (incl. project admin). One additional dev ADMIN (`+998901200999`) was provisioned separately via `ADMIN_BOOTSTRAP_*`, giving **27 users total**. |
| Veterinary profiles | 10 | 0 | 6 APPROVED, 3 PENDING, 1 REJECTED (publicly visible: 6) |
| Pharmacy branches | 11 | 1 | 8 APPROVED, 2 PENDING, 1 REJECTED (pre-existing `Markaziy dorixona` untouched; 9 approved total) |
| Livestock listings | 34 | 1 | 24 APPROVED, 7 PENDING, 3 REJECTED; 4 of the approved are SOLD (pre-existing `Qoramol` listing untouched) |
| Livestock photos | 28 | 0 | Real PNG files on disk; 28/28 storage keys resolve |
| Provider applications | 12 | 2 | 10 APPROVED (granted PROVIDER), 1 PENDING, 1 REJECTED; 3 pre-existing incl. 2 pending |
| Moderation actions | 54 | 0 | 10 app approvals + 1 app rejection, 6 vet approvals + 1 rejection, 8 pharmacy approvals + 1 rejection, 24 listing approvals + 3 rejections |

Distribution by region: Xorazm, Toshkent shahri, Toshkent viloyati, Samarqand, Buxoro,
Farg'ona, Andijon, Qashqadaryo — only IDs from the existing 14 regions / 175 districts.

### How the seeder was implemented

| Decision | Rationale |
|---|---|
| Spring profile `dev-seed` + `ApplicationRunner` | Explicit activation, no production startup, fits the existing Spring architecture |
| Refuses to run if `prod`/`production` profile is active | Hard stop against accidental production seeding |
| Writes through `AuthService`-equivalent domain factories + real services | Ownership, location validation, moderation transitions and reapproval rules are enforced by the domain, not bypassed |
| Passwords hashed with the application `PasswordEncoder` (BCrypt 12) | No plaintext, no token creation |
| ADMIN never created by the seeder | Requires an existing admin; dev admin provisioned via the supported `ADMIN_BOOTSTRAP_*` runner |
| Idempotency by natural keys: phone, provider id, provider + branch name, owner + title | Re-runs create zero rows and never overwrite existing data |
| Photos generated as real PNGs and uploaded through `LivestockListingService.addPhoto` | Magic-byte validation, 5 MB limit, UUID storage keys and the ≥1-primary rule all apply |
| Timestamps backdated only for rows created by the run | Realistic ordering without touching pre-existing data |

---

## C. Test accounts

See [DEVELOPMENT_TEST_ACCOUNTS.md](./DEVELOPMENT_TEST_ACCOUNTS.md).

- Shared development password: `VetDev2026!`
- Admin: `+998901200999` (Dilnoza Karimova)
- Approved provider with vet + pharmacy: `+998901200101`
- Pending provider: `+998901200104`, `+998901200108`, `+998901200110`
- Rejected provider: `+998901200105`
- Marketplace user with 5 listings: `+998901200201`
- Pending provider application: `+998901200210`
- Rejected provider application: `+998901200211`

These credentials are for the local development database only.

---

## D. Functional verification

### Database integrity

| Check | Result |
|---|---|
| Orphan FK rows (owner, provider, region, district, photo→listing, audit moderator) | **0** |
| District belongs to selected region (vet / branch / listing) | **0 mismatches** |
| Publicly visible counts | 6 vets, 9 pharmacies, 21 listings (25 approved − 4 sold) |
| Photo files present for every DB row | **28/28** |
| Append-only audit trigger | `UPDATE` rejected with `moderation_actions is append-only` |
| Second and third seed runs | Created **0** users/profiles/branches/listings/photos; totals unchanged |

### API verification (live HTTP, backend on `:8080`)

| Workflow | Result |
|---|---|
| Guest veterinary directory | 200, 6 items, only approved |
| Guest pharmacy directory | 200, 9 items |
| Guest livestock marketplace | 200, 21 items, 19 with photos |
| Listing detail + photo | 200, real PNG (`89504e470d0a1a0a`), `image/png`, 16 KB |
| Pending profile hidden from public search | 0 results |
| USER login → owner stats / listings | roles `[USER]`; 5 listings, stats correct |
| USER → admin dashboard | 403 |
| PROVIDER login → vet profile / branches | roles `[USER, PROVIDER]`; APPROVED profile, 1 branch |
| ADMIN login → dashboard | 200; users 27, vets 10, pharmacies 12, listings 35, applications 14, 10 recent actions |
| ADMIN queues | vet pending 3, pharmacy pending 2, livestock pending 7, applications pending 3 |
| Refresh flow | 200 with valid Origin + CSRF header; 403 on wrong origin; 403 without CSRF header |

### Automated checks

| Check | Result |
|---|---|
| `cd backend && ./gradlew test` | **325 tests, 1 failed** — `ModularArchitectureTest`, pre-existing violation in uncommitted `AdminDashboardService` |
| `cd frontend && npm run typecheck` | pass (after removing an unused `navigate` that broke `tsc -b`) |
| `cd frontend && npm test` | **254 tests / 40 files pass** |
| `cd frontend && npm run build` | pass |

### Pages that could NOT be verified

No browser/Chrome is available in this environment, so **no page was visually
verified**. API data behind landing, directories, details, login, owner pages, provider
pages and admin pages was verified; rendering, responsiveness and clicks were not.
Admin provider-application review also has no dedicated UI route, so it was verified
only through the API.

---

## E. Remaining problems (found during this work)

1. **Backend test suite is red.** ArchUnit reports 30 module-boundary violations in
   `AdminDashboardService` (direct domain-repository injection). Pre-existing and
   unfixed here because it requires an API/port refactor.
2. **Admin veterinary "Barchasi" filter is broken.** Frontend omits `status` for `ALL`
   → backend defaults to PENDING; `status=ALL` returns 400.
3. **Moderation audit gaps.** Vet/pharmacy/livestock approve/reject do not write
   `moderation_actions`; only provider applications do. The seeded audit rows were
   written through `AdminAuditPort` so the dashboard activity list is populated — in
   production those actions would currently be missing.
4. **Dashboard home placeholders.** `ActivityOverview` shows `—` and `RecentListings`
   shows an empty state despite working owner endpoints.
5. **No admin user management** endpoints or UI; provider blocking has no HTTP surface.
6. **Docs drift.** `DEVELOPMENT_ROADMAP.md` still labels M05.1 unimplemented and M06
   planned.
7. **Seeded timestamps are backdated in SQL** (post-insert) to make ordering realistic;
   this is intentional and limited to rows the seeder created.

---

## F. Commands

```bash
# 1. Start PostgreSQL (data is preserved in the container/volume)
cd /home/izzatbek/Desktop/vetconnect
docker start vetconnect-postgres          # or: docker compose up -d postgres

# 2. Seed the development database (idempotent; explicit profile; exits when done)
cd backend
./gradlew bootRun --args='--spring.profiles.active=dev-seed,local --spring.main.web-application-type=none'

# 3. Start the backend (local profile imports ../.env)
cd backend
./gradlew bootRun                          # http://localhost:8080

# 4. Start the frontend
cd frontend
npm install                                # first run only
npm run dev                                # http://localhost:5173

# 5. Checks
cd backend && ./gradlew test
cd frontend && npm run typecheck && npm test && npm run build
```

Notes:

- The seeder requires an existing ACTIVE ADMIN. Provision one with
  `ADMIN_BOOTSTRAP_ENABLED=true` plus `ADMIN_BOOTSTRAP_PHONE_NUMBER`,
  `ADMIN_BOOTSTRAP_PASSWORD`, `ADMIN_BOOTSTRAP_FIRST_NAME`, `ADMIN_BOOTSTRAP_LAST_NAME`
  (see `AdminBootstrapRunner`). The seeder never creates admins itself.
- `dev-seed,local` is required so `application-local.yml` imports `../.env`; activating
  only `dev-seed` needs the DB/JWT variables exported manually.
- Photo files live under `${LIVESTOCK_STORAGE_ROOT:-$TMPDIR/vetconnect-livestock-photos}`
  (`/tmp/vetconnect-livestock-photos` locally). They are not committed to git.

---

## G. Final verdict

| Statement | Truth |
|---|---|
| Implemented | Public veterinary/pharmacy/livestock directories and detail pages, auth with refresh rotation, profile management, provider veterinary profile and pharmacy branches, livestock CRUD with photo pipeline, admin dashboard, moderation queues for all three content types, provider application workflow, append-only audit storage |
| Seeded with sample data | 21 users + 1 dev admin, 10 vet profiles, 11 pharmacy branches, 34 listings, 28 photos, 12 provider applications, 54 audit actions, using only existing regions/districts |
| Verified working | Every public read endpoint; owner listings and stats; provider profile and branches; admin dashboard and four moderation queues; photo serving; CSRF/refresh controls; database integrity; idempotent re-seeding |
| Not implemented | Admin user management (block/unblock), unified activity log page, provider-application review UI, password reset, phone verification, 2FA, rate limiting, CI/CD, backups/observability |
| Not verified | All visual/UI behaviour (no browser): rendering, responsiveness, click-throughs, forms in the browser; moderation approve/reject via HTTP UI (services exercised by the seeder and API role checks only) |
| Known broken | Backend test suite (ArchUnit), admin vet "ALL" filter, dashboard placeholders, missing audit rows for vet/pharmacy/livestock moderation |

Seeded data existing does **not** imply a feature is complete: the table above separates
"has data" from "verified working" and from "not implemented".
