# M06.1 — Admin Dashboard Statistics: Completion Report

> **Status: COMPLETE — all acceptance criteria pass.**
> Dependencies: M06.0 (moderation foundation & audit), M01–M05.
> Related: `docs/M06_ADMIN_MANAGEMENT_PLAN.md` §15.2, `docs/API_DESIGN.md`
> §4.6.1, `docs/DEVELOPMENT_ROADMAP.md`.

---

## 1. Implemented functionality

- `GET /api/v1/admin/dashboard` returns every dashboard statistic in one
  read-only request, aggregated from module-owned ports:
  - **Identity:** total users, active platform users (distinct `ACTIVE`
    `USER`/`PROVIDER` holders; admin-only and blocked excluded), users per role
    (`USER`, `PROVIDER`, `ADMIN`), blocked users, provider applications per
    status.
  - **Veterinary:** profile counts by moderation status (total/pending/approved/rejected).
  - **Pharmacy:** branch counts by moderation status (total/pending/approved/rejected).
  - **Livestock:** listing counts (total, pending moderation, moderation
    approved, sold, active listing status, rejected).
  - **Moderation:** the 10 most recent audit actions, newest first.
- No cross-module repository or JPA entity access: `AdminDashboardService`
  depends only on `IdentityAdminQueryPort`, `VeterinaryModerationPort`,
  `PharmacyModerationPort`, `LivestockModerationPort`, and its own
  `ModerationActionRepository`.
- Count queries are framework-level `count(...)` projections (no entity
  loading).
- Frontend dashboard connected to the real API: user stat cards, per-module
  moderation cards, recent-activity table, loading skeleton, error state with
  retry, empty state, responsive 1/2/4-column grids.
- Removed `/admin/settings` from the sidebar and dashboard module cards (D4/D9)
  because the page is not a working feature for the MVP.

## 2. API endpoints

