# M06.1 QA Report — Admin Dashboard Statistics (Independent QA, Agent E)

Date: 2026-12-07 · Project: VetConnect · Role: READ-ONLY QA (no code modified)

## 0. Method and constraints obeyed

- Static review only, as instructed: **no Gradle and no npm test/build were run** by QA
  (Lead Agent runs final verification separately). Every test-related statement below is
  either *verified-by-reading* (test code inspected) or explicitly listed under
  "Could not verify".
- One read-only live check was performed (allowed): unauthenticated
  `GET http://localhost:8080/api/v1/admin/dashboard` →
  `HTTP/1.1 401`, body `{"success":false,"error":{"code":"UNAUTHORIZED",…}}`.
  No accounts/tokens were created.
- The only file written by QA is this report (`docs/audit/M06_1_QA_REPORT.md`).
- Parallel-session fixtures (`AdminDashboardIntegrationTest.java`,
  `AdminDashboardPage.test.tsx`) were treated as approved Variant B updates per task
  context; their edits themselves are **not** flagged — only their consistency with the
  new required-fields model was verified.

## 1. Verdict summary

| Area | Verdict |
|---|---|
| Backend API + DTO | PASS WITH MINOR ISSUES (code matches contract; doc lag only, F10/F11) |
| Security | PASS |
| DB / query efficiency | PASS (one optimization note, F9) |
| Frontend integration | PASS |
| Responsive / a11y (static) | PASS WITH MINOR ISSUES (F5, F6, F7 — mostly pre-existing) |
| Test coverage | PASS WITH MINOR ISSUES (F1, F2; notes F3, F4) |
| ArchUnit / module boundaries | PASS (one pre-existing note, F12) |
| M06.0 compatibility | PASS |
| Scope discipline (no M06.2 creep) | PASS |

**Overall: PASS WITH MINOR ISSUES. No blockers, no majors.** The three new statistics
(`users.active`, `livestock.approved`, `livestock.sold`) are implemented exactly per the
approved contract, ADMIN-only protection is layered correctly, and each new stat has a
dedicated backend integration test plus unit/frontend coverage. Remaining findings are
weak test assertions, pre-existing a11y nits on the dashboard page, and documentation lag.
Lead's final Gradle/npm/browser verification is still required (see §5) because QA did
not execute tests.

## 2. Contract compliance — field-by-field (explicit statement)

**Statement: `docs/audit/M06_1_API_CONTRACT.md` matches the implementation
field-by-field** (names, types, order, and counting rules), with only the two cosmetic
documentation discrepancies in F10. Evidence:

