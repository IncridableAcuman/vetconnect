# M06.1 Frontend Audit — Admin Dashboard Statistics (Agent B, read-only)

- Project: `/home/izzatbek/Desktop/vetconnect`
- Date / observation window: **2026-12-07, 14:18:10–14:18:53 +05:00** (`Asia/Tashkent`-style offset shown by `date -Iseconds`).
- Scope read: `AdminLayout/AdminSidebar/AdminTopbar`, `AdminDashboardPage.tsx`, untracked `AdminDashboardPage.test.tsx`, `entities/dashboard/{api,model,index}.ts`, `AppRouter.tsx`, `AdminRoutes.test.tsx`, `app/dashboard.test.tsx`, `shared/ui/loading.tsx`, `shared/api/apiClient.ts` (`apiGet`), Tailwind/font config, `package.json`.
- Working-tree state observed (unchanged during this audit): `AdminDashboardPage.tsx`, `AdminSidebar.tsx`, `AdminRoutes.test.tsx` modified — specifically the **Settings nav/module link removed** (diff: Settings icon + `/admin/settings` entry removed from sidebar `ITEMS` and dashboard `MODULES`; `/admin/settings` expectation removed from `AdminRoutes.test.tsx:119-125`). `AdminDashboardPage.test.tsx` untracked (mtime 14:13, page 14:11). No file changed between first read and final `git status` check at 14:18:53. This audit did **not** modify any of those files (only this file was created).

## Verdict (short)

Dashboard already renders **real API data** (no hardcoded/mock numbers, no charts) with loading skeleton, error+retry, and an empty activity state. Against M06.1 it is **85% there**: veterinary/pharmacy are complete; platform overview and livestock have name/semantic gaps — **`users.active` missing, `livestock.approved` missing (only `active`), `livestock.sold` missing, “total providers” only implicit via `providerRole`**. Heading hierarchy has a real defect (two `<h1>`). No backend-field addition is assumed yet (parallel backend working tree still exposes the same field names — only ports/refactors seen).

---

## 1. How the current dashboard works end-to-end

### Routing / shell
- `frontend/src/app/router/AppRouter.tsx:174-175` — `/admin` is lazy-loaded (`:3`), wrapped in `<RequireAuth roles={['ADMIN']}>` + `<AdminLayout/>`, with a `Suspense` fallback `Yuklanmoqda...`. Direct `/admin/settings` route still exists (`:180`); only the nav/module links to it were removed in the working tree.
- `frontend/src/widgets/admin-layout/ui/AdminLayout.tsx`
  - Skip-link to `#admin-main` (`:39-44`, visible on focus), persistent shell `h-[100dvh]` with `<main>` as sole scroll container (`:72-79`), max width `1560px`, `px-4 sm:px-6 lg:px-8`.
  - Sidebar drawer for `<lg`: `role="dialog" aria-modal="true" aria-label="Admin navigatsiyasi"` (`:48-53`), backdrop click + `Escape` close + body scroll-lock (`:23-35`), auto-close on route change (`:19-21`).
  - Desktop sidebar collapsible (`collapsed` state `:15`, `:46`); drawer variant forced uncollapsed (`:61-65`).
- `AdminSidebar.tsx:13-19` — `ITEMS` = Overview(`/admin`), Users, Veterinarians, Pharmacies, Livestock (no Settings, current tree). Active item via `NavLink` (`bg-mint text-primary`, `:73-81`); collapsed mode shows icon + `sr-only` label + `title` (`:71-93`).
- `AdminTopbar.tsx:20` — global `<header>` contains **`<h1>Admin Dashboard</h1>` on every admin page** (see §5 duplicate-h1 problem). Account menu: `aria-expanded`/`aria-haspopup` (`:26-27`), Logout button (`:37-47`).

### Data fetching (React Query)
- `AdminDashboardPage.tsx:142-146`:
  ```ts
  useQuery<AdminDashboardResponse, Error>({
    queryKey: ['admin-dashboard'],
    queryFn: dashboardApi.getDashboard,
    retry: 1,
  })
  ```
  Same key/fn in `AdminUsersPage.tsx:33-40` (shared cache across admin pages — good, no duplicate request semantics to fix here).
