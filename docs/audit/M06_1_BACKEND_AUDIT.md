# M06.1 Backend Audit — Admin Dashboard Statistics (Agent A, READ-ONLY)

Date of reading: **2026-12-07T14:18–14:19+05:00** (`git status` checked at read time).
Scope: backend dashboard aggregation only. No code was modified by this audit.

> **Parallel-work warning:** at read time the working tree already contained uncommitted
> changes from another session in exactly the audited files
> (`AdminDashboardService`, `IdentityAdminQueryPort`/`IdentityAdminQueryService`,
> `VeterinaryModerationPort`/`VeterinaryProfileService`,
> `PharmacyModerationPort`/`PharmacyBranchService`,
> `LivestockModerationPort`/`LivestockListingService`,
> `AdminVeterinaryController`, `VeterinaryApiIntegrationTest`,
> `frontend/.../AdminDashboardPage.tsx`, sidebar, docs) plus untracked
> `backend/src/test/java/com/vetconnect/integration/AdminDashboardIntegrationTest.java`,
> `frontend/src/pages/admin-dashboard/AdminDashboardPage.test.tsx`, `docs/audit/`.
> All line references below describe the content **actually read at the timestamp above**;
> a parallel session may shift lines — the Lead Agent should re-freeze the baseline
> (commit/stash decision) before implementing against this audit.

---

## 1. What already exists (exact DTO fields + file:line)

Entry point: `GET /api/v1/admin/dashboard`
(`backend/src/main/java/com/vetconnect/moderation/infrastructure/web/AdminDashboardController.java:15,25-28`)
→ `AdminDashboardService.getDashboard()`
(`backend/src/main/java/com/vetconnect/moderation/application/AdminDashboardService.java:46-112`)
→ `AdminDashboardDtos.AdminDashboardResponse`
(`backend/src/main/java/com/vetconnect/moderation/application/dto/AdminDashboardDtos.java:13-71`).

Top-level response fields (`AdminDashboardDtos.java:13-20`):
`users`, `veterinary`, `pharmacy`, `livestock`, `providerApplications`, `recentActivity`.

