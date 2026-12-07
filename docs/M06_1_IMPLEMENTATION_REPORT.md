# M06.1 — Admin Dashboard Statistics: Implementation Report

Date: 2026-12-07
Contract: `docs/audit/M06_1_API_CONTRACT.md` (owner-approved, Variant B — required TS fields)
Audits: `docs/audit/M06_1_BACKEND_AUDIT.md` (Agent A), `docs/audit/M06_1_FRONTEND_AUDIT.md` (Agent B)
QA: `docs/audit/M06_1_QA_REPORT.md` (Agent E, independent)
Status: implemented and verified; **not committed** (per instructions).

---

## 1. Initial Git state

- HEAD `17adaef` ("admin panel refactored"); working tree contained uncommitted work
  from previous/parallel sessions (dev-seed + photo repair, dashboard port refactor,
  vet ALL filter fix, plus a parallel session's untracked
  `AdminDashboardIntegrationTest.java`, `AdminDashboardPage.test.tsx`, `docs/audit/*`,
  `/admin/settings` link removals, and its own M06.1 docs). Nothing was reverted or
  deleted; parallel-session files were preserved (fixture field additions only, after
  owner approved Variant B).
- The backend was already ArchUnit-green after the earlier port refactor
  (`AdminDashboardService` → `api` ports with `moderationStats()`).

## 2. Audit results (Phase 1)

- **Agent A (backend):** most stats already existed via ports; missing were
  `users.active`, `livestock.approved`, `livestock.sold`; `livestock.active` is
  listing-status ACTIVE (not moderation-approved); ≈21 count queries, no N+1;
  security already two-layer ADMIN-only; recent activity already limited/metadata-free.
  Full report: `docs/audit/M06_1_BACKEND_AUDIT.md`.
- **Agent B (frontend):** dashboard already wired to the real API (React Query,
  skeleton, error+retry, empty state); same three missing stats; two `<h1>` elements
  and other minor a11y/loading-test gaps noted. Full report:
  `docs/audit/M06_1_FRONTEND_AUDIT.md`.

## 3. Architecture decisions

