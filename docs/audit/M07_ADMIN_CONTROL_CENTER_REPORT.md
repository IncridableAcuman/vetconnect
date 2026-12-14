# M07 — Admin Control Center & Advanced Analytics Dashboard

**Date:** 2026-12-14
**Scope:** Enhancement of the existing admin panel (no rewrite), preserving authentication, RBAC, APIs, and all existing management flows.

---

## 1. Initial repository state

- Branch: `main`, working tree clean before the task.
- Existing admin shell: `frontend/src/widgets/admin-layout` (sidebar/topbar/layout) with a single flat navigation list.
- Existing dashboard: `frontend/src/pages/admin-dashboard/AdminDashboardPage.tsx` consuming `GET /api/v1/admin/dashboard`.
- Existing admin API: current-state aggregates for users, veterinary, pharmacy, livestock, provider applications, and the 10 most recent audit actions.
- Existing activity trail: append-only `moderation_actions`, queryable through `GET /api/v1/admin/activity-log` with date filters and pagination.
- Existing UI system: Tailwind + `shared/ui` primitives, `lucide-react` icons, Manrope typography.
- No chart library was installed (`node_modules` had no recharts/d3/victory/nivo).
- Existing tests: 52 Vitest files, Playwright `admin.spec.ts`, and a responsive smoke suite.

No `.env` file was read or modified. No reset/checkout/stash/clean/stage/commit was performed.

---

## 2. Design and architecture decisions

### 2.1 Charts without a new dependency

No chart library was available. Rather than adding a large dependency, three accessible SVG primitives were implemented in `frontend/src/shared/ui/charts.tsx`:

- `LineChart` — responsive `viewBox`, grid, hover/focus tooltip, screen-reader data list.
- `DonutChart` — role/status distribution with legend, totals and percentages.
- `StackedBarChart` — per-module moderation segments with legend and screen-reader table.
- `ChartCard` — shared card with loading, empty, error and retry states.

This keeps one consistent visual language, avoids duplicated chart implementations, and adds no bundle dependency.

### 2.2 Bounded backend aggregation

The existing dashboard endpoint only returns current-state totals. To provide real time-series data without shipping rows to the browser, a new read-only endpoint was added:

```
GET /api/v1/admin/dashboard/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD
```

- `from`/`to` are optional and inclusive UTC dates (full ISO instants are also accepted).
- Default range: last 30 UTC days. Maximum range: 366 days.
- Invalid/reversed/oversized ranges return `400 VALIDATION_ERROR`.
- Aggregation happens in PostgreSQL with `GROUP BY` on UTC day, not in the frontend.
- Sparse result sets are expanded into dense zero-filled day series by the service.
- Existing `/admin/dashboard` response is unchanged (backward compatible).

Response contract (`AdminDashboardDtos.AnalyticsResponse`):

```json
{
  "range": { "from": "2026-11-15", "to": "2026-12-14", "days": 30 },
  "userRegistrations": [{ "date": "2026-12-01", "count": 3 }],
  "providerApplications": [{ "date": "2026-12-01", "count": 2 }],
  "livestockListings": [{ "date": "2026-12-01", "count": 4 }],
  "activity": {
    "total": 6,
    "byAction": [{ "action": "APPROVE", "count": 4 }],
    "series": [{ "date": "2026-12-01", "count": 6 }]
  }
}
```

Cross-module isolation is preserved: Moderation reaches Identity and Livestock only through `api` ports (`IdentityAdminQueryPort`, `LivestockModerationPort`); no foreign domain/repository types were imported.

### 2.3 Explicit separation of current vs historical data

The dashboard labels every block:

- **Joriy holat** KPI cards and distribution charts do not react to the date filter.
- **Tarixiy ma’lumotlar** line charts (registrations, listings, provider applications, audit activity) use the selected range.
- The filter bar states this explicitly; no growth percentages or trends are invented.

---

## 3. New routes and components

### Routes

| Route | Status |
| --- | --- |
| `/admin` | Enhanced analytics dashboard |
| `/admin/profile` | **New** read-only admin identity page |
| `/admin/settings` | Enhanced settings (profile, security, appearance, application) |
| Existing admin routes | Preserved unchanged |

### Frontend

- `frontend/src/shared/ui/charts.tsx` — reusable chart primitives and `ChartCard`.
- `frontend/src/widgets/admin-layout/model/sidebarPreference.ts` — persisted collapse preference.
- `frontend/src/pages/admin-profile/AdminProfilePage.tsx` (+ index).
- `frontend/src/widgets/admin-layout/ui/AdminSidebar.tsx` — grouped premium sidebar.
- `frontend/src/widgets/admin-layout/ui/AdminTopbar.tsx` — breadcrumbs, home link, account menu.
- `frontend/src/widgets/admin-layout/ui/AdminLayout.tsx` — collapse persistence + existing drawer.
- `frontend/src/pages/admin-dashboard/AdminDashboardPage.tsx` — KPI grid, filters, six chart sections, recent activity.
- `frontend/src/entities/dashboard/model.ts` / `api.ts` — analytics types and client.
- `frontend/src/pages/admin-settings/AdminSettingsPage.tsx` — security and appearance sections.
- `frontend/src/app/providers/AuthProvider.tsx` — added `useOptionalAuth` for presentational widgets (existing `useAuth` unchanged).
- `frontend/src/app/router/AppRouter.tsx` — lazy `/admin/profile` route.