| Required stat (M06.1) | Exists? | Exact JSON/DTO field | Computation source (file:line) |
|---|---|---|---|
| Users: total | ✅ | `users.total` (`AdminDashboardDtos.java:23`) | `identityAdminQueryPort.countTotalUsers()` → `UserRepository.countAll()` (`IdentityAdminQueryService.java:32-34`) → Spring Data `count()` (`UserRepositoryAdapter.java:51-53`) |
| Users: active | ❌ **MISSING** | — (there is `users.blocked` only) | Only blocked is counted: `countBlockedUsers()` → `countByAccountStatus(BLOCKED)` (`IdentityAdminQueryService.java:46-48`, `SpringDataUserRepository.java:26-27`). `AccountStatus` = `{ACTIVE, BLOCKED}` only (`identity/domain/AccountStatus.java:6-9`), but no port/repo call counts `ACTIVE` for the dashboard. |
| Users: blocked | ✅ | `users.blocked` (`AdminDashboardDtos.java:27`) | see above |
| Users: total providers | ⚠️ exists under different name/semantics | `users.providerRole` (`AdminDashboardDtos.java:25`) | `countUsersWithRole(PROVIDER)` → `countByRoleName` JOIN roles (`IdentityAdminQueryService.java:37-43`, `SpringDataUserRepository.java:23-24`). This is **users holding the PROVIDER role**, not approved provider profiles/applications. Extra fields also present: `users.userRole`, `users.adminRole` (`AdminDashboardDtos.java:24,26`), not in the M06.1 list. |
| Pending provider applications | ✅ | `providerApplications.pending` (`AdminDashboardDtos.java:51-56`) | `identityAdminQueryPort.providerApplicationStats()` (`AdminDashboardService.java:84-92`) → `countAll()` + `countByStatus(PENDING/APPROVED/REJECTED)` (`IdentityAdminQueryService.java:61-67`). Section also has `total`, `approved`, `rejected` — note it is a **separate top-level section**, not under `users`. |
| Veterinary: total / approved / pending / rejected | ✅ all four, exact names | `veterinary.total`, `.pending`, `.approved`, `.rejected` (`AdminDashboardDtos.java:30-35`) | `VeterinaryModerationPort.moderationStats()` record `(total,pending,approved,rejected)` (`veterinary/api/VeterinaryModerationPort.java:43-47`) → `countTotal()` + `countByApprovalStatus(PENDING/APPROVED/REJECTED)` (`VeterinaryProfileService.java:212-218`) |
| Pharmacy: total / approved / pending / rejected | ✅ all four, exact names | `pharmacy.total`, `.pending`, `.approved`, `.rejected` (`AdminDashboardDtos.java:37-42`) | `PharmacyModerationPort.moderationStats()` (`pharmacy/api/PharmacyModerationPort.java:46-50`) → same pattern (`PharmacyBranchService.java:231-237`) |
| Livestock: total | ✅ | `livestock.total` (`AdminDashboardDtos.java:45`) | `LivestockModerationPort.moderationStats()` (`livestock/api/LivestockModerationPort.java:38-42`) → `countTotal()` (`LivestockListingService.java:392-398`) |
| Livestock: pending | ⚠️ exists, misnamed | `livestock.pendingModeration` (`AdminDashboardDtos.java:46`); port field is `pendingReview` (`LivestockModerationPort.java:38`) | `countByModerationStatus(PENDING)` (`LivestockListingService.java:395`). Semantically = moderation-pending, so the *value* is correct; only the name differs from required `pending`. |
| Livestock: approved | ❌ **MISSING** | — (there is `livestock.active`, which is **not** approved — see §2) | No field in `LivestockModerationPort.ModerationStats` (`LivestockModerationPort.java:38`) nor in `AdminDashboardDtos.LivestockStats` (`AdminDashboardDtos.java:44-49`). |
| Livestock: rejected | ✅ | `livestock.rejected` (`AdminDashboardDtos.java:48`) | `countByModerationStatus(REJECTED)` (`LivestockListingService.java:397`) |
| Livestock: sold | ❌ **MISSING** | — | No `sold` field anywhere in the dashboard port/DTO. Computation method already exists in the livestock module (see §2). |
| Livestock: active (extra, not required as such) | ✅ but different meaning | `livestock.active` (`AdminDashboardDtos.java:47`) | `countByListingStatus(ACTIVE)` (`LivestockListingService.java:396`) — **listing** status, independent of moderation status. |
| Recent activity | ✅ | `recentActivity.limit` (int) + `recentActivity.actions[]` (`AdminDashboardDtos.java:58-61`); each action: `id`, `targetType`, `targetId`, `actionType`, `reason`, `moderatorId`, `createdAt` (`AdminDashboardDtos.java:63-71`) | Own-module `ModerationActionRepository.findRecent(10)` (`AdminDashboardService.java:24,95`) mapped field-by-field in `toSummary()` (`AdminDashboardService.java:114-124`). Details in §7. |

Frontend mirror (for naming coordination, not audited in depth):
`frontend/src/entities/dashboard/model.ts:5-63` has identical field names,
and calls `GET /admin/dashboard` (`frontend/src/entities/dashboard/api.ts:11-13`).

**Doc drift note:** `docs/M06_ADMIN_MANAGEMENT_PLAN.md:349-360` proposed a *different*
contract (`/api/v1/admin/moderation/dashboard`, `users{total,active,blocked,providers,admins}`,
`livestock{total,pending,approved,rejected}`, `pendingTotal`, `recentActions` latest 5).
The implemented contract diverges from that plan in path and names. `docs/API_DESIGN.md:600-607`
still says the Moderation module/`moderation_actions` “does not exist”, and
`docs/ARCHITECTURE.md:51,58,64` lists the ports without the newer `moderationStats()` methods —
all three docs are stale relative to the code read.

---

## 2. Missing / misnamed stats — smallest contract change per gap

