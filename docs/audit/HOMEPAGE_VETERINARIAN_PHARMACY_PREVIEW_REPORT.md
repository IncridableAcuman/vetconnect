# Homepage Veterinarian & Pharmacy Preview Report

Date: 2026-12-18
Scope: Veterinarian preview and Pharmacy preview sections on the public homepage.
Status summary: **FIXED AND VERIFIED** (with one **BLOCKED** data limitation documented below).

## 1. Files changed

Frontend (this task):
- `frontend/src/widgets/veterinarian-card/VeterinarianCard.tsx`
- `frontend/src/widgets/veterinarian-card/VeterinarianCard.test.tsx` (new)
- `frontend/src/widgets/pharmacy-card/PharmacyCard.tsx`
- `frontend/src/widgets/pharmacy-card/PharmacyCard.test.tsx` (new)
- `docs/audit/HOMEPAGE_VETERINARIAN_PHARMACY_PREVIEW_REPORT.md` (new)

Files that already contained uncommitted work from parallel agents and were preserved:
- `frontend/src/pages/home/HomePage.tsx`
- `frontend/src/pages/home/ui/FeaturedSection.tsx`
- `frontend/src/shared/i18n/messages.ts`
- `frontend/src/widgets/livestock-card/LivestockCard.tsx`
- `frontend/src/app/landing.test.tsx`, `App.test.tsx`, `language-switch.test.tsx`
- Backend, infrastructure and monitoring files shown by `git status`

No backend code, database migration, authentication or authorization behavior was changed by this task.

## 2. Components redesigned

### Veterinarian preview
- Section header with eyebrow, heading, description and directory CTA.
- Card with initials avatar fallback, name, professional title, specialization,
  region/district/address, experience and phone.
- Consistent full-height cards, subtle border/shadow, small hover elevation.
- Card CTA links to `/veterinarians/:id`; section CTA links to `/veterinarians`.

### Pharmacy preview
- Section header with eyebrow, heading, description and directory CTA.
- Card with pharmacy icon fallback, name, description, region/district/address,
  phone and working hours.
- Same card height, radius, border, shadow and CTA treatment as the veterinarian card.
- Card CTA links to `/pharmacies/:id`; section CTA links to `/pharmacies`.

The two sections intentionally share the `FeaturedSection` shell and the same
card language: `rounded-2xl`, `border-line`, light shadow, `bg-mint` CTA and a
44px (`h-11`) touch target.

## 3. API integration details

Existing public APIs only:

| Section | Service | Endpoint |
|---|---|---|
| Veterinarians | `fetchVeterinarians` | `GET /api/v1/veterinarians` |
| Pharmacies | `fetchPharmacies` | `GET /api/v1/pharmacies` |

- Existing TanStack Query keys are used: `veterinarianQueryKeys.list(...)`
  and `pharmacyQueryKeys.list(...)`.
- Homepage request: `page=0`, `size=3`, `sort=createdAt,desc` (`FEATURED_SIZE`
  and `FEATURED_SORT` in `HomePage.tsx`).
- No new endpoint, DTO, query hook or mock data was introduced.
- Public visibility is preserved by the backend:
  - Veterinarians: `APPROVED`, not owner-blocked, non-deleted.
  - Pharmacies: `APPROVED`, not owner-blocked, non-deleted.

## 4. Data fields displayed

Veterinarian (`Veterinarian` public DTO):
- `firstName` + `lastName`
- `professionalTitle`
- `specialization`
- `regionNameUz`, `districtNameUz`, `address`
- `experienceYears`
- `phone` (`tel:` link)
- Fallback avatar: initials, or a stethoscope icon if initials are unavailable.

Pharmacy (`Pharmacy` public DTO):
- `name`
- `description`
- `regionNameUz`, `districtNameUz`, `address`
- `phone` (`tel:` link)
- `workingHours`
- Fallback logo: veterinary cross icon.

Not shown because the public DTO does not provide them: veterinarian photo,
pharmacy logo, ratings/reviews, certificates, approval badges, inventory or
branch list.

## 5. Loading / empty / error handling

Handled independently per section by `FeaturedSection`:
- **Loading:** card-shaped skeletons matching the final card layout.
- **Empty:** descriptive message plus a link to the relevant directory.
- **Error:** `role="alert"` message and a retry button that refetches only that section.
- **Success:** only the returned public items are rendered.

One failed directory API never blocks the other sections or the rest of the homepage.

## 6. Responsive browser verification

Verified in a real browser with Playwright against the running Vite app, using
mocked public API responses with three items per directory.

Viewports: 320, 390, 768, 1024, 1280, 1440 px.

| Viewport | Vet columns | Pharmacy columns | Horizontal overflow | Clipped cards | CTA height |
|---|---|---|---|---|---|
| 320px | 1 | 1 | 0px | 0 | 44px |
| 390px | 1 | 1 | 0px | 0 | 44px |
| 768px | 2 | 2 | 0px | 0 | 44px |
| 1024px | 3 | 3 | 0px | 0 | 44px |
| 1280px | 3 | 3 | 0px | 0 | 44px |
| 1440px | 3 | 3 | 0px | 0 | 44px |

Result: no horizontal overflow, no clipped card content, and touch-friendly CTAs.

## 7. Accessibility improvements

- Semantic `<section aria-labelledby>` with one `h2` per section and `h3` card titles.
- Decorative icons marked `aria-hidden="true"`.
- Focus-visible rings on card CTAs, phone links and directory links.
- Phone numbers exposed as real `tel:` links.
- Meaningful link text (`Batafsil`, `Ko'rish`, directory CTA).
- Avatar/logo fallbacks are decorative because the entity name is adjacent text.
- Reduced-motion support: the app already disables animations/transitions globally
  under `prefers-reduced-motion`; explicit `motion-reduce:transition-none` and
  `motion-reduce:hover:translate-y-0` were added to both cards.

## 8. Tests and build results

- `npm run typecheck` — PASS
- `npm test` — PASS: **56 test files, 376 tests**
- `npm run build` — PASS (existing >500 kB chunk warning remains)
- Playwright responsive check — PASS (table above)
- `git diff --check` — PASS

New card tests cover:
- Veterinarian public fields, `tel:` link and detail navigation.
- Veterinarian avatar fallback when names are missing.
- Absence of invented rating text.
- Pharmacy public fields, phone, working hours and detail navigation.
- Pharmacy fallback icon and optional-field handling.
- Absence of inventory/order text.

Existing homepage tests continue to cover loading, empty, error, retry and directory navigation for both previews.

## 9. Remaining issues

- **BLOCKED:** Real veterinarian profile images and pharmacy logos cannot be shown
  because the public API DTOs have no image/logo fields. Adding them would require
  a backend contract change, which is out of scope. Initials/icon fallbacks are
  implemented instead.
- **DOCUMENTED:** No verification badge is displayed because approval status is
  not part of the public veterinarian DTO. Showing it would invent data.
- The main JS bundle remains above 500 kB; this is pre-existing and unrelated to
  these two preview sections.
- A live backend was not reachable from this session, so API behavior was verified
  from the existing controller/repository contracts and the frontend test suite
  rather than a live `curl`.

## 10. Other agents' changes preserved

The workspace was shared with parallel agents. Their uncommitted work in
`HomePage.tsx`, `FeaturedSection.tsx`, `messages.ts`, card widgets, tests,
backend and infrastructure files was left intact. No `git reset`,
`git checkout .`, `git clean` or stash was used. Final combined state was
re-verified with typecheck, the full frontend test suite, production build and
`git diff --check`.
