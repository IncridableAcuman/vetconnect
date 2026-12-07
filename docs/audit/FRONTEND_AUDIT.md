# VetConnect — Frontend Audit (READ-ONLY)

Source: `docs/PROJECT_READINESS_AUDIT.md` sections 4, 7, 8, 10–13.

## Stack

React 18, React Router 6, TanStack Query, Tailwind. 55 route/page components. All data via typed `entities/*/api.ts` clients; no mock data or TODO markers found.

## Page status

| Page | Data source | Status |
|---|---|---|
| Landing | real API (featured, loading/error/empty) | COMPLETE |
| Veterinarians + detail | real API | COMPLETE |
| Pharmacies + detail | real API | COMPLETE |
| Livestock + detail | real API, controlled photo endpoint | COMPLETE |
| Login / Register | real API | COMPLETE |
| Profile / edit / settings | real API | COMPLETE |
| My livestock (list/create/edit/view) | real API incl. stats + photo manager | COMPLETE |
| Provider application | real API | COMPLETE |
| Provider vet profile + status | real API | COMPLETE |
| Provider pharmacies | real API | COMPLETE |
| Admin dashboard | real API | PARTIALLY COMPLETE |
| Admin veterinarians/pharmacies/livestock | real API | COMPLETE except vet "Barchasi" filter |
| User dashboard home (`/profile`) | placeholder widgets | PARTIALLY COMPLETE |

`ActivityOverview` renders `—` for every metric and `RecentListings` shows empty state despite `/my/livestock/stats` and `/my/livestock` existing.

## Hardcoded / nonfunctional

- `/profile` home placeholder metrics (stale "API does not exist yet" comments).
- Admin vet "Barchasi" tab shows pending-only (client omits status param).
- No admin user management UI; provider application review API-only (no admin page in router).
- No unified activity log page.

## Responsive / states

Responsive layouts, loading skeletons, error states with retry, empty states present on public and admin pages. Not visually inspected (no browser).

## Tests

`npm test` → 40 files / 254 tests pass. `npm run typecheck` and `npm run build` pass (after removing unused `navigate` in `AdminDashboardPage.tsx`).

## API integration

All frontend client paths matched controller mappings; no URL/method mismatches. Live contract checks in master audit §8.