| # | Gap | Smallest change (DTO + port + computation) | Exists today or add? | Soft-delete semantics |
|---|---|---|---|---|
| G1 | **Users `active` missing.** No `activeUsers`/accounts-active field anywhere. | 1) Add `long active` to `AdminDashboardDtos.UserStats` (after `total`). 2) Add `long countActiveUsers()` (or generic `countUsersByAccountStatus(...)`) to `IdentityAdminQueryPort` — the port today exposes only `countBlockedUsers()` (`IdentityAdminQueryPort.java:26`). 3) Implement in `IdentityAdminQueryService` as `userRepository.countByAccountStatus(AccountStatus.ACTIVE)`. 4) Wire it in `AdminDashboardService` next to `countBlockedUsers()` (`AdminDashboardService.java:53`). Alternative `active = total - blocked` is arithmetically valid only because `AccountStatus` has exactly 2 values; direct count is preferred (future statuses, clarity). | Repo method **exists**: `UserRepository.countByAccountStatus` (`identity/domain/UserRepository.java:27`) + `SpringDataUserRepository.java:26-27`. Only the api-port method + DTO field need adding. No repo/migration change. | `users` has **no** `deleted_at` (no such column in `identity/domain/*`; `count()` counts all rows). So “active” = all `account_status='ACTIVE'` rows; nothing to exclude. Must be documented so nobody expects soft-delete filtering here. |
| G2 | **Livestock `approved` missing.** `livestock.active` ≠ approved (see below). | 1) Add `long approved` to `LivestockModerationPort.ModerationStats` record (`LivestockModerationPort.java:38`) and to `AdminDashboardDtos.LivestockStats` (`AdminDashboardDtos.java:44-49`). 2) In `LivestockListingService.moderationStats()` add `listingRepository.countByModerationStatus(ApprovalStatus.APPROVED)` (`LivestockListingService.java:392-398`). 3) Map it in `AdminDashboardService.java:76-81`. | Repo method **exists**: `LivestockListingRepository.countByModerationStatus` (`livestock/domain/LivestockListingRepository.java:50`) + `SpringDataLivestockListingRepository.java:45-46`. Only port-record + DTO fields need adding. | Query already filters `deletedAt IS NULL` (`SpringDataLivestockListingRepository.java:45`) → approved correctly excludes soft-deleted. |
| G3 | **Livestock `sold` missing.** | Same pattern as G2: add `long sold` to port record + DTO; compute via `listingRepository.countByListingStatus(LivestockListingStatus.SOLD)` in `moderationStats()`. | Repo method **exists**: `countByListingStatus` (`LivestockListingRepository.java:52`, `SpringDataLivestockListingRepository.java:48-49`); already used for owner stats (`LivestockListingRepositoryAdapter.java:73`, `LivestockOwnerStats(total,active,pending,sold,rejected)` at `livestock/domain/LivestockOwnerStats.java:9-15`). No new repo method. | Same `deletedAt IS NULL` filter (`...Repository.java:48`) → sold excludes soft-deleted. Note overlap: a sold listing is normally also `APPROVED` moderation — the two breakdowns (moderation vs listing status) are independent axes, document that `sold` is not part of the moderation breakdown sum. |
| G4 | **Livestock `pending` misnamed** as `pendingModeration` (DTO) / `pendingReview` (port record). Value is correct (moderation `PENDING`). | Decision needed (Lead): **(a)** keep name, document equivalence; **(b)** additive alias `pending` duplicating the same value (confusing, two fields one meaning); **(c)** rename (breaking: frontend `model.ts:38`, page, tests). Smallest safe = (a) now, rename only in a coordinated breaking change. | n/a (value exists) | `countByModerationStatus(PENDING)` excludes deleted (`SpringDataLivestockListingRepository.java:45`). |
| G5 | **`livestock.active` semantics trap.** `active` = `listingStatus=ACTIVE` **regardless of moderation status** (`LivestockListingService.java:396`, documented `LivestockModerationPort.java:35`). Therefore `pendingModeration + active + rejected` can exceed `total`, and `active` includes PENDING+ACTIVE and REJECTED+ACTIVE rows. The untracked integration test proves this: fixtures `APPROVED+SOLD` is excluded from active (`AdminDashboardIntegrationTest.java:78-82,121,277`). | No computation change if kept; **contract documentation must state** `active` is owner lifecycle, not “approved & publicly visible”. If M06.1 intends `active` = publicly sellable, the definition must change to `moderationStatus=APPROVED AND listingStatus=ACTIVE AND NOT ownerBlocked` — that would be a *new* query (no existing repo method computes exactly that count; public-search spec exists in `LivestockListingRepositoryAdapter.java:98-101` but no count method). Lead must pick the definition before implementation. | Current computation exists; “publicly visible approved+active” count would need a new repo query. | Current `countByListingStatus` filters `deletedAt IS NULL` but **not** `is_owner_blocked` — blocked owners’ ACTIVE listings still count. Document or redefine per decision above. |
| G6 | **Users “total providers” naming.** Required name (`providers`?) vs implemented `providerRole`. Value = users with PROVIDER role. | If Lead wants the literal required name: add/rename field. Additive option: keep `providerRole`, document it *is* “total providers (by role)”. Renaming is breaking for frontend (`model.ts:17`). Also ambiguous alternative interpretation — “total providers” could mean approved vet+pharmacy providers — that interpretation would need new computations and is **not** what `providerRole` measures. Lead must define. | Value exists (`countUsersWithRole(PROVIDER)`). | Role count joins `user_roles` (`SpringDataUserRepository.java:23-24`); users have no soft-delete, so all role holders count (including blocked providers — note: role count ignores `account_status`). |
| G7 | **`pendingTotal` (from M06 plan §7.1) missing** — not in M06.1 required list given to this audit, listed here because the plan proposed it. | Either compute client-side (sum of pendings + `providerApplications.pending`) or backend adds `pendingTotal` = vet.pending + pharmacy.pending + livestock.pendingModeration (+ providerApplications.pending? — definition needed). Not required by the M06.1 list in the task; flag for Lead decision, do not assume. | All inputs exist. | n/a |

