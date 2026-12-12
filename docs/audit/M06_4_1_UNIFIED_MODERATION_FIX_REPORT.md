# M06.4.1 — Unified Moderation Consistency Fix

**Date:** 2026-12-12
**Scope:** Frontend-only bug fix for status-aware moderation actions (veterinary, pharmacy, livestock).
**Status:** COMPLETE

## 1. Initial Git state

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD | `a5d7e62 m6.5` |
| Recent commits | `a5d7e62`, `1c30953`, `535d9bf`, `d8ed2c3`, `17adaef`, `ebee87c` |
| Working tree | 11 modified + 8 untracked M06.6B parallel-agent files, all preserved |

Pre-existing modified files preserved untouched: `.gitignore`, `frontend/e2e/auth.spec.ts`, `frontend/e2e/support/{api,env,fixtures,ui}.ts`, `frontend/package.json`, `frontend/playwright.config.ts`, `frontend/src/pages/livestock-detail/LivestockDetailPage.tsx`, `frontend/src/widgets/layout/Navbar.tsx`, `frontend/vitest.config.ts`.
Pre-existing untracked files preserved untouched: `docs/audit/M06_6_FRONTEND_E2E_REPORT.md`, `frontend/e2e/{README.md,admin.spec.ts,livestock.spec.ts,pharmacy.spec.ts,provider-application.spec.ts,veterinary.spec.ts,responsive/}`.

No `git reset`, `git clean`, `git checkout`, staging or commit was performed.

## 2. Exact defects found

1. `VeterinarianModerationActions` rendered **Approve + Reject for every status**. On an APPROVED profile, Approve was visible even though `VeterinaryProfile.approve` only accepts PENDING (`backend/.../veterinary/domain/VeterinaryProfile.java:137-148`).
2. `PharmacyModerationActions` had the same defect. `PharmacyBranch.approve` also only accepts PENDING (`backend/.../pharmacy/domain/PharmacyBranch.java:118-129`).
3. `AdminModerationPage` rendered those actions for both PENDING and APPROVED records without passing status, so an APPROVED record exposed an invalid Approve action.
4. The veterinary/pharmacy components had no approve confirmation and mapped every API error to its raw message, unlike livestock’s status-aware, confirmed and status-mapped implementation.

Verified backend contracts (all three modules):
- **Approve:** PENDING only.
- **Reject:** PENDING or APPROVED.
- **REJECTED:** no admin action; the owner resubmits (`REJECTED → PENDING`).

## 3. Files changed

### Production
| File | Change |
|---|---|
| `frontend/src/features/veterinarian-moderation/ui/VeterinarianModerationActions.tsx` | Added required `approvalStatus` prop, status gating, approve confirmation, 403/404/422 error mapping. |
| `frontend/src/features/pharmacy-moderation/ui/PharmacyModerationActions.tsx` | Same for pharmacy branches. |
| `frontend/src/pages/admin-moderation/AdminModerationPage.tsx` | Passes `item.status` to veterinary and pharmacy actions. |
| `frontend/src/pages/admin-veterinarians/AdminVeterinariansPage.tsx` | Passes `data.approvalStatus`. |
| `frontend/src/pages/admin-pharmacies/AdminPharmaciesPage.tsx` | Passes `data.approvalStatus`. |

### Tests
| File | Change |
|---|---|
| `frontend/src/features/veterinarian-moderation/ui/VeterinarianModerationActions.test.tsx` | **New** — 7 tests. |
| `frontend/src/features/pharmacy-moderation/ui/PharmacyModerationActions.test.tsx` | **New** — 7 tests. |
| `frontend/src/features/livestock-moderation/ui/LivestockModerationActions.test.tsx` | **New** — 4 regression tests for unchanged livestock behavior. |
| `frontend/src/pages/admin-moderation/AdminModerationPage.test.tsx` | Updated 3 approve-path tests to confirm the new dialog. |
| `frontend/src/pages/admin-veterinarians/AdminVeterinariansPage.test.tsx` | Updated the approve test to confirm the dialog. |
| `frontend/src/pages/admin-pharmacies/AdminPharmaciesPage.test.tsx` | Updated the approve test to confirm the dialog. |