| Contract field (M06_1_API_CONTRACT.md) | Implementation (verified by reading) | Match |
|---|---|---|
| Envelope `{success, data}` (:12-15) | `AdminDashboardController.java:26-28` returns `ApiResponse.ok(...)`; `shared/api/ApiResponse.java:9-18` is `(success, data, timestamp, correlationId)` | ✅ |
| `users.total` = count(*) (:45) | `AdminDashboardService.java:49` → `IdentityAdminQueryService.java:32-34` → `UserRepositoryAdapter.java:52-54` | ✅ |
| **`users.active` NEW**: distinct, account ACTIVE, role USER or PROVIDER; ADMIN-only excluded; ADMIN+USER via USER; blocked excluded; USER+PROVIDER once (:46) | Port contract `IdentityAdminQueryPort.java:28-35`; impl `IdentityAdminQueryService.java:50-59` (ACTIVE + [USER, PROVIDER]); domain port `UserRepository.java:30-34`; adapter `UserRepositoryAdapter.java:66-70`; JPQL `SpringDataUserRepository.java:31-35` = `count(distinct u) … JOIN u.roles r WHERE u.accountStatus=:status AND r.name IN :roleNames` with `@Param` bindings; wired at `AdminDashboardService.java:50` | ✅ |
| `users.blocked` existing (:47) | `AdminDashboardService.java:54` → `IdentityAdminQueryService.java:45-48` (BLOCKED) | ✅ |
| `users.userRole/providerRole/adminRole` existing (:20-22,48) | `AdminDashboardService.java:51-53` via port `RoleName` enum (no cross-module domain leak) | ✅ |
| UserStats field order `total, active, userRole, providerRole, adminRole, blocked` (:89-90) | `AdminDashboardDtos.java:22-31` — same order; TS `entities/dashboard/model.ts:14-22` — same order, all **required** (Variant B) | ✅ (see F10 re §1 example) |
| `veterinary.*`, `pharmacy.*` unchanged, soft-delete excluded (:49,54) | `AdminDashboardService.java:58-73`; counts at `VeterinaryProfileService.java:212-218` / `PharmacyBranchService.java:231-237`; JPQL `deletedAt IS NULL` in `SpringDataVeterinaryProfileRepository.java:20-24`, `SpringDataPharmacyBranchRepository.java:25-29` | ✅ |
| `livestock.total`, `pendingModeration` (moderation PENDING), `rejected` existing (:27-33,50) | `AdminDashboardService.java:77-84` maps port `pendingReview()` → DTO `pendingModeration` | ✅ |
| **`livestock.approved` NEW**: `deleted_at IS NULL AND moderation_status=APPROVED` only (:50) | Port `LivestockModerationPort.java:35-36,42-44`; impl `LivestockListingService.java:396` (`countByModerationStatus(APPROVED)`); JPQL `SpringDataLivestockListingRepository.java:45-46` has `deletedAt IS NULL AND moderationStatus=:status`; DTO `AdminDashboardDtos.java:50-51`; TS `model.ts:41-42` | ✅ |
| **`livestock.sold` NEW**: `deleted_at IS NULL AND listing_status=SOLD` only (:51) | `LivestockListingService.java:397` (`countByListingStatus(SOLD)`); JPQL `SpringDataLivestockListingRepository.java:48-49`; DTO `AdminDashboardDtos.java:52-53`; TS `model.ts:43-44` | ✅ |
| `livestock.active` KEPT (listing ACTIVE, backward compat) (:31-32,52) | Port `LivestockModerationPort.java:38-39,43`; impl `LivestockListingService.java:398`; DTO `AdminDashboardDtos.java:54-55`; TS `model.ts:45-46`; **UI drops it** (no livestock "Faol" card, `AdminDashboardPage.tsx:242-246`) per contract §3/§4 | ✅ |
| LivestockStats field order `total, pendingModeration, approved, sold, active, rejected` (:90) | `AdminDashboardDtos.java:47-57`; port record `LivestockModerationPort.java:42-44` same order; constructor argument order in `LivestockListingService.java:393-399` and mapping in `AdminDashboardService.java:77-84` align (no positional swap) | ✅ |
| `providerApplications.*` unchanged (:53) | `AdminDashboardService.java:86-95`; `IdentityAdminQueryService.java:71-78` | ✅ |
| `recentActivity {limit, actions[]}`, newest first, limit 10, no metadata (:36,60) | `AdminDashboardService.java:24,98-105` (constant 10); ordering `ModerationActionRepositoryAdapter.java:45-50` (`createdAt DESC, id DESC`, `PageRequest.of(0,limit)`); summary DTO `AdminDashboardDtos.java:66-79` has **no metadata component** and `toSummary()` `AdminDashboardService.java:117-127` never copies `ModerationAction.metadata()`; TS `model.ts:57-70` mirrors exactly | ✅ |
| ADMIN only; guest→401, non-admin→403 (:5-6) | URL rule `SecurityConfig.java:79` (`/api/v1/admin/**` → `hasRole("ADMIN")`, `@EnableMethodSecurity` :37) **plus** class-level `@PreAuthorize("hasRole('ADMIN')")` `AdminDashboardController.java:15-16`; guest 401 also live-verified by QA curl (§0) | ✅ |

## 3. Positively verified (by reading)

### Backend — DTO / mapping chain
- Record component order/types are `long` counts throughout both DTOs
  (`AdminDashboardDtos.java:22-64`); Jackson default record serialization yields the
  camelCase names the TS model expects (`pendingModeration`, `providerApplications`,
  `userRole`, …). No `@JsonProperty`/naming-strategy overrides exist in the moderation
  module (grep: no matches).
- The full chain for both new livestock fields is consistent end-to-end with no
  positional-argument swap: port record `LivestockModerationPort.java:42-44` →
  `LivestockListingService.java:393-399` → `AdminDashboardService.java:77-84` →
  `AdminDashboardDtos.java:47-57`. Distinct sentinel values in the unit test
  (approved 25 vs active 31 vs sold 4, `AdminDashboardServiceTest.java:64,82-87`) would
  catch a swap. ✅