- `entities/dashboard/api.ts:11-14` — `apiGet<AdminDashboardResponse>('/admin/dashboard')`; comment notes base already ends `/api/v1`. `apiGet` (`shared/api/apiClient.ts:241-246`) delegates to `request()` which unwraps the envelope `.data` (`:233-238`) and handles 401-refresh.
- `entities/dashboard/index.ts:1-2` — barrel re-exports `model` + `api`.

### Rendering sections (success path, `AdminDashboardPage.tsx:176-262`)
1. Header: `<h1>Xush kelibsiz!</h1>` + `VetConnect boshqaruv markazi. {today}` (uz-UZ long date computed `:148-152`) + `ADMIN` badge (`:180-189`).
2. Modules section `aria-label="Modullar"` (`:191-209`): 4 hard-coded `Link` cards from `MODULES` (`:9-14`) — Veterinary/Pharmacies/Livestock/Users. These are navigation only, not stats.
3. Users section `aria-label="Foydalanuvchilar statistikasi"` (`:211-217`): 5 `StatCard`s (see §2).
4. Moderation section `aria-label="Moderatsiya statistikasi"` (`:219-256`): four group cards (Veterinary, Pharmacy, Livestock, Provayder arizalari), each a nested `grid-cols-2` of mini `StatCard`s.
5. Recent activity section `aria-label="So'nggi harakatlar"` (`:258-260`) → `RecentActivityTable` (`:41-123`): real `<table>` with columns Harakat / Ob'yekt / Moderator / Sabab / Vaqt (`:91-95`), rows from `recentActivity.actions`, keyed by `action.id` (`:100`).

`StatCard` (`:24-39`) is presentational only: label `<p>`, value `<p className="text-2xl font-bold">`, icon in `bg-mint` chip with `aria-hidden="true"`. Its optional `trend` prop (`:20, :36`, `text-emerald-600`) is **never passed** — dead code, not a fabricated trend. All numeric values come from `d.*` API fields; the only hard-coded content is labels, module links, and today’s date.

---

## 2. Required-stat mapping (source of truth: `entities/dashboard/model.ts`)

Legend: ✅ present+correct · 🟡 present but misnamed/ambiguous · ❌ missing (no DTO field, no card).

### 2.1 Page title + description (Req. 1)
| Required | DTO field | Displayed label | Status |
|---|---|---|---|
| Page title | — (UI copy) | `Xush kelibsiz!` (`AdminDashboardPage.tsx:182`) | 🟡 Greeting, not “Admin Dashboard / Platform overview”; Topbar adds second `Admin Dashboard` `<h1>` (§5) |
| Short description | — | `VetConnect boshqaruv markazi. {today}` (`:183`) | ✅ Short, contextual; date is client-side only |

### 2.2 Platform overview (Req. 2) — current section: `aria-label="Foydalanuvchilar statistikasi"` (`:211`)
| Required stat | DTO field (`model.ts`) | Displayed label (`AdminDashboardPage.tsx`) | Status |
|---|---|---|---|
| Total users | `users.total` (`:15`) | `Jami foydalanuvchilar` (`:212`) | ✅ |
| **Active users** | **— none** (`UserStats :14-20` = total/userRole/providerRole/adminRole/blocked) | — | ❌ **Missing entirely. Cannot derive as `total − blocked`** (blocked ≠ all inactive; account-status semantics unknown on frontend) |
| Blocked users | `users.blocked` (`:19`) | `Bloklangan` (`:216`) | ✅ (label terse but unambiguous in context) |
| Total providers | `users.providerRole` (`:17`) only implicit | `PROVIDER roli` (`:214`) | 🟡 Closest semantic, but name is role-centric and sits in role-breakdown, not an overview “Jami provayderlar”. `providerApplications.total` (`:253`, “Jami” under applications) is **applications**, not providers — must not be substituted |
| Pending provider applications | `providerApplications.pending` (`:45`) | `Kutilmoqda` inside “Provayder arizalari” card (`:250`) | ✅ value present, but **not in the overview row** — it is the 4th moderation-group card |

Extra (not required, currently occupying the 5-card overview row): `users.userRole` → `USER roli` (`:213`), `users.adminRole` → `ADMIN roli` (`:215`).