1. **Additive contract only.** No field renamed/removed; new fields are added to
   existing DTO records, so other consumers (incl. parallel session's tests) keep working.
2. **`users.active` = distinct ACTIVE users holding USER or PROVIDER**
   (owner rule, superseding Agent A's simpler `countByAccountStatus(ACTIVE)` suggestion).
   ADMIN-only excluded; ADMIN+USER counts via USER; blocked excluded;
   USER+PROVIDER counted once (`count(distinct u)` JPQL). Implemented inside the
   Identity module (`countActiveUsers()` on `IdentityAdminQueryPort`); Moderation
   only sees the port.
3. **`livestock.approved`** = `moderation_status = APPROVED AND deleted_at IS NULL`;
   **`livestock.sold`** = `listing_status = SOLD AND deleted_at IS NULL` — two new
   components on `LivestockModerationPort.ModerationStats`, computed by
   `LivestockListingService` from existing repository count methods. `livestock.active`
   (listing-status ACTIVE) retained for backward compatibility.
4. **No migration, no new dependency.** All needed count methods already existed
   except the distinct active-users JPQL in Identity's own SpringData repository.
5. **Frontend Variant B (owner-chosen):** new TS fields are **required** in
   `entities/dashboard/model.ts`; both typed fixtures were updated
   (`AdminUsersPage.test.tsx` tracked, `AdminDashboardPage.test.tsx` untracked
   parallel-session file, plus the JSON stub in `AdminRoutes.test.tsx`).
6. UI: users overview gains a "Faol foydalanuvchilar" card (grid 5→6);
   livestock group now shows Tasdiqlangan (`approved`) and Sotildi (`sold`)
   instead of the ambiguous "Faol" (listing-status) card. No new libraries,
   no charts/gradients/animations added; existing green/white design kept.

## 4. Changed and new files (M06.1 only)

Backend:
- `identity/api/IdentityAdminQueryPort.java` — `countActiveUsers()` + semantics javadoc
- `identity/application/IdentityAdminQueryService.java` — impl (ACTIVE + USER/PROVIDER)
- `identity/domain/UserRepository.java` — `countByAccountStatusAndRoleNames(...)`
- `identity/infrastructure/persistence/SpringDataUserRepository.java` — distinct JPQL
- `identity/infrastructure/persistence/UserRepositoryAdapter.java` — delegate
- `livestock/api/LivestockModerationPort.java` — `ModerationStats += approved, sold`
- `livestock/application/LivestockListingService.java` — fill approved/sold
- `moderation/application/dto/AdminDashboardDtos.java` — `UserStats.active`,
  `LivestockStats.approved/sold`
- `moderation/application/AdminDashboardService.java` — map new fields

Backend tests (new):
- `moderation/application/AdminDashboardServiceTest.java` — DTO mapping incl. new fields
- `integration/AdminDashboardM06StatsIntegrationTest.java` — active semantics,
  approved/sold semantics, soft-delete exclusion, PROVIDER 403, metadata absence

Frontend:
- `entities/dashboard/model.ts` — required `active`, `approved`, `sold`
- `pages/admin-dashboard/AdminDashboardPage.tsx` — active-users card; livestock
  approved/sold cards
- `pages/admin-dashboard/AdminDashboardPage.test.tsx` (parallel-session untracked) —
  fixture fields added (Variant B)
- `pages/admin-users/AdminUsersPage.test.tsx`, `app/router/AdminRoutes.test.tsx` — fixtures
- `pages/admin-dashboard/AdminDashboardM06.test.tsx` (new) — renders new stats + loading

Docs: `docs/audit/M06_1_API_CONTRACT.md` (approved contract),
this report, `docs/M06_1_FINAL_ACCEPTANCE_REPORT.md`.

Out of scope untouched: user CRUD/block endpoints, settings persistence,
activity-log page, M06.2+.

## 5. API contract and example response

`GET /api/v1/admin/dashboard` → `ApiResponse<AdminDashboardResponse>`, ADMIN only
(guest 401, USER/PROVIDER 403). Counting rules are normative in
`docs/audit/M06_1_API_CONTRACT.md` §2. Live response on the dev seed DB:

```json
{
  "users":        { "total": 27, "active": 26, "userRole": 26, "providerRole": 11, "adminRole": 2, "blocked": 0 },
  "veterinary":   { "total": 10, "pending": 3, "approved": 6, "rejected": 1 },
  "pharmacy":     { "total": 12, "pending": 2, "approved": 9, "rejected": 1 },
  "livestock":    { "total": 35, "pendingModeration": 7, "approved": 25, "sold": 4, "active": 31, "rejected": 3 },
  "providerApplications": { "total": 14, "pending": 3, "approved": 10, "rejected": 1 },
  "recentActivity": { "limit": 10, "actions": [ { "id": "…", "targetType": "LIVESTOCK_LISTING",
      "targetId": "…", "actionType": "APPROVE", "reason": null, "moderatorId": "…", "createdAt": "…Z" } ] }
}
```

## 6. Backend test results (actually executed 2026-12-07)

- `./gradlew test` → **335 tests, 0 failures, 0 errors, 0 skipped** (includes
  ArchUnit, Testcontainers PostgreSQL integration tests, the parallel session's
  `AdminDashboardIntegrationTest`, and the new M06.1 unit/integration tests).
- Targeted re-run: `AdminDashboardServiceTest`,
  `AdminDashboardM06StatsIntegrationTest`, `AdminDashboardIntegrationTest`,
  `ModularArchitectureTest` → BUILD SUCCESSFUL.
- `./gradlew bootJar` → BUILD SUCCESSFUL (`vetconnect-backend-0.1.0-SNAPSHOT.jar`).

## 7. Frontend test results (actually executed 2026-12-07)

- `npm run typecheck` → pass (exit 0)
- `npm test` → **45 files / 275 tests passed**
- `npm run build` → pass

## 8. Security verification

- Guest `GET /api/v1/admin/dashboard` → **401**; USER → **403**; PROVIDER → **403**
  (live checks + integration tests); ADMIN → 200.
- Recent-activity items contain exactly
  `{id, targetType, targetId, actionType, reason, moderatorId, createdAt}` —
  stored audit `metadata` is never serialized (integration test inserts allowed
  metadata and asserts the exact key set).

## 9. Browser QA

Headless Firefox (Playwright) against the running dev stack, UI login as ADMIN:
- `/admin` renders "Faol foydalanuvchilar" = **26** and livestock "Sotildi" = **4**
  (matching SQL, see §10); no console/page errors.
- Mobile viewport (390px): no horizontal overflow (scrollWidth == clientWidth).

## 10. Performance / DB query analysis

- One dashboard request = ≈23 single-purpose `count(...)` queries
  (Identity: total + distinct-active + 3 role counts + blocked + 4 application
  counts ≈10; Veterinary 4; Pharmacy 4; Livestock 6→ now 6 incl. approved/sold
  replacing nothing… total/pending/approved/sold/active/rejected = 6;
  recent activity = 1 limited query of 10). No entity loading, no N+1,
  no unbounded reads. Each module computes its own aggregates behind its `api` port.
- Seed-DB reconciliation (SQL definition vs API, all matched):
  users.total 27=27, **users.active 26=26**, blocked 0=0, providerRole 11=11,
  livestock.total 35=35, **approved 25=25**, **sold 4=4**, pendingModeration 7=7,
  active 31=31, rejected 3=3, vet.total 10=10, pharmacy.total 12=12, apps.pending 3=3.

## 11. Known limitations

- `livestock.active` (listing-status ACTIVE) overlaps moderation groups by design;
  kept only for backward compatibility — the UI no longer displays it.
- `users.active` differs from `total − blocked` when ADMIN-only accounts exist
  (by design, owner rule); role counts (`userRole` etc.) overlap for multi-role users.
- Approving/rejecting vet/pharmacy/livestock via API still writes no
  `moderation_actions` audit row (M06.0 gap, unchanged by M06.1; seeds write via
  `AdminAuditPort`, so recent activity is populated in dev).
- Agent B noted pre-existing a11y items (two `<h1>`s: Topbar + page; skeleton has
  no `role="status"` wrapper on DashboardSkeleton itself) — not changed in M06.1 scope.
- A parallel session concurrently authored `docs/M06_1_ADMIN_DASHBOARD.md` and an
  earlier `docs/M06_1_FINAL_ACCEPTANCE_REPORT.md` describing the pre-contract shape;
  the acceptance report was superseded by the owner-approved contract (see final report).

## 12. Recommendations for M06.2

- Add paginated admin user directory (list/search/block/unblock) reusing
  `UserModerationService` + existing `suspendByOwner/restoreByOwner` ports;
  surface `users.active` definition consistently there.
- Close audit gaps: record `AdminAuditPort` events in vet/pharmacy/livestock
  approve/reject transactions, then build the unified activity-log page (M06.3+).
- Consider replacing the ~23 count queries with per-module grouped counts
  (`GROUP BY status`) if dashboard latency matters; not needed at current scale.
- Merge/clean parallel-session M06.1 docs (`M06_1_ADMIN_DASHBOARD.md`) with this
  report to avoid duplicate sources of truth.

## 13. Independent QA (Agent E)

Independent read-only QA (`docs/audit/M06_1_QA_REPORT.md`): **PASS WITH MINOR
ISSUES — no blockers, no majors.** Contract verified field-by-field against the
implementation; security, ArchUnit, M06.0 compatibility and scope discipline PASS.
Findings F1 (weak `sold` frontend assertion), F2 (unit-test role/summary mapping)
and F3 (no-role user case) were fixed by Lead and re-verified (targeted tests +
full suites re-run green: backend 335, frontend 275); F10 (contract header) fixed.
Remaining minors are pre-existing accessibility polish (F5–F7: icon `aria-hidden`,
duplicate `<h1>` Topbar/page, `DashboardSkeleton` shape) — recorded as limitations
in the final acceptance report, not M06.1 regressions.