**Soft-delete consistency summary (all count paths):**

- Veterinary: `countTotal`/`countByApprovalStatus` both `WHERE deletedAt IS NULL`
  (`SpringDataVeterinaryProfileRepository.java:20-24`) ✅ consistent.
- Pharmacy: same pattern (`SpringDataPharmacyBranchRepository.java:21-25`) ✅.
- Livestock: total / by-moderation / by-listing all `deletedAt IS NULL`
  (`SpringDataLivestockListingRepository.java:42-49`) ✅. (Docs: `docs/DATABASE_DESIGN.md:342`
  — `deleted_at` on all three tables.)
- Identity users & provider applications: **no `deleted_at` column at all** — plain
  `count()`/`countByStatus` (`SpringDataUserRepository.java:21`, `SpringDataProviderApplicationRepository.java:23-25`).
  Consistent within Identity, but semantically different from the other modules: there is
  simply no soft-delete concept for users/applications to exclude. MVP has no user deletion
  (`docs/DATABASE_DESIGN.md:361`).
- Moderation actions: append-only, no delete path, no `deleted_at` — recent activity always
  includes rows whose targets were later soft-deleted (by design; `target_id` is logical).

No gap above requires a Liquibase migration or a new column/index.

---

## 3. Module boundaries — does `AdminDashboardService` respect them?

**Yes, as read.** Imports of `AdminDashboardService.java:3-12` are only:

- cross-module **api ports**: `identity.api.IdentityAdminQueryPort` (+ its nested `RoleName`,
  `ProviderApplicationStats`), `veterinary.api.VeterinaryModerationPort`,
  `pharmacy.api.PharmacyModerationPort`, `livestock.api.LivestockModerationPort`;
- **own** module: `moderation.application.dto.AdminDashboardDtos`,
  `moderation.domain.ModerationAction`, `moderation.domain.ModerationActionRepository`;
- Spring/`java.util` only.

No foreign `.domain`, `.application`, or `.infrastructure` type is imported; no foreign
repository is injected. `AdminDashboardDtos` itself imports only shared audit enums
(`shared.audit.AdminAuditAction/AdminAuditTargetType`, `AdminDashboardDtos.java:3-4`) —
allowed (“shared” kernel, `docs/ARCHITECTURE.md:71-77,120-124`).
The service class Javadoc states the same rule (`AdminDashboardService.java:14-19`).

Enforced by ArchUnit (`backend/src/test/java/com/vetconnect/architecture/ModularArchitectureTest.java`):

- `application_must_not_depend_on_infrastructure_or_presentation` (lines 41-49) — would catch
  `..application..` → `..infrastructure..`/`..web..` (this is the rule the previously-broken
  direct-repository-injection version violated; see `docs/audit/BACKEND_AUDIT.md:27,31`,
  `docs/PROJECT_READINESS_AUDIT.md:239,274,280` — history noted, current code read is compliant).
- `modules_must_only_communicate_through_api_contracts_and_never_access_other_repositories`
  (lines 71-107) — per-module ban on other modules’ `domain/application/infrastructure`
  packages **and** on any foreign class whose simple name ends with `Repository`.
- `no_circular_module_dependencies` (lines 64-69) and `shared_must_not_depend_on_business_modules`
  (lines 51-62) — supporting rules.

Design basis: `docs/ARCHITECTURE.md:10` (“never by injecting or querying another module’s JPA
repositories”), `:129-131` (contract-only imports, ArchUnit enforcement), boundary diagram `:111-114`.

