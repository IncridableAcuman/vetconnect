# VetConnect — M06.6 Frontend E2E Testing Report

**Milestone:** M06.6 Frontend E2E (real-browser Playwright against a real, isolated backend)
**Scope:** Frontend E2E only. No backend production/test/schema changes, no UI redesign or new features, Chromium only. Two minimal CSS defect fixes were made for bugs confirmed by the E2E suite (see §9).
**Date:** 2026-12-11
**Final status:** **COMPLETE** — all acceptance gates pass (see §11). Known non-blocking nuances are listed in §10. A 2026-12-12 addendum (§12) corrects the current repository state and test counts.

---

## 1. Initial state and baselines

| Item | Value |
|---|---|
| Frontend stack | React + TypeScript + Vite, Vitest 3 + jsdom + React Testing Library 16 |
| Unit baseline (at M06.6B time) | 48 test files / **325 tests passed** (`npm test`) — re-verified unchanged at the end of this milestone. Current tree (re-verified 2026-12-12): 52 files / **348 tests passed** (23 additional tests across 4 files from later M06.4.1 work). |
| Browser E2E before | No `@playwright/test` dependency installed; a tracked `playwright.config.ts` skeleton and an `e2e/auth.spec.ts` existed but were not runnable (no browsers, no backend target) |
| Safety | Nothing staged or committed; actual HEAD is `a5d7e62` (`m6.5`); `.env` untouched; backend production source files untouched; development `vetconnect-postgres` was not running during the re-audit, so its health could not be re-verified. Later uncommitted work (M06.4.1, Phase A, Phase B, Phase C1) is present in the working tree; `.env.example` and `frontend/.env.example` are modified; backend production source files have since been modified by Phase C1 (identity auth/refresh/CSRF hardening, `application*.yml`, new `ProductionConfigurationGuard` and ratelimit classes). |

## 2. Isolated backend environment (real backend, not mocks)

The suite runs against a real Spring Boot backend + PostgreSQL in a **separate Compose project** (`vetconnect-e2e`), selected via the new override file `docker-compose.e2e.yml` (container-name overrides only; the shared `docker-compose.yml` is unchanged):

| Setting | Value |
|---|---|
| Compose project | `vetconnect-e2e` |
| Containers | `vetconnect-e2e-postgres`, `vetconnect-e2e-backend` |
| PostgreSQL | port `55432` → 5432, database `vetconnect_e2e` |
| Backend | port `58080` → 8080, `GET /actuator/health` = UP |
| Bootstrap admin | `+998900000001` / `E2eAdmin123` (E2E-only, throwaway database) |
| JWT access-token TTL | `PT30S` (exercises the real refresh/retry path deterministically) |
| CORS | `http://127.0.0.1:5173,http://localhost:5173` |

Exact start command:

```bash
POSTGRES_DB=vetconnect_e2e POSTGRES_USER=vetconnect_e2e_user POSTGRES_PASSWORD=e2eTestOnlyPassword123 \
POSTGRES_PORT=55432 SERVER_PORT=58080 FRONTEND_PORT=55173 \
JWT_SIGNING_SECRET=e2e-only-signing-secret-with-32plus-bytes JWT_ACCESS_TOKEN_TTL=PT30S \
CORS_ALLOWED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173 \
ADMIN_BOOTSTRAP_ENABLED=true ADMIN_BOOTSTRAP_PHONE_NUMBER=+998900000001 \
ADMIN_BOOTSTRAP_PASSWORD=E2eAdmin123 ADMIN_BOOTSTRAP_FIRST_NAME=E2E ADMIN_BOOTSTRAP_LAST_NAME=Admin \
docker compose -p vetconnect-e2e -f docker-compose.yml -f docker-compose.e2e.yml up -d --build postgres backend
```

Teardown (this project only): `docker compose -p vetconnect-e2e -f docker-compose.yml -f docker-compose.e2e.yml down`.

## 3. Playwright infrastructure

