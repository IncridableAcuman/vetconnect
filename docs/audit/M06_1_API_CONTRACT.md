# M06.1 — Admin Dashboard API Contract (APPROVED & IMPLEMENTED)

Date: 2026-12-07. Status: **APPROVED by owner (Variant B: required TS fields) and implemented.**
(Originally issued as a proposal awaiting approval; updated after implementation.
QA F10 cosmetic lag resolved here.)
Audits: `M06_1_BACKEND_AUDIT.md` (Agent A), `M06_1_FRONTEND_AUDIT.md` (Agent B).
Endpoint (unchanged): `GET /api/v1/admin/dashboard`, ADMIN only
(URL rule in `SecurityConfig` + `@PreAuthorize` on controller; guest → 401, non-admin → 403).
No migration, no new dependency. All changes are **additive** — no existing field is
renamed or removed, so current consumers (incl. other session's tests) keep working.

## 1. Proposed response shape

```jsonc
{
  "success": true,
  "data": {
    "users": {
      "total": 27,          // existing: all user rows (users table has no soft-delete)
      "active": 26,         // NEW — see rule below
      "blocked": 0,         // existing: account_status = BLOCKED
      "userRole": 26,       // existing: users having USER role (overlaps providerRole)
      "providerRole": 11,   // existing: users having PROVIDER role = "total providers"
      "adminRole": 2        // existing: users having ADMIN role (overlaps the above)
    },
    "veterinary":        { "total": 10, "pending": 3, "approved": 6, "rejected": 1 },   // unchanged
    "pharmacy":          { "total": 12, "pending": 2, "approved": 9, "rejected": 1 },   // unchanged
    "livestock": {
      "total": 35,              // existing
      "pendingModeration": 7,   // existing name kept (value = moderation PENDING)
      "approved": 25,           // NEW — moderation_status = APPROVED only
      "sold": 4,                // NEW — listing_status = SOLD only
      "active": 31,             // existing, KEPT for compatibility: listing_status = ACTIVE
                                // (independent of moderation; overlaps approved/sold groups)
      "rejected": 3             // existing
    },
    "providerApplications": { "total": 14, "pending": 3, "approved": 10, "rejected": 1 }, // unchanged
    "recentActivity": { "limit": 10, "actions": [ /* unchanged; newest first; no metadata */ ] }
  }
}
```

## 2. Counting rules (normative)

| Field | Rule | Source |
|---|---|---|
| `users.total` | `count(*)` on users (no soft-delete in identity) | existing |
| **`users.active` (NEW)** | distinct users with `account_status = ACTIVE` **and** at least one of roles `USER`, `PROVIDER`. **ADMIN-only users are NOT counted**; a user with `ADMIN+USER` counts via USER. Blocked users never count (status check). Overlap-safe: a USER+PROVIDER user counts **once**. | NEW port method `IdentityAdminQueryPort.countActiveUsers()` → JPQL `count(distinct u) JOIN u.roles WHERE status=ACTIVE AND role IN (USER, PROVIDER)` |
| `users.blocked` | `account_status = BLOCKED` (any role, incl. ADMIN) | existing |
| `users.providerRole` ("total providers") | users having PROVIDER role, any account status (existing dashboard semantics, kept) | existing |
| `veterinary.*`, `pharmacy.*` | `deleted_at IS NULL` + approval_status; total = pending+approved+rejected | existing |
| **`livestock.approved` (NEW)** | `deleted_at IS NULL AND moderation_status = APPROVED` only. NOT related to listing_status. | NEW field on `LivestockModerationPort.ModerationStats` (`countByModerationStatus(APPROVED)`) |
| **`livestock.sold` (NEW)** | `deleted_at IS NULL AND listing_status = SOLD` only | NEW field (`countByListingStatus(SOLD)`) |
| `livestock.active` (existing) | `listing_status = ACTIVE` regardless of moderation (may include pending/rejected moderation rows and owner-blocked). Kept only for backward compatibility; UI will label it precisely or drop it (see §4). | existing |
| `providerApplications.pending` | `status = PENDING` (this is the "pending provider applications" overview stat) | existing |
| soft-delete | vet/pharmacy/livestock counts always exclude `deleted_at IS NOT NULL`; identity has no soft-delete | existing |

Note on Agent A suggestion: A proposed `users.active = countByAccountStatus(ACTIVE)`.
That was superseded by the owner's explicit rule (USER/PROVIDER roles considered,
ADMIN policy defined, blocked excluded) — hence the distinct-role query above.
Agent A's other findings are adopted unchanged (ports suffice; ≈21 count queries,
no N+1; recent activity already limited to 10, newest-first, metadata-free).