Minor caveat (not a dashboard violation): the api port file `IdentityAdminQueryPort.java:3`
imports `identity.domain.ProviderApplicationStatus` for its older
`countProviderApplicationsByStatus(...)` method (line 36) — a domain enum leaking through an
api contract. The dashboard avoids it by using the aggregate `providerApplicationStats()`
record (lines 43-47, whose Javadoc explicitly says it exists so cross-module callers need no
domain enum). Any new Identity port method for G1 should follow the aggregate/no-domain-enum
pattern rather than exposing `AccountStatus`.

---

## 4. Query efficiency

Per `getDashboard()` request (`AdminDashboardService.java:46-112`), counting each repository
call through the ports:

| Step | Port calls | DB queries underneath |
|---|---|---|
| Identity users: `countTotalUsers` + 3× `countUsersWithRole` + `countBlockedUsers` (`:49-53`) | 5 | 5 (`count()` , 3× role JOIN count at `SpringDataUserRepository.java:23-24`, 1× status count) |
| Identity provider applications: `providerApplicationStats()` (`:85`) | 1 | 4 (`countAll` + 3× `countByStatus`, `IdentityAdminQueryService.java:62-66`) |
| Veterinary `moderationStats()` (`:57`) | 1 | 4 (`countTotal` + 3× `countByApprovalStatus`) |
| Pharmacy `moderationStats()` (`:66`) | 1 | 4 |
| Livestock `moderationStats()` (`:75`) | 1 | 4 |
| Recent activity `findRecent(10)` (`:95`) | 1 | 1 content query **+ likely 1 count query** — adapter calls `repository.findAll(PageRequest.of(0,limit,sort))` and discards the page total (`ModerationActionRepositoryAdapter.java:45-51`); Spring Data `Page` execution normally issues a count query too. |
| **Total** | **10 port/repo invocations** | **≈ 21–22 SQL queries** |

Findings:

- **No N+1 over rows.** All counts are SQL `COUNT` aggregates; `toSummary()` mapping
  (`AdminDashboardService.java:96-98,114-124`) is in-memory over the ≤10 fetched rows.
  No per-item queries, no lazy-loading loops (the service is `@Transactional(readOnly=true)`,
  `AdminDashboardService.java:21`).
- **No unbounded loads.** Recent activity is hard-capped at 10 server-side
  (`RECENT_ACTIVITY_LIMIT`, `:24`); counts never load entities. There is no client
  parameter that can raise the limit.
- **Repeated/redundant counts — the real inefficiency:** every module does
  `1 total + N status counts` as separate `COUNT(…)` scans (4 per module × 4 modules,
  plus 3 separate role-count JOINs and 4 provider-application counts in Identity).
  A single `GROUP BY status` query per module (plus one grouped role query) would cut
  ≈21 queries to ≈5–6. Acceptable for MVP dashboard traffic with the existing partial
  indexes (`docs/DATABASE_DESIGN.md:296-301,327-331,343` — moderation-status indexes
  `WHERE deleted_at IS NULL`), but worth noting if the dashboard is polled/refreshed frequently.
  There is no caching.
- **`countPendingReview()` page-fetch pattern (not on the dashboard path):**
  Veterinary (`VeterinaryProfileService.java:206-208`) and Pharmacy
  (`PharmacyBranchService.java:225-227`) implement it as
  `findForModeration(PENDING, 0, 1).totalElements()` — a page content+count query just to
  read the count. The dashboard does **not** call it (it uses `moderationStats()`), so this
  does not affect dashboard cost today; flag it so nobody “optimizes” the dashboard by
  switching to `countPendingReview()`. Livestock’s version is a proper count
  (`LivestockListingRepositoryAdapter.java:160-164`).
- **Snapshot consistency:** under default READ COMMITTED, each of the ≈21 statements sees
  its own snapshot, so under concurrent writes `total` may briefly disagree with
  `pending+approved+rejected`. Inherent to the current multi-query design; a future
  GROUP BY-per-module design would reduce (not eliminate) the window.

---

## 5. Can existing ports cover all stats? New port methods / migration needed?

**Almost — with two small, additive port changes; no migration, no new module dependency.**

- G1 (users active): needs **one new method** on `IdentityAdminQueryPort`
  (e.g. `countActiveUsers()`), implemented via the already-existing
  `UserRepository.countByAccountStatus(ACTIVE)`. The port cannot cover it today
  (`total − blocked` derivation is possible client-side in the service, but direct count is cleaner).
- G2/G3 (livestock approved/sold): need `approved` + `sold` added to the
  `LivestockModerationPort.ModerationStats` **record** and computed from already-existing
  repository methods. No new port *interface*, no new repository query.