- Only one production implementer exists per new interface method
  (`grep implements …`: `IdentityAdminQueryService`, `LivestockListingService`,
  `UserRepositoryAdapter` — all updated), so the added port/repository methods break no
  other implementer. All `ModerationStats` constructor call sites were grepped — every
  one uses the new 6-component livestock record or the unchanged 4-component vet/pharmacy
  records. ✅
- JPQL distinct semantics are correct in principle: `User.roles` is a `@ManyToMany` to
  `user_roles` (`User.java:49-55`), `Role.name` is a unique `@Enumerated(STRING)` column
  (`Role.java:22-24`), so `count(distinct u)` over the roles JOIN counts a
  USER+PROVIDER user once, and the `IN :roleNames` filter implements
  ADMIN-only exclusion / ADMIN+USER inclusion exactly as contracted. `AccountStatus`
  has exactly `{ACTIVE, BLOCKED}` (`AccountStatus.java:6-9`), so "blocked excluded" is
  fully enforced by the status predicate. (Runtime binding not executed by QA — §5.) ✅
- Service is `@Transactional(readOnly = true)` (`AdminDashboardService.java:20-22`),
  port-only aggregation, no client-supplied parameters. ✅

### Security
- Double ADMIN gate (URL rule + method security) confirmed above; no permitAll pattern
  covers `/api/v1/admin/**` (`SecurityConfig.java:58-80` — only OPTIONS, auth POSTs,
  health/locations, and named public GETs are permitted). Dashboard is a single GET
  with no mutation surface (`AdminDashboardController.java:25-28`). ✅
- No sensitive exposure: DTOs carry only aggregate counts and activity summaries
  (ids, type, action, reason, moderatorId, timestamp). `AuditMetadata.validate`
  allowlist (`AuditMetadata.java:20-26` — `previousStatus/newStatus/roles/applicationId`)
  still guards stored metadata, and the dashboard DTO never exposes the metadata map at
  all. ✅
- Live unauthenticated check by QA: `401 UNAUTHORIZED` (see §0). ✅

### Frontend integration
- New cards render **API values only** — every stat on the page binds `d.…`
  (`AdminDashboardPage.tsx:212-217,224-255`); there are no hardcoded statistics
  anywhere in the page (grep for `d.users./d.livestock.…` shows all 23 bindings are
  response fields). Loading/error/empty branches do not fabricate numbers
  (`AdminDashboardPage.tsx:154-176`). ✅
- Labels are unambiguous: users card is "Faol foydalanuvchilar" ← `users.active`
  (:213); livestock shows "Tasdiqlangan" ← `approved` (:243) and "Sotildi" ← `sold`
  (:244); the old ambiguous livestock "Faol" card (listing ACTIVE) is gone — the page
  no longer renders `livestock.active` at all. The remaining `Faol` label in
  `MyLivestockPage.tsx:167` belongs to the separate owner-stats API, not this contract. ✅
- All typed fixtures compile consistently with required Variant B fields (verified by
  reading every `AdminDashboardResponse` literal in `frontend/src`):
  `AdminDashboardM06.test.tsx:25-32`, `AdminDashboardPage.test.tsx:31-38`,
  `AdminUsersPage.test.tsx:19-26`, and the untyped `AdminRoutes.test.tsx:52-59`
  (updated anyway: `active: 24`, `approved: 20, sold: 4`). No other dashboard-shaped
  literals exist (grep `recentActivity:` / `users: {` across `frontend/src`). ✅
- `AdminUsersPage.tsx:73-79` still renders only pre-existing fields — unaffected by the
  additive contract; its fixture update is compile-only, as intended. ✅

### Test coverage (by reading test code)
- `users.active` semantics: `AdminDashboardM06StatsIntegrationTest.java:40-60` inserts
  ACTIVE USER (+1), ACTIVE PROVIDER-only (+1), ACTIVE USER+PROVIDER (+1 distinct),
  ACTIVE ADMIN+USER (+1 via USER), ACTIVE ADMIN-only (+0), BLOCKED USER (+0),
  BLOCKED USER+PROVIDER (+0), BLOCKED ADMIN (+0) and asserts delta `before+4` against an
  independent SQL baseline using the exact contract definition (:42-47). ✅