`frontend/src/features/livestock-moderation/ui/LivestockModerationActions.tsx` was **not changed**; it already implemented the correct rules.

## 4. Status transition behavior before/after

| Status | Before (vet/pharmacy) | Before (livestock) | After (vet/pharmacy) | After (livestock) |
|---|---|---|---|---|
| PENDING | Approve + Reject | Approve + Reject | Approve + Reject | Approve + Reject |
| APPROVED | Approve + Reject (Approve guaranteed 422) | Reject only | **Reject only** | Reject only |
| REJECTED | Approve + Reject if rendered (invalid) | No actions + message | **No actions + message** | No actions + message |

The APPROVED reject action is retained because the domain services explicitly allow rejection from APPROVED. No new transition was invented.

## 5. Tests added/updated

New tests (18):
- Veterinary: PENDING shows both; APPROVED hides approve; REJECTED shows none; approve success via confirmation; reject success with trimmed reason; 422 error displayed; pending state disables confirmation.
- Pharmacy: the same seven scenarios.
- Livestock: PENDING both; APPROVED reject only; REJECTED none; approve success via confirmation.

The tests mock only the API boundary (`apiPost`). Entity API functions, React Query, status props, button rendering and mutations run for real; the status-dependent behavior is not mocked away.

Five existing page tests were updated to click the newly introduced confirmation dialog. Their original API assertions were kept intact.

## 6. Full verification results

Executed sequentially from `frontend/`:

| Step | Command | Result |
|---|---|---|
| 1. Moderation component tests | `npx vitest run src/features/*-moderation/ui/*.test.tsx` | **3 files, 18/18 passed** |
| 2. Related admin page tests | `npx vitest run src/pages/admin-moderation/... src/pages/admin-veterinarians/... src/pages/admin-pharmacies/... src/pages/admin-livestock/...` | **4 files, 36/36 passed** |
| 3. Full Vitest suite | `npm test` | **51 files, 343/343 passed** (baseline 325 + 18) |
| 4. TypeScript typecheck | `npm run typecheck` | **PASS** (exit 0) |
| 5. Production build | `npm run build` | **PASS** (existing >500 kB chunk warning only) |
| 6. Whitespace check | `git diff --check` | **PASS** (exit 0) |

No backend build was run; no backend change was required.

## 7. Remaining M06.4 limitations

- There is still no final M06.4 milestone completion report; the only M06.4 document is the phase-0 audit. This report covers only the consistency fix.
- Moderation queues still do not support free-text search.
- Per-module API contract variance remains (invalid moderation status returns `INVALID_PARAMETER` for veterinary vs `VALIDATION_ERROR` for pharmacy/livestock; invalid transitions are 422 in these domains while other admin flows use 409).
- Veterinary/pharmacy reject reasons have no client-side maximum length, while livestock enforces 2000 characters.
- Unified moderation is a frontend aggregation only; there is no aggregated backend pending read model.
- Out of scope and unchanged: moderation aggregate concurrency locking and public-directory N+1 queries noted in the M06.6C audit.

## 8. Final Git status

New files from this milestone:
- `frontend/src/features/{veterinarian,pharmacy,livestock}-moderation/ui/*ModerationActions.test.tsx`
- `docs/audit/M06_4_1_UNIFIED_MODERATION_FIX_REPORT.md`

Modified by this milestone:
- `frontend/src/features/{veterinarian,pharmacy}-moderation/ui/*ModerationActions.tsx`
- `frontend/src/pages/admin-moderation/AdminModerationPage.tsx` + test
- `frontend/src/pages/admin-veterinarians/AdminVeterinariansPage.tsx` + test
- `frontend/src/pages/admin-pharmacies/AdminPharmaciesPage.tsx` + test

All pre-existing M06.6B modifications and untracked files remain present and unchanged. The generated `frontend/tsconfig.app.tsbuildinfo` was restored to its HEAD content after the build.

## 9. Commit confirmation

**No commit was created.** Nothing was staged.

---

## 10. Addendum 2026-12-12 — current repository state

This report remains as originally written; no further changes were made by this milestone. The working tree since then contains uncommitted changes from later phases (M06.6B frontend E2E files, Phase A, Phase B, Phase C1). No commit was created by this phase; nothing is staged.