- G4/G6 (naming): documentation or coordinated rename only.
- Everything else (vet/pharmacy/provider applications/recent activity) is already covered.

Record-side impact: adding components to `LivestockModerationPort.ModerationStats` changes its
canonical constructor. Production usages at read time: only
`LivestockListingService.java:393` (construction) and `AdminDashboardService.java:75-81`
(consumption) — plus any test fakes/mocks constructing the record (none found in
`backend/src/test` for the port records; module service tests fake the *domain repositories*,
e.g. `LivestockListingServiceTest.java:377-395`). JSON-wise, adding `approved`/`sold`/`active`
fields is additive and backward-compatible for clients.

**Migration/dependency expectation: none needed** — confirmed. No schema change, no new
cross-module dependency; the dependency graph stays Moderation → `*.api` ports only.

(For completeness: the older granular Identity port methods
`countTotalProviderApplications()` / `countProviderApplicationsByStatus(...)`
(`IdentityAdminQueryPort.java:31-36`) are **not** used by the dashboard — it uses the single
aggregate `providerApplicationStats()`. Keep or deprecate them separately; not a dashboard issue.)

---

## 6. Security — who can call `GET /api/v1/admin/dashboard`, where enforced

**ADMIN role only, enforced at two independent layers (defense in depth):**

1. **URL level:** `SecurityConfig.java:79` —
   `.requestMatchers("/api/v1/admin/**").hasRole("ADMIN")`, with method security enabled
   (`@EnableMethodSecurity`, `SecurityConfig.java:37`) and stateless JWT bearer auth
   (`:50-51,82-85` — contributed JWT filter re-reads roles/account state per request).
2. **Method level:** class-level `@PreAuthorize("hasRole('ADMIN')")` on the controller
   (`AdminDashboardController.java:16`), mapping `@RequestMapping("/api/v1/admin/dashboard")`
   + `@GetMapping` (`:15,25`).

Consequences (by the shared entry-point/access-denied handlers wired at
`SecurityConfig.java:55-57`): unauthenticated → `401`; authenticated non-ADMIN
(USER/PROVIDER) → `403`; ADMIN → `200` with `ApiResponse<T>` envelope
(`AdminDashboardController.java:26-28`). This matches the M06 plan’s S1 requirement
(`docs/M06_ADMIN_MANAGEMENT_PLAN.md:185`: URL rule **and** `@PreAuthorize` on every admin controller).

The untracked integration test exercises guest→401 and plain-USER→403 (see §8); a PROVIDER-role
403 case is the only obvious authorization case not yet covered.

---

## 7. Recent activity — source, limit, leakage, timestamp

- **Source table:** `moderation_actions` (append-only audit, `docs/DATABASE_DESIGN.md:359-373`),
  written by `ModerationAuditService implements AdminAuditPort`
  (`moderation/application/ModerationAuditService.java:24,34-54`, `Propagation.MANDATORY` —
  same transaction as the moderated operation; `shared/audit/AdminAuditPort.java:9-17` is
  write-only, `record(...)` only, so the dashboard cannot and does not read through it).
- **Read path:** the dashboard service uses its **own module’s** domain repository directly:
  `moderationActionRepository.findRecent(RECENT_ACTIVITY_LIMIT)` with limit = **10, a compile-time
  constant** (`AdminDashboardService.java:24,95-102`). The response echoes it as
  `recentActivity.limit`. There is **no pagination/limit request parameter** — the client cannot
  change it; “limited” is satisfied by the fixed cap.
  (A second read path exists but is unused by the dashboard:
  `ModerationActionQueryService.findRecent(limit)` clamps 1..50,
  `ModerationActionQueryService.java:19,32-35` — duplication worth knowing about, harmless.)
- **Ordering:** `createdAt DESC, id DESC` (`ModerationActionRepositoryAdapter.java:46-47`) —
  newest first, deterministic tiebreak. The adapter fetches a `PageRequest(0, limit)`
  (`:48-50`) — bounded, no unbounded load.
- **Fields exposed** (`toSummary`, `AdminDashboardService.java:114-124`):
  `id`, `targetType` (`AdminAuditTargetType`: VETERINARIAN_PROFILE / PHARMACY_PROFILE /
  LIVESTOCK_LISTING / USER / PROVIDER_APPLICATION), `targetId`, `actionType`
  (`AdminAuditAction`: APPROVE / REJECT / BLOCK_USER / UNBLOCK_USER),
  `reason` (nullable for APPROVE/UNBLOCK_USER — domain requires ≥3 chars only for
  REJECT/BLOCK_USER, `ModerationAction.java:33-41`), `moderatorId` (UUID only — no name/phone/PII),
  `createdAt`.