### 2.3 Veterinary (Req. 3) — `VeterinaryStats` (`model.ts:22-27`), rendered `:221-227`
| Required | Field | Label | Status |
|---|---|---|---|
| Total | `veterinary.total` | `Jami` (`:226`) | ✅ |
| Approved | `veterinary.approved` | `Tasdiqlangan` (`:224`) | ✅ |
| Pending | `veterinary.pending` | `Kutilmoqda` (`:223`) | ✅ |
| Rejected | `veterinary.rejected` | `Rad etilgan` (`:225`) | ✅ |

### 2.4 Pharmacy (Req. 4) — `PharmacyStats` (`model.ts:29-34`), rendered `:229-237`
Same as veterinary: `total` (`:235` Jami), `approved` (`:233` Tasdiqlangan), `pending` (`:232` Kutilmoqda), `rejected` (`:234` Rad etilgan). ✅ **Complete.**

### 2.5 Livestock (Req. 5) — `LivestockStats` (`model.ts:36-41`), rendered `:238-246`
| Required | Field | Label | Status |
|---|---|---|---|
| Total | `livestock.total` | `Jami` (`:244`) | ✅ |
| **Approved** | **— none**; closest `livestock.active` (`:39`) | `Faol` (`:242`, `TrendingUp` icon) | 🟡/❌ **Semantic mismatch:** `active` is a listing-status count (ACTIVE listings), not moderation approval. An approved-but-sold/expired listing and an active-approved listing are different sets — displaying `active` as “approved” would be wrong |
| Pending | `livestock.pendingModeration` (`:38`) | `Kutilmoqda` (`:241`) | ✅ (field name diverges from vet/pharmacy `pending`, handled correctly) |
| Rejected | `livestock.rejected` | `Rad etilgan` (`:243`) | ✅ |
| **Sold** | **— none** | — | ❌ **Missing entirely** |

Note: the parallel backend working tree (observed read-only via `git diff`) still returns `total/pendingReview/active/rejected` for livestock and no active-users count — so these gaps are **contract gaps, not a frontend-only omission**.

### 2.6 Recent admin activity (Req. 6) — `RecentActivity`/`ModerationActionSummary` (`model.ts:50-63`), rendered `:82-122`
| Required column | DTO field | Displayed | Status |
|---|---|---|---|
| Action | `actionType` (`:59`) | Icon by type (`:50-58`) + lowercased text with first `_`→space (`:104`) | 🟡 Works for `APPROVE/BLOCK_USER`; `replace('_',' ')` replaces only the first underscore — fragile for multi-word future types. Raw enum shown to user (e.g. `approve`, asserted in test) |
| Target | `targetType`+`targetId` (`:57-58`) | Mapped uz label (`Veterinar profili` etc., `:60-69`) + `targetId.slice(0,8)...` mono (`:110`) | 🟡 Type readable; target itself is 8 chars of UUID — not identifiable |
| Reason | `reason` (`:60`, nullable) | `reason ?? '—'`, `max-w-xs truncate` (`:114`) | 🟡 Complete value exists but truncated with no `title`/expansion — full reason unreachable |
| Moderator | `moderatorId` (`:61`) | `moderatorId.slice(0,8)...` mono (`:113`) | 🟡 Column present, but shows fragment of UUID, **not a moderator name** — fails the spirit of “moderator” column |
| Date-time | `createdAt` (`:62`) | `toLocaleString('uz-UZ', dd-mm-yyyy hh:mm)` (`:71-80, :115`) | ✅ (seconds dropped; acceptable) |

Empty row set → dedicated empty card, see §4. `recentActivity.limit` (`model.ts:51`) is fetched but never displayed/paginated — fine for M06.1 (fixed latest-N list).

---

## 3. Frontend changes needed IF backend adds fields (minimal diff, no code changed by this audit)

Assumed future contract (names to be agreed with backend owner — frontend must not invent semantics): `users.active: number`, `livestock.approved: number`, `livestock.sold: number`, and either reuse `users.providerRole` **renamed/relabelled** as total providers or a new `users.totalProviders`. Keep `livestock.active` if backend still wants “Faol” as a separate stat; do **not** silently reinterpret it as approved.