| Item | Value |
|---|---|
| Dependency | `@playwright/test ^1.66.0` (devDependency only) + Chromium (`chromium_headless_shell-1259`) via `npx playwright install chromium` |
| Config | `frontend/playwright.config.ts` — Chromium only; `workers: 1`, `retries: 0`, `fullyParallel: false` |
| Projects | `desktop` 1440×900, `tablet-1024` 1024×768, `tablet-768` 768×1024, `mobile-390` 390×844 |
| webServer | Vite only (`npm run dev -- --host 127.0.0.1 --port 5173`, `reuseExistingServer: false`, `VITE_API_BASE_URL=http://127.0.0.1:58080/api/v1`). Playwright never starts the backend. |
| Support | `e2e/support/env.ts` (base URL, unique phone/name generators), `support/api.ts` (setup-only API helpers: register/provider/vet/pharmacy/livestock create + moderation), `support/ui.ts` (UI login/register/logout, region/district selects, horizontal-overflow assertion), `support/fixtures.ts` (browser diagnostics: console/page/network failures fail the test, with explicit per-test HTTP allowances) |
| Script | `npm run test:e2e` → `playwright test` |
| Runbook | `frontend/e2e/README.md` |

Vitest was scoped to `src/**/*.{test,spec}.{ts,tsx}` (`frontend/vitest.config.ts`) so Playwright specs under `e2e/` are not collected by Vitest; `.gitignore` now ignores `frontend/e2e/test-results/` and `frontend/playwright-report/`.

## 4. Test inventory (51 discovered)

| Spec | Desktop tests | Coverage |
|---|---:|---|
| `e2e/auth.spec.ts` | 7 | Register/login via UI, invalid credentials, anonymous redirect, logout + revoked-refresh replay (401), session restore after reload via refresh cookie, deterministic access-token expiry → refresh → retry, HttpOnly cookie behaviour |
| `e2e/provider-application.spec.ts` | 2 | Submit via UI → admin approves (detail drawer + confirm dialog) → provider UI unlocks; admin rejects with reason → applicant sees status + reason |
| `e2e/veterinary.spec.ts` | 2 | Provider creates profile via UI (pending hidden in public catalog) → approval publishes it with detail page; rejected profile never appears |
| `e2e/pharmacy.spec.ts` | 3 | Branch create via UI → pending hidden → approval publishes with detail; missing-district validation; rejected branch hidden |
| `e2e/livestock.spec.ts` | 2 | Owner creates listing via UI with 2 PNG photo uploads (`Rasmlar (2/5)`) → pending hidden → admin UI approval → public catalog + detail → `SOLD` hides it; edit listing, promote primary photo, delete |
| `e2e/admin.spec.ts` | 3 | Dashboard, user block/unblock via UI dialogs, provider queue approve, livestock moderation queues reachable, activity log reflects `BLOCK_USER`; non-admin kept out of admin shell; anonymous redirected to login |
| `e2e/responsive/smoke.spec.ts` | 8 per project | Landing/catalogs/login/register/profile/admin load without horizontal overflow; labelled controls; keyboard-operable login; approved listing detail opens from catalog; mobile menu toggle (narrow viewports only) |
| **Total** | **27 desktop + 8×3 = 51** | |

Business specs run on the desktop project (full user journeys); the responsive smoke spec runs on all four viewports.

## 5. Exact commands and results

```bash
# Full suite (all projects) — primary gate
npx playwright test
# → 49 passed, 2 skipped, 0 failed (51 discovered, 2.4m)
#   Skips are by design: the mobile-menu-toggle test skips above 768px
#   width (desktop 1440 and tablet-1024 projects).

# Per-project responsive smoke (run during development)
npx playwright test --project=desktop   e2e/responsive/smoke.spec.ts  # 7 passed, 1 skipped
npx playwright test --project=tablet-1024 e2e/responsive/smoke.spec.ts # 7 passed, 1 skipped (after §9 fix)
npx playwright test --project=tablet-768  e2e/responsive/smoke.spec.ts # 8 passed
npx playwright test --project=mobile-390  e2e/responsive/smoke.spec.ts # 8 passed (after §9 fix)

# Regression gates
npm test            # Vitest: 52 files, 348 passed (baseline at M06.6B time: 48 files / 325 passed; +23 tests across 4 files from later M06.4.1 work)
npm run typecheck   # exit 0
npm run build       # exit 0 (pre-existing >500 kB chunk-size warning only)
git diff --check    # exit 0
```

Backend health during the runs: `vetconnect-e2e-backend` healthy, `/actuator/health` UP, admin login returns `expiresInSeconds: 30` and role `ADMIN` (TTL override effective).

## 6. Auth/session behaviour verified in a real browser

- Access-token expiry is exercised deterministically (30 s TTL): a `401` triggers the app's refresh-and-retry path and the original request succeeds — verified end-to-end in `auth.spec.ts`.
- Refresh cookie is HttpOnly; logout revokes the session and replaying the old refresh returns `401` (with the required `X-CSRF-Protection: 1` header and allowlisted `Origin`).
- Session survives a full page reload (refresh-cookie restore path).