- **No metadata / secret leakage:** the domain object and JPA entity *do* carry `metadata`
  (`ModerationAction.java:20`; `ModerationActionJpaEntity.java:49-54`, jsonb), loaded by the
  adapter’s rehydrate (`ModerationActionRepositoryAdapter.java:66-76`), but `toSummary`
  deliberately maps only the seven fields above — **`metadata` never enters the DTO**
  (`AdminDashboardDtos.java:63-71` has no metadata component). Second line of defense at write
  time: `AuditMetadata` allowlist (only `previousStatus`, `newStatus`, `roles`, `applicationId`;
  values ≤500 chars, pattern-checked, fragments like password/token/bearer rejected —
  `AuditMetadata.java:20-36,50-78`). Conclusion: response cannot leak audit metadata or secrets
  through this endpoint as written.
- **Timestamp type/timezone:** `java.time.Instant` end-to-end (DTO `AdminDashboardDtos.java:70`;
  set via `Instant.now()` in `ModerationAuditService.java:47`; JPA `Instant` column
  `ModerationActionJpaEntity.java:53-54`; Hibernate `jdbc.time_zone: UTC`,
  `backend/src/main/resources/application.yml:25`). JSON serialization is Spring/Jackson’s
  default ISO-8601 Instant format (no custom Jackson/timezone config found under
  `shared/`); clients receive UTC-offset timestamps (e.g. `…Z`) and must convert for display.

---

## 8. Existing dashboard tests — coverage and gaps vs M06.1

**Backend unit tests for the dashboard: none.** No `AdminDashboardServiceTest` exists
(the `moderation` test tree contains only `ModerationAuditServiceTest`,
`ModerationActionDomainTest`, `AuditMetadataTest`). Likewise, **no unit test asserts**
`moderationStats()` (vet/pharmacy/livestock) or `providerApplicationStats()` (identity) —
the module service tests only fake the domain-repository count methods
(`VeterinaryProfileServiceTest.java:472-482`, `PharmacyBranchServiceTest.java:515-525`,
`LivestockListingServiceTest.java:377-395`) and test the unrelated `countPendingReview()`
(`VeterinaryProfileServiceTest.java:320`, `PharmacyBranchServiceTest.java:302`,
`LivestockListingServiceTest.java:144`). Field-wiring order in the positional record
constructors is therefore currently verified **only** by integration test.

**Untracked integration test** (read-only; `backend/src/test/java/com/vetconnect/integration/AdminDashboardIntegrationTest.java`,
321 lines, 4 tests) — uses real PostgreSQL via `AbstractPostgresIntegrationTest` and
delta-against-baseline assertions because the shared container accumulates rows (`:20-26`):

| Test | Covers |
|---|---|
| `rejectsGuest` (`:39-43`) | unauthenticated → 401 |
| `rejectsNonAdmin` (`:46-59`) | registered plain USER → 403 |
| `returnsRealCountsGroupedByModuleAndStatus` (`:62-128`) | real-count deltas for: users `total/adminRole/providerRole/blocked`; veterinary all 4 fields; pharmacy all 4; livestock `total/pendingModeration/active/rejected` (fixtures include `APPROVED+SOLD` to pin `active` = listing-status semantics, `:78-82`); providerApplications all 4. Baseline SQL mirrors production soft-delete filters (`:261-283`). |
| `recentActivityIsNewestFirstAndLimitedToTen` (`:131-177`) | inserts 11 `moderation_actions` rows via JDBC; asserts size 10, `limit=10`, newest-first by id, first row `targetType=USER`, `actionType=BLOCK_USER`. |

**Missing vs M06.1 (test list gaps):**

1. **No unit test** for `AdminDashboardService` mapping (mock ports → assert every DTO field,
   record-argument order, recent-activity mapping incl. `reason`/`moderatorId`/`createdAt`/
   `targetId`, and empty-action-list case). Fast and cheap; highest-value addition before
   extending records (G2/G3 change constructor order risk).
2. **Users `active`** — no fixture/assertion (blocked users are not inserted either; `blocked`
   is only asserted unchanged, `:104-107`). Add ACTIVE+BLOCKED delta assertions with G1.