### Sidebar structure

- Brand: VetConnect mark + “Admin workspace”.
- **Asosiy:** Overview, Users, Provider Applications, Moderation, Activity Log.
- **Boshqaruv:** Veterinarians, Pharmacies, Livestock.
- **Tizim:** Settings.
- Collapsible desktop mode with tooltips, active indicator, localStorage persistence, mobile drawer, Escape handling and keyboard focus rings.

### Account menu

My Profile · Settings · Return to Website · Logout. Logout calls the existing `AuthProvider.logout()` → `POST /auth/logout`, clears the local session, and redirects to `/login` (existing auth behavior). Refresh tokens remain HttpOnly-cookie-only and are never displayed.

### Settings honesty

- Profile data comes from the real session; editing links to the existing profile editor.
- Security shows real role/status/session facts and a real logout control; password change is explicitly marked unavailable because no backend API exists.
- Appearance has a real, persisted sidebar preference and the real language selector.
- Theme is explicitly not offered because the application has no theme provider.
- No save button exists for anything that does not persist.

---

## 4. Chart data sources

| Chart | Data source | Type |
| --- | --- | --- |
| User growth | `analytics.userRegistrations` (`users.created_at`) | Historical, filtered |
| Platform distribution | `dashboard.users.userRole/providerRole/adminRole` | Current state |
| Moderation overview | `dashboard.veterinary/pharmacy/livestock/providerApplications` | Current state |
| Livestock statistics | `dashboard.livestock` + `analytics.livestockListings` | Current + historical |
| Administrative activity | `analytics.activity.series/byAction` (`moderation_actions`) | Historical, filtered |
| Provider statistics | `dashboard.providerApplications` + `analytics.providerApplications` | Current + historical |

KPI cards use only fields returned by the existing backend: total/active/blocked users, role counts, veterinary/pharmacy/livestock totals, pending/approved/rejected sums.

---

## 5. Backend API changes

- Added `GET /api/v1/admin/dashboard/analytics` under the existing `@PreAuthorize("hasRole('ADMIN')")` controller.
- Added `IdentityAdminQueryPort.countUserRegistrations` / `countProviderApplicationCreations`.
- Added `LivestockModerationPort.listingCreations`.
- Added `ModerationActionRepository.countByDayAndAction`.
- Native aggregate queries added to the corresponding Spring Data repositories; adapters map `[day, count]` tuples.
- No existing endpoint, DTO field or behavior was removed or renamed.

Performance: one bounded aggregate query per series; no N+1; no raw row streaming; maximum 366 points per series.

---

## 6. Security considerations

- The analytics endpoint inherits ADMIN-only authorization from the controller.
- Responses contain aggregate counts only; no user identities, contact details, tokens or metadata.
- Date input is strictly parsed and bounded; no SQL string interpolation (bound parameters only).
- Logout reuses the existing refresh-token revocation flow; no separate mechanism was introduced.
- Roles and privileges cannot be modified from the profile/settings pages.
- Admin routes remain guarded by `RequireAuth roles={['ADMIN']}`.

---

## 7. Tests and exact results

### Frontend Vitest

```
Test Files  53 passed (53)
Tests       364 passed (364)
```

Includes updated dashboard rendering, KPI mapping, chart mapping, empty/loading/error states, date-filter re-query, sidebar preference persistence, homepage links, account menu, settings route and logout integration tests.

### TypeScript

```
npm run typecheck  → passed (tsc -b --noEmit)
```

### Production build

```
npm run build → passed (vite build, admin dashboard chunk ~29.7 kB gzip 8.0 kB)
```

### Backend

```
./gradlew test → BUILD SUCCESSFUL (4m 7s)
```

New integration coverage in `AdminDashboardIntegrationTest`:
- analytics requires authentication;
- aggregates real rows for users, provider applications, livestock and audit actions;
- default 30-day range;
- reversed and >366-day ranges rejected with 400.

### Playwright admin workflows (desktop 1440×900)

```
3 passed (23.8s)
- dashboard, users block/unblock, livestock approval and activity log
- non-admin kept out of admin shell
- anonymous redirected to login
```

### Responsive admin verification

The admin dashboard smoke test (layout, KPI region, chart regions, sidebar toggle/drawer, no horizontal overflow) passed independently at:

| Viewport | Result |
| --- | --- |
| 1440×900 | passed |
| 1280×800 | passed (new `laptop-1280` project) |
| 1024×768 | passed |
| 768×1024 | passed |
| 390×844 | passed |

### `git diff --check`

```
clean (exit 0)
```