## 3. Frontend contract decision (needs owner choice)

New TS fields in `entities/dashboard/model.ts`: `users.active`, `livestock.approved`,
`livestock.sold`.

- **Option A (recommended by Lead): fields optional (`active?: number`, …).**
  Reason: untracked other-session fixture `AdminDashboardPage.test.tsx` (typed
  `AdminDashboardResponse`, no new fields) and tracked `AdminUsersPage.test.tsx`
  would fail `tsc` if fields become required. Rule: do not touch other session's
  untracked files without permission. Page renders `—` if a field is absent
  (never fabricates); real backend always sends values. Limitation documented;
  make fields required in a follow-up cleanup once fixtures are merged by owner.
- **Option B:** owner permits updating both fixtures in this milestone → fields
  required, stronger typing.

UI changes (both options): users overview gains an "Faol foydalanuvchilar" card
(current 5 cards → 6); livestock group shows Tasdiqlangan/Sotildi instead of the
ambiguous "Faol" card. No other page structure changes. Loading test to be added
(Agent B gap), vet/pharmacy/livestock value assertions to be added.

## 4. Backend changes (after approval)

1. `IdentityAdminQueryPort`: + `countActiveUsers()`; `IdentityAdminQueryService` impl;
   `UserRepository` + adapter + SpringData JPQL distinct count.
2. `LivestockModerationPort.ModerationStats`: + `approved`, `sold`;
   `LivestockListingService.moderationStats()` fills them.
3. `AdminDashboardDtos`: `UserStats += active`, `LivestockStats += approved, sold`
   (field order: `total, active, userRole, providerRole, adminRole, blocked` /
   `total, pendingModeration, approved, sold, active, rejected` — additive only).
4. `AdminDashboardService`: map new fields (still port-only access; ArchUnit-safe).

## 5. Tests (each new stat gets its own test)

Backend:
- Unit: `AdminDashboardService` mapping test (mock ports → DTO fields incl. new ones).
- Integration (new, own file — other session's untracked test is NOT edited):
  `users.active` distinct/role/blocked semantics (USER+PROVIDER counted once;
  ADMIN-only excluded; blocked USER excluded); `livestock.approved` counts only
  moderation-APPROVED; `livestock.sold` counts only SOLD; soft-deleted rows excluded;
  PROVIDER → 403; metadata keys absent from recent activity items.
- Existing untracked `AdminDashboardIntegrationTest` must stay green untouched
  (additive fields do not affect its Map-subset assertions).

Frontend:
- Page test additions in a NEW test file (other session's untracked test untouched):
  active/approved/sold render from API values; loading skeleton state.
- Tracked `AdminUsersPage.test.tsx` fixture updated only if Option B is chosen.

## 6. QA gate

Seed-DB reconciliation (expected on current dev seed):
`users.active=26` (27 total − 1 ADMIN-only… verify by SQL before asserting),
`livestock.approved=25`, `livestock.sold=4`, vet 10 / pharmacy 12 / applications 14 —
compare SQL counts vs API response field-by-field; browser check of `/admin`.

---
**Waiting for owner approval of this contract (and Option A vs B in §3) before any implementation.**
