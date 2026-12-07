# M06.1 — Admin Dashboard Statistics: Final Acceptance Report

Date: 2026-12-07
Verdict: **COMPLETE WITH LIMITATIONS**
Contract: `docs/audit/M06_1_API_CONTRACT.md` (owner-approved, Variant B)
Implementation report: `docs/M06_1_IMPLEMENTATION_REPORT.md`
Independent QA: `docs/audit/M06_1_QA_REPORT.md` — **PASS WITH MINOR ISSUES** (no blockers/majors)

> Supersession note: an earlier same-day version of this file (parallel session,
> ~14:20) described the pre-contract dashboard shape (no `users.active`, no
> `livestock.approved/sold`, "no browser available", vet-ALL 400). It is replaced
> by this report, which reflects the owner-approved contract implemented afterwards.
> Its historical content is summarized in `docs/M06_1_ADMIN_DASHBOARD.md` (parallel
> session) and superseded where they conflict.

## 1. Acceptance criteria

| Criterion | Result | Evidence |
|---|---|---|
| Dashboard shows real PostgreSQL data | PASS | Live `/admin/dashboard` on dev seed; SQL-vs-API reconciliation all 13 compared fields matched |
| No mock/hardcoded statistics | PASS | Page renders only API fields; QA verified zero hardcoded stats |
| Backend tests green | PASS | `./gradlew test`: **335 tests, 0 failures** (final run 2026-12-07, after all edits) |
| Frontend tests/typecheck/build green | PASS | `npm test`: **275 passed**; `npm run typecheck`: exit 0; `npm run build`: pass |
| ADMIN authorization works | PASS | Guest 401, USER 403, PROVIDER 403 (live + integration tests); ADMIN 200 |
| ArchUnit rules intact | PASS | `ModularArchitectureTest` green in full suite; dashboard accesses only `api` ports |
| Browser QA passed | PASS | Headless Firefox: `/admin` shows Faol foydalanuvchilar=26, Sotildi=4; no console errors; 390px mobile: no horizontal overflow |
| M06.0 audit architecture preserved | PASS | Agent E: audit files unchanged (empty diff), `AdminAuditPort`/`AuditMetadata` allowlist intact, append-only trigger untouched |
| Other agents' changes preserved | PASS | No uncommitted work reverted/deleted; parallel-session untracked tests/docs retained (only approved Variant-B fixture fields added) |
| M06.2 scope untouched | PASS | No user CRUD/block endpoints, settings persistence, activity-log page, exports, or new dependencies introduced |

## 2. Delivered contract (summary)

`GET /api/v1/admin/dashboard` (ADMIN only), additive fields:
- `users.active` — distinct ACTIVE users holding USER or PROVIDER (ADMIN-only excluded,
  ADMIN+USER counts via USER, blocked excluded, USER+PROVIDER once). Dev seed: **26**.
- `livestock.approved` — moderation_status=APPROVED & deleted_at IS NULL. Dev seed: **25**.
- `livestock.sold` — listing_status=SOLD & deleted_at IS NULL. Dev seed: **4**.
- `livestock.active` retained (listing-status ACTIVE, backward compatibility; UI no longer shows it).
- All other sections unchanged; `recentActivity` limited to 10, newest first, metadata-free.

Normative counting rules: `docs/audit/M06_1_API_CONTRACT.md` §2.
Full implementation details: `docs/M06_1_IMPLEMENTATION_REPORT.md`.

## 3. Test evidence (actually executed)

- Backend `./gradlew test` — 335/335 pass (incl. ArchUnit, Testcontainers integration,
  new `AdminDashboardServiceTest` + `AdminDashboardM06StatsIntegrationTest`,
  parallel session's `AdminDashboardIntegrationTest`).
- Backend `./gradlew bootJar` — BUILD SUCCESSFUL.
- Frontend `npm run typecheck` — pass; `npm test` — 275/275; `npm run build` — pass.
- `git diff --check` — clean.
- Live API: admin dashboard 200 with SQL-matching counts; guest 401; USER/PROVIDER 403.
- Browser: desktop + mobile checks as above; screenshots in `/tmp/opencode/pwtest/`
  (not committed).

## 4. QA findings disposition

From `docs/audit/M06_1_QA_REPORT.md` (12 findings, all minor/note):
- **Fixed:** F1 (unique `sold` fixture value + label-bound assertion), F2 (unit test
  asserts userRole/adminRole + summary 1:1 mapping), F3 (no-role ACTIVE user case),
  F10 (contract header now APPROVED & IMPLEMENTED), F11 (this superseding report).
- **Open minor limitations (pre-existing, not M06.1 regressions):** F5 activity icons
  lack `aria-hidden`; F6 duplicate `<h1>` (AdminTopbar "Admin Dashboard" + page
  "Xush kelibsiz!"); F7 `DashboardSkeleton` does not mirror final layout shape and
  has no `role="status"` wrapper of its own. Recommend fixing with Topbar ownership
  coordination in a follow-up.
- **Notes/follow-ups (non-gating):** F4 metadata asserted on first activity item only
  (DTO is a record — structurally safe), F8/F9/F12 documentation/legacy notes.

## 5. Known limitations

- Vet/pharmacy/livestock approve/reject via API still writes no `moderation_actions`
  audit row (pre-existing M06.0 gap; recent activity in dev is populated by seed data
  written through the real `AdminAuditPort`).
- `users.active` ≠ `total − blocked` when ADMIN-only accounts exist (by design).
- Role counts overlap for multi-role users (existing semantics, retained).
- Parallel-session docs (`docs/M06_1_ADMIN_DASHBOARD.md`, parts of
  `docs/M06_ADMIN_MANAGEMENT_PLAN.md`) still describe the pre-contract shape in
  places; this report + the contract doc are the current source of truth.

## 6. Git state

No commits made (per instructions). All M06.1 changes are in the working tree;
`git status --short` output is listed in the Lead Agent's final message.
Next step (M06.2) not started, awaiting owner review.