| # | File | Minimal change |
|---|---|---|
| 1 | `frontend/src/entities/dashboard/model.ts` | `UserStats`: add `active: number` (+ `totalProviders: number` only if backend defines it distinctly from `providerRole`). `LivestockStats`: add `approved: number; sold: number`. No change to `api.ts` (same `GET /admin/dashboard`, `:13`) or `index.ts`. |
| 2 | `frontend/src/pages/admin-dashboard/AdminDashboardPage.tsx` | (a) Platform overview (`:211-217`): add `StatCard` “Faol foydalanuvchilar” ← `d.users.active`; relabel `providerRole` card to “Jami provayderlar” **iff** backend confirms that semantics; add/move “Kutilmoqda” ← `d.providerApplications.pending` into overview (or keep in applications group and also surface in overview — decide once, to avoid duplicate values confusing tests). Decide whether role cards (`USER/ADMIN roli`) stay as a secondary row — required 5-stat overview at `lg:grid-cols-5` becomes 6–7 cards → adjust grid (e.g. `lg:grid-cols-3 xl:grid-cols-5` wrapping or split role breakdown into its own row). (b) Livestock group (`:240-245`): add “Tasdiqlangan” ← `approved`, “Sotilgan” ← `sold`; inner `grid-cols-2` with 5 items leaves an orphan — use `grid-cols-2` + last card `col-span-2`, or 3-top/2-bottom arrangement; keep `Faol` only if backend keeps `active`. (c) If overview items move, update `aria-label`s/tests accordingly. No new components needed; reuse local `StatCard`. |
| 3 | `frontend/src/shared/ui/loading.tsx` *(optional)* | `DashboardSkeleton` (`:39-49`) currently draws 3 stat cards — if card count changes materially, align skeleton counts. Not correctness-blocking. |

### ⚠ Collision risk with untracked/other-session test fixtures (do NOT edit them in this audit)
Adding **required** TS fields to `model.ts` breaks every fully-typed `AdminDashboardResponse` literal:
- `frontend/src/pages/admin-dashboard/AdminDashboardPage.test.tsx:31-38` — `const DASHBOARD: AdminDashboardResponse = { users:{…no active}, livestock:{…no approved/sold} … }` → TS “missing properties” errors. Its owner (parallel session) must add the new fields to the fixture in the same change that lands the new DTO. Until that fixture is merged/updated, landing `model.ts` changes alone will fail `tsc -b` for that file. (Making the new fields optional `active?: number` would avoid the compile break but weakens the contract and lets `undefined` render as blank cards — not recommended; if used as interim, page must guard.)
- Same risk, tracked file: `frontend/src/pages/admin-users/AdminUsersPage.test.tsx:19-26` — second typed `DASHBOARD` literal with identical shape; must be updated together.
- `frontend/src/app/router/AdminRoutes.test.tsx:52-59` — `DASHBOARD` is **untyped** and served through the fetch stub (`:90`); it will not fail compilation, but if the page reads new fields it will render `undefined` values at runtime in that suite until the fixture is extended (extend it for consistency).

Sequencing recommendation: backend contract → `model.ts` + page + both typed fixtures + `AdminRoutes` fixture in one coordinated PR; merge/own the untracked `AdminDashboardPage.test.tsx` first so there is a single fixture to update.

---

## 4. Loading / error / empty states

| State | Current behaviour | Sufficient? |
|---|---|---|
| Loading | `isLoading` → `<DashboardSkeleton/>` (`AdminDashboardPage.tsx:154-156`); skeleton = title bar + 3 stat cards (`sm:grid-cols-3`) + table skeleton (`loading.tsx:39-49`); `TableSkeleton` has `role="status" aria-live="polite"` + sr-only “Yuklanmoqda…” (`:28-36`) | 🟡 Present and real, but skeleton shape (3 cards) diverges from actual layout (header+modules+5+4 groups+table) → layout shift; no page `<h1>`/description during load; outer skeleton wrapper has no `role="status"`/`aria-busy` (only inner table part announces) |
| Error | `isError` → header (duplicated markup `:161-170`) + `ErrorState` (`:125-139`): red card, server message `error.message`, button “Qayta urinib ko'rish” → `refetch()` (`:171`); query `retry: 1` auto-retries once before error shows | 🟡 Functionally sufficient (test proves retry recovers, untracked test `:88-101`). Gaps: no `role="alert"`/`aria-live` (compare `AdminUsersPage.tsx:56-57` which uses `role="alert"` — inconsistent), button has **no `type="button"` and no `focus-visible` ring** (`:131-136`), error branch loses modules/stats entirely (acceptable), header markup duplicated between error/success (`:161-170` vs `:180-189` — future edits must touch both) |
| Empty (activity) | `actions.length===0` → bordered card “Hozircha moderatsiya harakatlari yo'q.” (`:42-48`), no table rendered | ✅ Correct and tested (untracked test `:75-86` asserts text + `queryByRole('table')` null). Minor: empty branch has no heading (non-empty branch has `<h3>` `:85`), so the section relies solely on its `aria-label` |
| Empty (stats = all zero) | Zero values render as `0` cards | ✅ No special case needed |