| Method | Path | Auth | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/dashboard` | `ADMIN` only | `AdminDashboardResponse` |

Response sections: `users` (`total`, `active`, `userRole`, `providerRole`,
`adminRole`, `blocked`), `veterinary`, `pharmacy`, `livestock` (`total`,
`pendingModeration`, `approved`, `sold`, `active`, `rejected`),
`providerApplications`, `recentActivity` (`limit` + `actions[]` with `id`,
`targetType`, `targetId`, `actionType`, `reason`, `moderatorId`, `createdAt`).

Authorization is enforced twice: `SecurityConfig` maps `/api/v1/admin/**` to
`hasRole('ADMIN')`, and `AdminDashboardController` carries class-level
`@PreAuthorize("hasRole('ADMIN')")`. The endpoint is read-only; no mutation
route is exposed.

## 3. Frontend pages

- `/admin` — `AdminDashboardPage` (`frontend/src/pages/admin-dashboard/`):
  - `entities/dashboard/api.ts` → `dashboardApi.getDashboard()` calls
    `/admin/dashboard` through the shared `apiClient`.
  - Stat cards including active users and livestock approved/sold, module
    shortcuts (Settings removed), recent activity table.
  - Loading (`DashboardSkeleton`), error + retry, and empty activity states.
- `widgets/admin-layout` sidebar no longer links to `/admin/settings`.

## 4. Database changes

None. M06.1 is a read-only aggregation over existing tables
(`users`, `user_roles`, `provider_applications`, `veterinarian_profiles`,
`pharmacy_branches`, `livestock_listings`, `moderation_actions`).

## 5. Security measures

- **S1 — Admin-only access:** guest → `401 UNAUTHORIZED`; `USER`/`PROVIDER` →
  `403 FORBIDDEN`; `ADMIN` → `200`, asserted by integration tests.
- **S9 — No entity/sensitive exposure:** explicit DTO mapping; responses carry
  only aggregate counts and safe activity summaries (no passwords, tokens,
  emails, phones, storage keys or metadata blobs).
- **S10 — No pagination surface:** one bounded request; recent activity is
  hard-capped at 10 rows with `created_at DESC, id DESC` ordering.
- Read-only service (`@Transactional(readOnly = true)`); no client-supplied
  actor or filters.

## 6. Tests and results

Backend (`backend/src/test/java/com/vetconnect/**/AdminDashboard*Test*.java`,
PostgreSQL 16 Testcontainers):

- `rejectsGuest` — `401`.
- `rejectsNonAdmin` — `403`.
- `returnsRealCountsGroupedByModuleAndStatus` — inserts real rows through
  PostgreSQL and asserts per-module/per-status deltas against a baseline
  (identity totals and role counts, veterinary 2/1/1, pharmacy 1/1/1,
  livestock pending/active/rejected, provider applications 1/2/1).
- `recentActivityIsNewestFirstAndLimitedToTen` — 11 inserted audit rows;
  asserts exactly 10 returned, newest first, oldest dropped, and safe summary
  fields.
- `AdminDashboardM06StatsIntegrationTest` — active-user semantics (distinct
  `USER`/`PROVIDER`, admin-only and blocked excluded), moderation-approved and
  sold livestock counts with soft-delete exclusion, `PROVIDER` → `403`, and no
  audit metadata keys in recent activity.
- `AdminDashboardServiceTest` — unit mapping of every port aggregate into the
  response DTO, including `users.active`, `livestock.approved`, `livestock.sold`.

Frontend (`frontend/src/pages/admin-dashboard/AdminDashboardPage.test.tsx`):

- renders real API statistics and calls `/admin/dashboard`;
- renders recent activity;
- empty activity state;
- error state + retry recovery;
- no `/admin/settings` link.

Results:

- `./backend/gradlew -p backend clean test` — **BUILD SUCCESSFUL** (full suite,
  including architecture tests).
- `./backend/gradlew -p backend test --rerun-tasks` — **BUILD SUCCESSFUL** (all
  tasks executed; the earlier `clean test` was green but later runs hit
  transient XML-write errors while a concurrent session ran `clean` on the same
  build directory — no test assertion ever failed).
- `npm run test` — **45 files, 275 tests passed**.
- `npm run typecheck` — pass.
- `npm run build` — pass (Vite production build).
- `git diff --check` — clean.

## 7. Known limitations

- Dashboard counts are platform-wide totals; no time-window or trend metrics
  were requested.
- Recent activity shows only actions recorded from M06.0 onward; historical
  reviews cannot be reconstructed (D7) and are intentionally not fabricated.
- `/admin/users` still shows an "endpoint not available" state; user management
  is M06.2 scope.
- The `/admin/settings` route still exists but is no longer linked; removing the
  route/page itself is deferred until a settings feature is scoped.

## 8. Git changes

- Backend: `IdentityAdminQueryPort`/`IdentityAdminQueryService`,
  `VeterinaryModerationPort`/`VeterinaryProfileService`,
  `PharmacyModerationPort`/`PharmacyBranchService`,
  `LivestockModerationPort`/`LivestockListingService`,
  `AdminDashboardService`; new `AdminDashboardIntegrationTest`.
- Frontend: `pages/admin-dashboard/AdminDashboardPage.tsx`,
  `widgets/admin-layout/ui/AdminSidebar.tsx`,
  `app/router/AdminRoutes.test.tsx`; new `AdminDashboardPage.test.tsx`.
- Docs: `M06_ADMIN_MANAGEMENT_PLAN.md`, `API_DESIGN.md`,
  `DEVELOPMENT_ROADMAP.md`, this report.

No commit was created (per instructions).

## 9. Completion verdict

**M06.1 COMPLETE.** The endpoint returns real PostgreSQL counts, is
ADMIN-only, is covered by backend integration/unit and frontend tests, and the
frontend typecheck and production build pass. Ready to proceed to M06.2.

> Note: a concurrent session contributed the `users.active`,
> `livestock.approved` and `livestock.sold` extensions and their tests while
> this milestone was being finished. The combined tree was reconciled and the
> full backend and frontend suites were re-run against it.