3. **Livestock `approved`/`sold`** — no fields to assert yet; the `APPROVED+SOLD` fixture
   (`:82`) already exists and can be reused to assert `approved` +1 and `sold` +1 with G2/G3.
4. **Soft-delete exclusion not actually proven:** fixtures are all non-deleted, so deltas
   cannot distinguish “excludes deleted” from “includes deleted”. Add soft-deleted
   vet/pharmacy/livestock rows and assert zero delta.
5. **PROVIDER-role 403 case** missing (only plain USER tested) — add for completeness with §6.
6. **Recent-activity field completeness:** only `id/targetType/actionType` asserted;
   `reason`, `moderatorId`, `targetId`, `createdAt` presence/format unasserted; no assertion
   that `metadata` is **absent** from the JSON (fixture metadata is `'{}'`, `:142` — a
   metadata-bearing fixture + absence assertion would lock in §7’s no-leak property);
   no empty-history case (hard on the shared DB — cover via unit test #1 instead).
7. **Consistency invariants** unasserted: vet/pharmacy/providerApplications
   `total == pending+approved+rejected`; livestock overlap semantics documented by test
   (the one place `active` overlap *is* currently pinned is `:119-122`).

Note: the untracked test file is owned by the parallel session — this audit did not modify it;
the Lead Agent should treat its current assertions as the de-facto contract for
`livestock.active`/`pendingModeration` names unless a rename is explicitly decided.

Frontend dashboard tests exist separately (untracked
`frontend/src/pages/admin-dashboard/AdminDashboardPage.test.tsx`) — outside this backend
audit’s scope.

---

## 9. Risks / notes for the Lead Agent contract decision

1. **Freeze the baseline first.** The audited ports/services/DTO-consuming code and the
   integration test are uncommitted/untracked from a parallel session (§header). Landing
   G1–G3 against a moving baseline risks constructor-order mix-ups in positional records.
   Decide commit/stash ownership, then implement.
2. **Decide definitions before names:**
   - `users.active` := `account_status='ACTIVE'` (G1) — unambiguous.
   - “Total providers” := PROVIDER-role holders (`providerRole`, G6) vs approved providers —
     pick one and write it into the contract; current code implements the role meaning.
   - `livestock.active` := listing-status ACTIVE regardless of moderation/blocked-owner
     (G5) vs publicly-visible APPROVED+ACTIVE. Current code + untracked test pin the former.
     Also decide whether `is_owner_blocked` should affect dashboard counts at all
     (today: no module’s dashboard counts filter on it — totals include blocked owners’ content).
3. **Naming:** required `pending` vs implemented `pendingModeration`/`pendingReview` (G4) and
   `providers` vs `providerRole` (G6). Recommendation: additive changes only
   (add `users.active`, `livestock.approved`, `livestock.sold`; keep existing names/semantics,
   document equivalences). Any rename is a coordinated backend+frontend breaking change
   (`frontend/src/entities/dashboard/model.ts`, page, both test suites).
4. **Keep the implemented URL** `/api/v1/admin/dashboard` (frontend already calls it) rather
   than the M06 plan’s `/api/v1/admin/moderation/dashboard`; update the plan/API_DESIGN/
   ARCHITECTURE docs to match reality instead (§1 doc-drift note). If `pendingTotal` from the
   plan is still wanted, it needs an explicit definition (include provider applications or not, G7).
5. **Recent activity contract is already compliant** with M06.1 (fixed limit 10, newest-first,
   no metadata leak, `Instant` UTC). Only open choices: keep fixed limit vs expose a clamped
   `limit` parameter (would reuse `ModerationActionQueryService`’s 1..50 clamp), and whether
   `moderatorId`-only is sufficient UI-wise (no moderator name is exposed anywhere today).
6. **Performance is acceptable but quadratic in modules:** ≈21–22 count queries per load (§4).
   If dashboard polling/refresh is introduced on the frontend, revisit GROUP BY aggregation
   and/or short-lived caching then — not required for M06.1 correctness. Do not switch to
   `countPendingReview()`; its vet/pharmacy implementations fetch a page to count.
7. **No migration, no new dependency** is needed for the full M06.1 list (§5) — the only
   backend changes are: 1 new Identity port method, 2 new fields on the livestock port record,
   3 new DTO fields total, 2 implementation wirings, plus tests. Effort is small; the risk is
   purely contract-definition drift (items 2–4), not implementation feasibility.