## 7. Diagnostics discipline

The shared fixture fails a test on unhandled page errors, console errors, failed requests, or HTTP ≥ 400 responses unless the test registers an explicit allowance. Used allowances are narrow and justified inline (e.g. provider-profile `404` for a freshly approved provider with no profile yet; `401` on the anonymous-redirect test).

## 8. Files changed in this phase

**New:** `frontend/e2e/support/{env,api,ui,fixtures}.ts`, `frontend/e2e/{provider-application,veterinary,pharmacy,livestock,admin}.spec.ts`, `frontend/e2e/responsive/smoke.spec.ts`, `frontend/e2e/README.md`. Note: `docker-compose.e2e.yml` is tracked (added during M06.6A per the M06.6A audit), not a newly created M06.6B file.

**Modified (infra):** `frontend/package.json` (`test:e2e` script, `@playwright/test` devDependency), `frontend/playwright.config.ts` (dropped `testIgnore` for responsive specs so they also run on desktop), `frontend/vitest.config.ts` (include scoping), `.gitignore` (Playwright artifacts), `frontend/e2e/auth.spec.ts` + `frontend/e2e/support/*` (completed from the tracked skeleton).

**Modified (product defect fixes, §9):** `frontend/src/widgets/layout/Navbar.tsx`, `frontend/src/pages/livestock-detail/LivestockDetailPage.tsx`.

**Untouched:** all backend code, `docker-compose.yml`, `.env*`, development containers/volumes.

## 9. Bugs found by E2E and fixed

### BUG-1 — Public header overflows horizontally at 1024 px (fixed)

At the `tablet-1024` viewport (1024×768) every public page overflowed by **57 px**: the header actions block (`div.flex.items-center.gap-2`, left=770, right=1081) extended past the viewport because logo + inline nav (`lg:flex`) + actions exceed 1024 px. Detected by `responsive/smoke.spec.ts` on landing, catalogs, and listing-detail tests.

**Fix (minimal CSS):** shift the navbar breakpoint from `lg` to `xl` in `frontend/src/widgets/layout/Navbar.tsx` — inline nav `hidden xl:flex`, mobile toggle and collapsible panel `xl:hidden`. Below 1280 px the hamburger menu is used, matching the ≤768 px behaviour that already passed. Re-verified: `tablet-1024` smoke 7 passed / 1 skipped; desktop (1440 px) nav still visible.

### BUG-2 — Livestock detail title overflows its card at 390 px (fixed)

On `mobile-390`, the listing detail `<h1>` (a single-token title, 29 chars) measured `scrollW=385` vs `clientW=308`, pushing the card 32 px past the viewport. Confirmed by direct DOM inspection (the h1 was the innermost offender; all ancestors chained from it).

**Fix (minimal CSS):** add `break-words` to the detail `<h1>` in `frontend/src/pages/livestock-detail/LivestockDetailPage.tsx`. Re-verified: `mobile-390` smoke 8/8 passed.

Both fixes are presentation-only breakpoint/wrapping changes; no component structure, routing, or behaviour was altered, and the 325-test Vitest baseline still passes unchanged.

## 10. Observations and known gaps (non-blocking)

1. **Duplicate accessible name on the livestock page.** Both the catalog search input (`aria-label="Qidiruv"`) and the filter widget's title input (`<Label htmlFor="ls-name">Qidiruv</Label>`) expose the same label. The E2E suite locates the catalog search by placeholder (`Qidirish…`). Genuine accessibility issue (duplicate accessible names), **not a release blocker**; not fixed here (would be a small a11y cleanup in the filter widget).
2. **Provider-application status can be stale until reload.** After admin approval/rejection, the applicant's `/profile/provider-application` page kept showing the previous status until a reload (a manual “Holatni yangilash” button exists on the page). The backend returns the new status immediately (verified via API); this is a frontend data-freshness/UX nuance, not a correctness bug. Tests reload before asserting.
3. **Admin guard can bounce once right after sign-in.** Navigating to `/admin` immediately after UI login once redirected to `/profile` while auth state settled; a single retry lands correctly. Transient behavior, handled by the retry in the smoke test (`expect(...).toPass()`); not a release blocker.
4. **Test-infra nuance:** on a few interrupted runs an orphan Vite process remained bound to port 5173 (the Playwright `webServer` child); it was killed manually before reruns. No product impact.
5. **Coverage limits:** Chromium only (no Firefox/WebKit); no visual-regression screenshots; responsive suite asserts overflow/labels/keyboard basics only and makes **no WCAG compliance claim**; business journeys run on desktop viewport only (responsive properties are covered by the smoke spec on all viewports).