---

## 8. Remaining limitations

1. **No historical moderation outcome series for veterinary/pharmacy/application approvals.** These tables store current status and `reviewed_at`, but no per-day status history. The dashboard therefore shows current distributions for them and uses the audit trail for historical activity. No data was fabricated.
2. **Provider application trend is creation-only.** The analytics endpoint counts applications created per day; it does not claim approval timing.
3. **Livestock INACTIVE count is not exposed.** Existing stats expose ACTIVE and SOLD only; the UI shows those plus moderation status rather than inventing an INACTIVE figure.
4. **No trend/growth percentages on KPI cards.** The API has no comparison data, so no deltas are shown.
5. **Full responsive suite rate limiting.** Running every project back-to-back against the shared E2E backend hit the backend rate limiter (429) in the shared `beforeAll` fixture. The admin-scoped responsive test was rerun and passed at every viewport; the unrelated public-page tests were not used to claim admin readiness.
6. **Theme preference** is not implemented because the existing architecture has no theme provider; the settings page says so instead of shipping a fake toggle.

---

## 9. Final verdict

**COMPLETE WITH LIMITATIONS**

The admin control center is a premium, responsive, data-driven workspace built on the existing architecture. All existing admin capabilities and authorization remain intact. The analytics are real and database-aggregated; the limitations above are honest boundaries of the existing backend data model, not missing UI work.

---

## 10. Final repository checks

`git status --short` (at report time):

```
 M backend/src/main/java/com/vetconnect/identity/api/IdentityAdminQueryPort.java
 M backend/src/main/java/com/vetconnect/identity/application/IdentityAdminQueryService.java
 M backend/src/main/java/com/vetconnect/identity/domain/ProviderApplicationRepository.java
 M backend/src/main/java/com/vetconnect/identity/domain/UserRepository.java
 M backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/ProviderApplicationRepositoryAdapter.java
 M backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/SpringDataProviderApplicationRepository.java
 M backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/SpringDataUserRepository.java
 M backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/UserRepositoryAdapter.java
 M backend/src/main/java/com/vetconnect/livestock/api/LivestockModerationPort.java
 M backend/src/main/java/com/vetconnect/livestock/application/LivestockListingService.java
 M backend/src/main/java/com/vetconnect/livestock/domain/LivestockListingRepository.java
 M backend/src/main/java/com/vetconnect/livestock/infrastructure/persistence/LivestockListingRepositoryAdapter.java
 M backend/src/main/java/com/vetconnect/livestock/infrastructure/persistence/SpringDataLivestockListingRepository.java
 M backend/src/main/java/com/vetconnect/moderation/application/AdminDashboardService.java
 M backend/src/main/java/com/vetconnect/moderation/application/dto/AdminDashboardDtos.java
 M backend/src/main/java/com/vetconnect/moderation/domain/ModerationActionRepository.java
 M backend/src/main/java/com/vetconnect/moderation/infrastructure/persistence/ModerationActionRepositoryAdapter.java
 M backend/src/main/java/com/vetconnect/moderation/infrastructure/persistence/SpringDataModerationActionRepository.java
 M backend/src/main/java/com/vetconnect/moderation/infrastructure/web/AdminDashboardController.java
 M backend/src/test/java/com/vetconnect/integration/AdminDashboardIntegrationTest.java
 M backend/src/test/java/com/vetconnect/livestock/application/LivestockListingServiceTest.java
 M frontend/e2e/responsive/smoke.spec.ts
 M frontend/playwright.config.ts
 M frontend/src/app/providers/AuthProvider.tsx
 M frontend/src/app/router/AdminRoutes.test.tsx
 M frontend/src/app/router/AppRouter.tsx
 M frontend/src/entities/dashboard/api.ts
 M frontend/src/entities/dashboard/model.ts
 M frontend/src/pages/admin-dashboard/AdminDashboardM06.test.tsx
 M frontend/src/pages/admin-dashboard/AdminDashboardPage.test.tsx
 M frontend/src/pages/admin-dashboard/AdminDashboardPage.tsx
 M frontend/src/pages/admin-settings/AdminSettingsPage.tsx
 M frontend/src/widgets/admin-layout/ui/AdminLayout.tsx
 M frontend/src/widgets/admin-layout/ui/AdminSidebar.tsx
 M frontend/src/widgets/admin-layout/ui/AdminTopbar.tsx
?? backend/src/main/java/com/vetconnect/identity/domain/DailyCount.java
?? backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/DailyCountMapper.java
?? backend/src/main/java/com/vetconnect/livestock/domain/DailyCount.java
?? backend/src/main/java/com/vetconnect/moderation/domain/ModerationActionDailyCount.java
?? docs/audit/M07_ADMIN_CONTROL_CENTER_REPORT.md
?? frontend/src/pages/admin-profile/
?? frontend/src/shared/ui/charts.tsx
?? frontend/src/widgets/admin-layout/model/
```

`git diff --check`:

```
(no output, exit 0)
```