- `livestock.approved`: `:62-78` — APPROVED+ACTIVE (+1), APPROVED+SOLD (+1),
  PENDING (+0), REJECTED (+0), APPROVED soft-deleted (+0); asserts `before+2`. ✅
- `livestock.sold`: `:80-95` — APPROVED+SOLD (+1), PENDING+SOLD (+1, proving sold is
  independent of moderation), APPROVED+ACTIVE (+0), soft-deleted SOLD (+0). ✅
- Authorization: PROVIDER→403 `AdminDashboardM06StatsIntegrationTest.java:97-114`
  (registered user gets USER per `AuthService.java:62,72`, then PROVIDER role added —
  still non-admin); USER→403 `AdminDashboardIntegrationTest.java:45-59`; guest→401
  `AdminDashboardIntegrationTest.java:38-43` (+ QA live curl). ✅
- Metadata absence: `AdminDashboardM06StatsIntegrationTest.java:116-142` inserts a
  moderation action with stored metadata JSON and asserts the returned item's key set is
  exactly `{id,targetType,targetId,actionType,reason,moderatorId,createdAt}` (see F4 for
  the "first item only" limitation). ✅
- Unit mapping: `AdminDashboardServiceTest.java:45-93` mocks all ports and asserts every
  DTO section including the three new fields (see F2 for two unasserted role fields). ✅
- Frontend: M06 values + loading skeleton `AdminDashboardM06.test.tsx:40-63`;
  error+retry, empty activity, activity rendering, no-settings-link in
  `AdminDashboardPage.test.tsx:65-108` (see F1 for the weak sold assertion). ✅
- Recent activity limit/order independently covered by
  `AdminDashboardIntegrationTest.java:130-177` (11 rows → exactly 10, newest first). ✅

### ArchUnit / M06.0 compatibility / scope
- Moderation imports only other modules' `api` packages in the dashboard path
  (`AdminDashboardService.java:3-9`: identity/livestock/pharmacy/veterinary `api` ports
  + own `moderation.domain`); grep for cross-module
  `.(domain|application|infrastructure)` imports inside `moderation/` returns **no
  matches**. `IdentityAdminQueryService` uses only its own domain types
  (`IdentityAdminQueryService.java:5-8`). This satisfies the isolation rules in
  `ModularArchitectureTest.java:72-107` by static inspection. ✅
- M06.0 audit untouched: `git diff` over `ModerationAuditService.java`,
  `ModerationAction.java`, `ModerationActionRepository.java`, `AuditMetadata.java`,
  `shared/audit/` is **empty**; the repository interface still exposes only
  `save/findById/findRecent` (`ModerationActionRepository.java:7-11`), the adapter still
  inserts via `EntityManager.persist` only (`ModerationActionRepositoryAdapter.java:33-37`),
  and no DB changelog files were modified. Append-only behavior is unchanged. ✅
- No M06.2 creep in the M06.1 file set: the only moderation mapping is the pre-existing
  dashboard GET (`AdminDashboardController.java:25`); no user CRUD/block endpoints, no
  settings persistence, no activity-log page/API (`ModerationActionQueryService.java:12-14`
  still documents that surface as future M06.5; `AdminUsersPage.tsx:112-141` still shows
  the explicit "endpoint does not exist" state). No migration was added, per contract. ✅

## 4. Findings

Severity key: **blocker** = must fix before merge · **major** = should fix before merge ·
**minor** = fix opportunistically / follow-up · **note** = observation, no action required
for this milestone. *Verified-by-reading* = confirmed in source. *Could-not-verify* =
requires execution/browser (see §5) — listed there, not as findings against the code.

### F1 — minor · Frontend test: `livestock.sold` assertion does not bind label→value
- **Where:** `frontend/src/pages/admin-dashboard/AdminDashboardM06.test.tsx:52-53`
  (fixture `:26-29`).
- **Evidence (verified-by-reading):** the fixture sets `sold: 6` while veterinary
  `approved` is also `6` (:27). The test therefore only asserts
  `getAllByText('6').length >= 2` inside the moderation region, with an honest comment
  admitting the collision. `Sotildi` label presence is asserted (:50), but a regression
  that rendered the wrong field's value under "Sotildi" (as long as some other `6`
  existed) would still pass.