Other robustness note: `const d = data!` (`:176`) non-null assertion — safe only because loading/error branches return first; a cancelled/undefined-data state would crash. Prefer `if (!data) return …` guard when touching this file.

---

## 5. Responsive + accessibility assessment

### Responsive (Tailwind breakpoints, no custom CSS)
- Shell: sidebar `hidden lg:flex` with mobile drawer (`AdminSidebar.tsx:36`, `AdminLayout.tsx:48-68`); main padding `px-4 → sm:px-6 → lg:px-8`, `max-w-[1560px]` (`AdminLayout.tsx:74-77`).
- Modules: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` (`AdminDashboardPage.tsx:191`) — with 4 modules, `lg` row is 3+1 orphan (minor cosmetic).
- Users stats: `1 / sm:2 / lg:5` (`:211`) — tablet is 2+2+1 orphan; adding required active/providers cards worsens orphans unless grid is revisited (§3).
- Moderation groups: section `1 / sm:2 / lg:4` (`:219`), inner cards always `grid-cols-2` even on small phones (`:222` etc.) — mini-cards (`p-3`, `text-2xl` values `:30`) are narrow but tappable/readable; on `lg` each group is ~¼ width so 2-col mini-cards are cramped (long labels like “Tasdiqlangan” may wrap — acceptable, no overflow observed in code).
- Activity table: wrapper `overflow-x-auto` (`:87`), date `whitespace-nowrap` (`:115`) → horizontal scroll on mobile rather than card-stacking. Usable and standard for admin tables; reason column truncates (see a11y note).

### Accessibility
Positives:
- Skip-link (`AdminLayout.tsx:39-44`), landmarks: `<aside aria-label>` (`AdminSidebar.tsx:32-33`), `<nav aria-label="Admin bo‘limlari">` (`:62`), `<main id="admin-main">`, sections with `aria-label` → exposed as `region` (tests rely on this: untracked test `:54, :60`).
- Icon decoration handled in most places (`aria-hidden="true"` on StatCard/sidebar/topbar icons); toggle buttons have explicit Uzbek `aria-label`s (`AdminSidebar.tsx:52`, `AdminTopbar.tsx:16`); collapsed sidebar keeps sr-only link names (`AdminSidebar.tsx:89-93`); `NavLink` gives `aria-current="page"` (proven by `AdminRoutes.test.tsx:128-137`).
- Real semantic `<table>/<thead>/<th>/<tbody>` (`AdminDashboardPage.tsx:88-119`); module/stat cards are native `<Link>`s with `focus-visible:ring-2` (`:199`); drawer closes on `Escape` (`AdminLayout.tsx:25-27`); global `prefers-reduced-motion` reset exists (`app/styles/index.css:40-53`).

Gaps (ordered by severity):
1. **Duplicate `<h1>`**: Topbar `Admin Dashboard` (`AdminTopbar.tsx:20`) + page `Xush kelibsiz!` (`AdminDashboardPage.tsx:163/:182`) appear together on `/admin`. Screen-reader heading navigation gets two top-level headings; tests only pass because they query by name. Fix: Topbar brand should not be `<h1>` (use `<p>`/`<span>`), leaving page `<h1>` unique.
2. **Skipped heading level**: page `<h1>` → group titles/activity are `<h3>` (`:85, :221, :230, :239, :248`, error `<h3>` `:129`) with **no `<h2>`** anywhere; sections are labelled only via `aria-label`. Insert `<h2>` (visually hidden if design requires) per section or restructure.
3. **Drawer/topbar-menu keyboard**: drawer is `aria-modal` but has **no focus trap and no focus move/return** (`AdminLayout.tsx:48-68`) — Tab escapes to background. Topbar account menu (`AdminTopbar.tsx:32-49`) has no `Escape`/click-outside close and no focus return (native buttons inside still Tabbable; no arrow-key menu pattern).
4. **Error not announced**: `ErrorState` lacks `role="alert"` (see §4); loading skeleton only partially live (`loading.tsx:30`).
5. **Recent-activity icons lack `aria-hidden`** (`AdminDashboardPage.tsx:52-56` via `getActionIcon`) — inconsistent with StatCard icons (`:33`); Lucide SVGs may be exposed as unnamed graphics.
6. **Truncated identifiers**: `targetId`/`moderatorId` shown as 8-char fragments with no full-value `title`/`aria-label` (`:110, :113`) — meaningless to AT users; `reason` truncation (`:114`) hides full text from sighted users too (no `title`).
7. **Table naming**: no `<caption>` and `<h3>` is not programmatically associated (`aria-labelledby` absent); `<th>` elements lack explicit `scope="col"` (`:91-95`) — browsers infer correctly, but explicit is safer.
8. **Focus visibility inconsistency**: retry button (`:131-136`) and topbar logout item (`AdminTopbar.tsx:44`) have no `focus-visible:ring` classes (browser default outline still applies since no global outline reset was found — inconsistency, not invisibility).
9. Repeated mini-card labels (“Kutilmoqda” ×4) rely on visual group `<h3>` context; SR users scanning values linearly get label+number without group context per card (mitigable with sr-only group prefix in `StatCard` aria-label when cards are touched).

Keyboard operability overall: ✅ all interactive elements are native `Link`/`button`; no click-only `div`s on this page (module cards are `<Link>` `:195`).

---

## 6. Existing tests vs required M06.1 frontend tests

| Suite | What it covers today | Gap vs M06.1 needs |
|---|---|---|
| **Untracked** `frontend/src/pages/admin-dashboard/AdminDashboardPage.test.tsx` (5 tests, read-only in this audit) | ✅ Success: `<h1>`, `apiGet('/admin/dashboard')` (`:52`), users values 27/12/11/3 within region (`:54-58`), “Veterinary”+“Provayder arizalari” present (`:61-62`); ✅ activity heading + `Veterinar profili` + `approve` (`:65-73`); ✅ empty state + no table (`:75-86`); ✅ error message + retry→success (`:88-101`); ✅ no Settings link (`:103-108`) | 🟡 Partial assertions: adminRole value, pharmacy/livestock/provider-application values & labels not asserted; activity test does not assert moderator/date/reason/`—` fallback (fixture `reason: null` `:25` unused in assertions); **no loading-skeleton test** (mock resolves immediately `:42`); no region checks for modules/recent sections; no `active/approved/sold` (fields don’t exist yet) |
| `frontend/src/app/router/AdminRoutes.test.tsx` (tracked; working-tree edit removed `/admin/settings` from expected sidebar links `:119-125`) | ✅ `/admin` renders inside layout with `<h1>Xush kelibsiz!</h1>` (`:99-113`); sidebar hrefs exactly 5 (`:115-126`); `aria-current` (`:128-137`); unknown admin URL inside shell (`:139-146`); direct `/admin/settings` route still renders (`:105`) | Routing-only: its untyped `DASHBOARD` fixture (`:52-59`, empty activity) asserts **no stat values**. Will need fixture extension if new fields are read (§3) |
| `frontend/src/app/dashboard.test.tsx:150-158` (user `/profile`, **not** admin) | ✅ Placeholder-metrics principle test: 4× “Ma’lumot mavjud emas”, no fabricated `1 240` | Indirectly relevant pattern only: proves project convention “no data ⇒ explicit placeholder, never invented numbers”. Not coverage for admin stats; if backend cannot supply a required stat, this pattern (labelled unavailable) is preferable to a guessed derivation |

Missing M06.1 tests to add when fields land: loading state (deferred promise → skeleton/`role="status"`), each new stat rendered with distinctive fixture values (active users, livestock approved/sold, pending provider applications, total providers with chosen semantics), veterinary/pharmacy/livestock full label-value pairs within their group headings, activity row full-column assertions (action/target/reason/moderator/date), single-`<h1>` assertion after Topbar fix.

Note: this audit did not run the test suites (read-only mandate; running tests could write caches/`tsbuildinfo` — `frontend/tsconfig.app.tsbuildinfo` already shows as modified by other sessions and was left untouched).

---

## 7. Design-system compliance

| Aspect | Evidence | Verdict |
|---|---|---|
| Font | Manrope loaded in `frontend/index.html:13-16`; `fontFamily.sans = ['Manrope', …]` (`tailwind.config.ts:73-75`); body `font-sans` (`app/styles/index.css:37`). Page sets no local font | ✅ Compliant, no extra font lib |
| Colors (green/white) | Tokens: `primary` hsl(145 63% 28%) (`index.css:11`), `mint #eef6ef/#e6f1e8`, `forest #0d2b1d`, `ink #14231b`, `surface/subtle/line`, semantic `success/warning/info/danger` (`tailwind.config.ts:46-71`). Dashboard uses `bg-white`, `bg-mint text-primary`, `border-line`, `text-ink/muted-foreground` throughout (`AdminDashboardPage.tsx:26-36` etc.) | 🟡 Mostly compliant; deviations: raw Tailwind `red-*` in `ErrorState` (`:127-133`), `emerald/red/amber/blue` status icons (`:36, :52-55`) instead of `danger/success/warning/info` tokens; pre-existing arbitrary `text-[#3d4b43]` in sidebar/topbar (`AdminSidebar.tsx:79`, `AdminTopbar.tsx:44`). Suggest token swap when file is next touched |
| No charts/gradients | No chart component/lib in page; no `gradient` classes in dashboard/layout code; solid `bg-mint/white/subtle` only | ✅ Compliant |
| No decorative animations | Page itself: only `transition-colors`/`hover:-translate-y-0.5` on module links (`:199`). Shell adds entrance `animate-in fade-in slide-in-from-bottom-2 duration-200` (`AdminLayout.tsx:76`, shared by all admin pages) and sidebar width transition (`AdminSidebar.tsx:36`); skeleton uses `animate-pulse` (`loading.tsx:21`) | 🟡 Minor deviation vs strict “no decorative animations”: hover-lift + page entrance are decorative (mitigated by global reduced-motion CSS `index.css:40-53`). Recommend removing entrance animation at least for dashboard route if strict compliance is required |
| Libraries | `package.json:13-27` — page uses only existing deps (`@tanstack/react-query`, `lucide-react`, `react-router-dom`, local `cn`); no new dependency introduced by dashboard code | ✅ Compliant |
| Real data only | All values bound to `d.*` (`:212-254`); no literal stats; `trend` prop unused rather than faked (`:36`) | ✅ Compliant (pattern matches `dashboard.test.tsx:150-158` convention) |