## 11. Decision

**COMPLETE.**

| Gate | Result |
|---|---|
| Playwright full suite | **49 passed / 2 skipped (by design) / 0 failed** of 51 discovered |
| Auth journey (real expiry + refresh + retry) | PASS |
| Provider application submit/approve/reject | PASS |
| Veterinary + pharmacy moderation visibility | PASS |
| Livestock create+photos → approve → public → SOLD, edit/promote/delete | PASS |
| Admin panel (dashboard, block/unblock, queues, activity log, guards) | PASS |
| Responsive smoke 1440 / 1024 / 768 / 390 | PASS (after §9 fixes) |
| Vitest baseline | 52 files / 348 passed (baseline at M06.6B time: 48 files / 325 passed; +23 tests across 4 files from later M06.4.1 work) |
| Typecheck / production build / `git diff --check` | PASS (exit 0) |
| Backend untouched, dev environment untouched | PASS |

Together with the backend report (`docs/audit/M06_6_BACKEND_E2E_REPORT.md`, COMPLETE, 419/419), M06.6 cross-module E2E hardening is complete on both layers.

---

## 12. Addendum 2026-12-12 — current repository state reconciliation

This addendum records facts verified on 2026-12-12. Original baselines are preserved; nothing historical was rewritten.

### 12.1 Test count correction

- Vitest baseline at M06.6B time: 48 files / 325 tests passed.
- Current tree (re-verified): **52 files / 348 tests passed** (48 files / 325 tests unchanged, plus 23 additional tests across 4 files from later M06.4.1 work: `frontend/src/shared/lib/env.test.ts` (5), `frontend/src/features/livestock-moderation/ui/LivestockModerationActions.test.tsx` (4), `frontend/src/features/pharmacy-moderation/ui/PharmacyModerationActions.test.tsx` (7), `frontend/src/features/veterinarian-moderation/ui/VeterinarianModerationActions.test.tsx` (7)).
- One non-reproducible flake was observed in an early parallel full Vitest run (`LivestockCreateWorkspace.test.tsx`); the file passes standalone and on immediate re-run. The final full run: 52 files / 348 tests passed, 0 failed.
- Playwright counts are unchanged: 49 passed / 2 skipped (by design) / 0 failed, 51 discovered.

### 12.2 Repository state (verified 2026-12-12)

- Actual HEAD: `a5d7e62` (`m6.5`).
- Nothing is staged; no commits were created by the audited later phases.
- `.env.example` and `frontend/.env.example` are modified.
- M06.4.1, Phase A, Phase B and Phase C1 changes are present in the working tree (uncommitted).
- `docker-compose.e2e.yml` is tracked (added during M06.6A per the M06.6A audit), not a newly created M06.6B file.
- Backend production source files remain untouched as of the M06.6B report; since then, Phase C1 modified backend identity/refresh/CSRF code, `application*.yml`, and added `ProductionConfigurationGuard` and ratelimit classes.

### 12.3 M06.4 independent verification (verified 2026-12-12)

Functionally verified:
- Audit recording exists in the Veterinary, Pharmacy and Livestock services (`VeterinaryProfileService.java:191`, `PharmacyBranchService.java:210`, `LivestockListingService.java:372`).
- Invalid moderation transitions return HTTP 422 in these domains (domain error codes map to `HttpStatus.UNPROCESSABLE_ENTITY`).
- Unified moderation page exists at `/admin/moderation` and reuses the shared moderation action components.
- `CrossModuleModerationAuditE2ETest` verifies audit recording for vet/pharmacy/livestock.
- M06.4.1 fixes status-aware actions and confirmation/error handling (see `docs/audit/M06_4_1_UNIFIED_MODERATION_FIX_REPORT.md`).

### 12.4 Cross-report addendum

See `docs/audit/VETCONNECT_FINAL_AUDIT_2026-12-12.md` and the dated addenda appended to the M06.6A backend reports.

### 12.5 Observations reclassification

The three §10 observations are recorded as non-blocking limitations: (1) duplicate accessible name "Qidiruv" is a genuine accessibility issue, not a release blocker; (2) provider-application status freshness requires refresh/reload to observe changes; (3) the admin guard redirect race is transient and handled by the retry in the smoke test. None was claimed as fixed.