- **Fix:** give every fixture field a distinct value in the moderation region (e.g.
  `sold: 13`, or otherwise unique numbers), then assert
  `within(moderation).getByText('13')` — or locate the card by its label and assert its
  sibling value. One-line fixture change; no production code impact.

### F2 — minor · Backend unit test: two role fields and summary mapping unasserted
- **Where:** `backend/src/test/java/com/vetconnect/moderation/application/AdminDashboardServiceTest.java:69-73,65,91-92`.
- **Evidence (verified-by-reading):** `userRole` (stubbed 26 at :49-50) and `adminRole`
  (stubbed 2 at :53-54) are never asserted on the response; and `findRecent(10)` is
  stubbed to `List.of()` (:65), so `toSummary()` (`AdminDashboardService.java:117-127`)
  is exercised only as an empty-stream case — field mapping/metadata exclusion at unit
  level rests entirely on the integration test.
- **Fix:** add `assertThat(response.users().userRole()).isEqualTo(26);` and the
  `adminRole` equivalent; stub one real `ModerationAction` (via
  `ModerationAction.record(...)` with a metadata map, `ModerationAction.java:44-49`) and
  assert the summary's fields map 1:1. Cheap, closes the last unit-level gaps.

### F3 — note · Integration test: no ACTIVE zero-role user case
- **Where:** `backend/src/test/java/com/vetconnect/integration/AdminDashboardM06StatsIntegrationTest.java:49-56`.
- **Evidence (verified-by-reading):** ADMIN-only exclusion is covered (:53), but an
  ACTIVE user with **no roles at all** is not inserted. The JPQL JOIN excludes such a
  user by construction, so this is a completeness nit, not a suspected bug.
- **Fix (optional):** add `insertUser("ACTIVE"); // +0 no roles` (helper at :190-207
  already supports zero varargs) and keep expected delta at `before+4`.

### F4 — note · Metadata-absence asserted for first action only
- **Where:** `backend/src/test/java/com/vetconnect/integration/AdminDashboardM06StatsIntegrationTest.java:139-141`.
- **Evidence (verified-by-reading):** only `actions.getFirst()` key set is checked.
  Risk is minimal because the DTO record (`AdminDashboardDtos.java:71-79`) statically
  guarantees every item has the same shape — no metadata component exists to leak.
- **Fix (optional):** assert `actions.forEach(a -> assertThat(a.keySet()).containsExactlyInAnyOrderElementsOf(…))`.

### F5 — minor (pre-existing) · Dashboard a11y: decorative icons not hidden; error state not announced
- **Where:** `frontend/src/pages/admin-dashboard/AdminDashboardPage.tsx:52-56`
  (recent-activity action icons), `:127-128` (error icon/container).
- **Evidence (verified-by-reading):** `StatCard` correctly sets `aria-hidden="true"`
  (:33), but `getActionIcon` renders Lucide SVGs without it, and `ErrorState` has no
  `role="alert"` — compare the established pattern in
  `frontend/src/pages/admin-users/AdminUsersPage.tsx:57` (`role="alert"` on its error
  container). Screen readers may expose unnamed graphics / miss the error announcement.
  Not introduced by M06.1, but this page is the M06.1 surface.
- **Fix:** add `aria-hidden="true"` to the icon components at :52-56 and :128, and
  `role="alert"` to the `ErrorState` container at :127.

### F6 — minor (pre-existing) · Duplicate `<h1>` on admin pages
- **Where:** `frontend/src/widgets/admin-layout/ui/AdminTopbar.tsx:20` ("Admin Dashboard"
  `<h1>`) together with `AdminDashboardPage.tsx:163,182` (page `<h1>` "Xush kelibsiz!").
- **Evidence (verified-by-reading):** both render on `/admin`, giving heading navigation
  two top-level headings. Pre-existing layout issue, not caused by M06.1.
- **Fix:** demote the Topbar brand at `AdminTopbar.tsx:20` to `<p>`/`<span>` with the
  same classes, leaving each page's own `<h1>` unique. Coordinate with the parallel
  session if that file is theirs.