Secondary observation: `AdminDashboardPage.tsx:3` imports 12 Lucide icons in one line — tree-shaking handles this fine; no action needed.

---

## 8. Summary of required actions (for implementer, not done here)

1. **Backend contract first**: define `users.active`, `livestock.approved`, `livestock.sold`, and total-providers semantics (`providerRole` relabel vs new field). Do not reinterpret `livestock.active` as approved.
2. **Frontend diff**: `model.ts` (3–4 fields) + `AdminDashboardPage.tsx` (overview cards, livestock cards, grid adjustments) only; `api.ts` unchanged (§3).
3. **Coordinate fixtures**: update untracked `AdminDashboardPage.test.tsx` `DASHBOARD` (`:31-38`), tracked `AdminUsersPage.test.tsx` `DASHBOARD` (`:19-26`), and untyped `AdminRoutes.test.tsx` `DASHBOARD` (`:52-59`) in the same PR — typed fixtures break compilation otherwise.
4. **A11y fixes** (can ride along): unique `<h1>` (Topbar), add `<h2>` level, `role="alert"` on error, `type="button"` + focus ring on retry, `aria-hidden` on activity icons, full-value handling for reason/IDs.
5. **Tests**: add loading test + per-stat assertions for new fields; extend activity assertions to all five columns (§6).

*End of audit. Only file created by Agent B: `docs/audit/M06_1_FRONTEND_AUDIT.md`.*