### F7 — minor (pre-existing, slightly widened by M06.1) · Loading skeleton shape diverges from real layout
- **Where:** `frontend/src/shared/ui/loading.tsx:39-48` (`DashboardSkeleton`, used at
  `AdminDashboardPage.tsx:154-156`).
- **Evidence (verified-by-reading):** skeleton = title bar + **3** stat cards
  (`sm:grid-cols-3`) + table, while the real page is modules + **6** user cards (:211)
  + 4 moderation groups + activity table — guaranteeing layout shift on load, now
  marginally larger with the new 6th user card. The outer skeleton (:41-42) also has no
  `role="status"`/`aria-busy` (only the inner `TableSkeleton` announces, :30). The M06
  loading test (`AdminDashboardM06.test.tsx:62`) only checks `.animate-pulse` presence,
  so it cannot catch shape regressions.
- **Fix:** extend `DashboardSkeleton` to mirror the new layout (e.g. a 6-card user grid
  `sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6` matching :211) and add `aria-busy="true"`
  to the wrapper; optionally strengthen the test to assert skeleton card count.

### F8 — note · User-stats grid at `xl` may be cramped (browser check needed)
- **Where:** `frontend/src/pages/admin-dashboard/AdminDashboardPage.tsx:211`
  (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6`, 6 cards).
- **Evidence (verified-by-reading):** statically the breakpoints are sane
  (1 → 2 → 3 → 6, no orphans; livestock inner grid correctly ends full-width with
  `col-span-2` for "Jami" at :246, fixing the old 2+2+1 orphan). At exactly 1280px the
  6-across row inside the admin shell (sidebar + padding) leaves narrow cards where
  "Faol foydalanuvchilar" (:213) will wrap; `StatCard`'s icon span (:32) has no
  `shrink-0`, so the icon could compress on very narrow cards.
- **Fix (optional, after visual check):** add `shrink-0` to the icon span at :32, and
  consider `xl:grid-cols-3 2xl:grid-cols-6` if 1280px looks cramped. QA could not verify
  visually (§5) — Lead's browser pass should confirm 1280/1440px.

### F9 — note · Query efficiency: 24 COUNTs + paged activity per request; sold-count index gap
- **Where:** `AdminDashboardService.java:48-95`; `IdentityAdminQueryService.java:71-78`;
  `LivestockListingService.java:392-400`; `db/changelog/changes/007-create-livestock-tables.yaml:181-183,210-211`.
- **Evidence (verified-by-reading):** per request the dashboard issues **24 aggregate
  COUNT queries** (identity 10 = total+active+3 roles+blocked+4 application counts;
  veterinary 4; pharmacy 4; livestock 6) plus the recent-activity paged query
  (content query + likely a count query from `Page` execution,
  `ModerationActionRepositoryAdapter.java:48-50`) ⇒ ~25–26 statements. There is **no
  N+1**: every count is a single framework `count(...)` projection, no entities are
  loaded, and the activity list is one bounded query. Pre-M06.1 baseline was 21 counts;
  the three new stats add exactly the three expected queries. Existing indexes cover
  `users.account_status` (003:94-97) and livestock `moderation_status`
  (007:210-211), but there is no index on `listing_status` alone (007:181-183 etc. are
  partial `APPROVED+ACTIVE` indexes), so the new `sold` count will typically seq-scan
  `livestock_listings` as that table grows.
- **Fix (none required for M06.1 — contract explicitly forbids a migration):** revisit
  when dashboard latency matters: collapse each module's counts into one conditional
  `GROUP BY` query, and/or add a partial index for sold listings in a future migration.
  Current scale makes this acceptable.

### F10 — minor (docs) · Contract file status/order cosmetics
- **Where:** `docs/audit/M06_1_API_CONTRACT.md:3` and `:16-23` vs `:89-90`.
- **Evidence (verified-by-reading):** :3 still reads *"NOT YET APPROVED — no
  implementation started"*, contradicting the approved Variant B context and the
  implemented state. Also the §1 JSON example lists `blocked` third (:19) while the
  normative field-order spec at :89-90 (and the implementation,
  `AdminDashboardDtos.java:22-31`) puts it last. JSON object order is not semantically
  significant to consumers, so this is cosmetic only.
- **Fix:** update :3 to "APPROVED (Variant B) — IMPLEMENTED 2026-12-07" and align the
  §1 example order with §4.3.

### F11 — minor (docs) · Secondary docs lag the new fields
- **Where:** `docs/API_DESIGN.md:640,654,657`;
  `docs/M06_1_ADMIN_DASHBOARD.md:14-19`;
  `docs/M06_1_FINAL_ACCEPTANCE_REPORT.md:18,26,32` (vs its own appended audit at :48-54).
- **Evidence (verified-by-reading):** `API_DESIGN.md` declares "M06.1 IMPLEMENTED" (:640)
  but its response shape still omits `users.active` and `livestock.approved/sold`
  (:654,657). `M06_1_ADMIN_DASHBOARD.md:14-19` likewise omits the new fields.
  `M06_1_FINAL_ACCEPTANCE_REPORT.md` §§2–4 (:18,26,32) still state the old shape and
  "No sold field exposed", directly contradicted by its final-audit addendum at :50-51.
  Code, TS types, and the contract itself are mutually consistent (§2) — only these
  prose docs lag.
- **Fix:** refresh the three shapes/limitations to include `users.active`,
  `livestock.approved`, `livestock.sold` and delete the stale "no sold" statements.

### F12 — note (pre-existing) · Identity api port exposes own domain enum
- **Where:** `backend/src/main/java/com/vetconnect/identity/api/IdentityAdminQueryPort.java:3,45`.
- **Evidence (verified-by-reading):** the port imports and exposes
  `identity.domain.ProviderApplicationStatus` in `countProviderApplicationsByStatus`.
  The dashboard does not use that method (it uses the port-owned
  `ProviderApplicationStats` record, `AdminDashboardService.java:87-95` — exactly as the
  port's own comment at :48-51 prescribes), and `ModularArchitectureTest.java:85-89`
  only forbids *other-module* domain access, so this own-module import keeps ArchUnit
  green. Pre-existing; not a M06.1 regression.
- **Fix (follow-up cleanup, optional):** deprecate/remove the domain-typed method or
  move it behind an identity-internal interface, mirroring the existing
  `ProviderApplicationStats` pattern.

## 5. Could not verify (QA constraints — for Lead's final verification)

1. **Test execution.** Gradle and npm were not run by QA (per instructions). All coverage
   claims in §3 are verified-by-reading of test code. Lead must run the full backend
   suite (incl. `AdminDashboardM06StatsIntegrationTest`, `AdminDashboardServiceTest`,
   `AdminDashboardIntegrationTest`, `ModularArchitectureTest`) and frontend
   typecheck/test/build.
2. **JPQL runtime behavior.** The `count(distinct u) … IN :roleNames` query
   (`SpringDataUserRepository.java:31-35`) is syntactically valid JPQL/Hibernate usage
   and is exercised against PostgreSQL by the M06 integration test, but QA did not
   execute it; parameter binding of an enum collection is the one runtime aspect only
   the Lead run can confirm.
3. **Browser rendering.** No browser/visual pass by QA: responsive breakpoints
   (F8), skeleton layout shift (F7), and general `/admin` appearance are static-review
   only. (Independent acceptance notes elsewhere also record browser QA as not verified.)
4. **Seed-DB reconciliation** (contract §6 expected values such as `users.active=26`,
   `livestock.approved=25`): QA performed no authenticated/DB checks (only the allowed
   unauthenticated GET), so numeric reconciliation against the dev seed remains for
   Lead — the counting *logic* itself is verified in §2/§3.

## 6. Recommendation to Lead

1. **No code blockers for M06.1.** Proceed to final verification: full Gradle suite,
   frontend typecheck/tests/build, browser check of `/admin` (1280px and 1440px),
   and seed reconciliation per contract §6.
2. Fix opportunistically before or right after merge: F1 (one-line fixture tweak),
   F2 (two assertions + one stub), F5/F6 (tiny a11y edits — coordinate Topbar ownership
   with the parallel session), F10/F11 (doc refreshes).
3. Working-tree hygiene (note, not an M06.1 finding): `git status` shows unrelated
   modified files outside the M06.1 set (e.g. devseed, veterinary controller/docs).
   Recommend partitioning commits so the M06.1 change is reviewable on its own; the
   scope verdict above covers only the M06.1-targeted files listed in §2–§3.
4. F3, F4, F8, F9, F12 are notes/follow-ups — none should gate M06.1 acceptance.
