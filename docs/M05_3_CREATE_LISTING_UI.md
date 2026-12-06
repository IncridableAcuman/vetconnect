# M05.3 — Owner “Yangi e’lon” Creation Experience (Premium Redesign)

> Scope: UI/UX redesign of the existing owner livestock listing creation flow at
> `/profile/listings` (`Mening e’lonlarim` → `Yangi e’lon`). Dashboard shell,
> backend contracts and other dashboard pages are unchanged. This is not
> Checkpoint E (public marketplace frontend); Checkpoint E has **not** been started.

## 1. Existing implementation audit

| Area | Before | Action |
| :--- | :--- | :--- |
| Page container | `container mx-auto max-w-4xl` - narrow centered column with a large empty workspace | Replaced with the full dashboard width |
| Create form | One flat card with all fields in a single column (`LivestockForm`) | New full-page `LivestockCreateWorkspace` with six sections |
| Sectioning | None | `LivestockFormSection` (icon, title, description, consistent card) |
| Preview | None | `LivestockDraftPreview` (clearly marked “Qoralama”) |
| Moderation guidance | None | Honest “E’lon holati” card: new listings are `PENDING` until an administrator approves them |
| Numeric defaults | `quantity: 1`, `price: 0` prefilled | Cleared; required fields show validation instead of misleading defaults |
| Optional numeric fields | `valueAsNumber` on empty input produced `NaN` → false validation errors | `setValueAs` maps empty input to `undefined` |
| Photo manager | Small upload label + 2-column thumbnails | Premium drag-and-drop uploader with previews, primary badge, reorder, remove and client-side validation |
| Photo create flow | Photos only editable after creation, with no guidance | Two-step flow: form → create → real photo upload step for the created listing |
| Location | Selects with no loading/error feedback | Loading placeholders, disabled district until region, error + retry, district cleared on region change |
| Phone | Empty text input | `tel` input prefilled from the authenticated user, Uzbek example placeholder |
| Tests | Page/photo/schema smoke tests | Extended + new workspace tests |

## 2. Redesigned page structure

```
/profile/listings                    (dashboard shell preserved)
└── Mening e'lonlarim                breadcrumb + header + “Yangi e'lon”
    └── Yangi chorva e'loni          full-width workspace
        ├── breadcrumb: Bosh panel / Mening e'lonlarim / Yangi e'lon
        ├── header + “Ortga qaytish”
        ├── step indicator: 1 Ma'lumotlar → 2 Rasmlar
        ├── main column (≈70–75%)
        │   ├── Asosiy ma'lumotlar    (title + description, counters)
        │   ├── Chorva haqida        (type, breed, gender, age, weight, quantity)
        │   ├── Narx va savdo        (prominent UZS price + formatted hint)
        │   ├── Joylashuv            (region, district, address)
        │   ├── Aloqa ma'lumotlari    (phone)
        │   ├── Chorva rasmlari      (honest “next step” notice)
        │   └── sticky action bar    (Bekor qilish / E'lon yaratish)
        └── sidebar (≈25–30%, sticky on xl)
            ├── Ko'rinish            (live draft preview)
            ├── E'lon bo'yicha maslahatlar
            └── E'lon holati         (moderation, no instant-publication promise)
```

Responsive: single column below `xl`, form grid collapses at `sm`, no horizontal
overflow, `xl` two-column layout at 1280/1440 widths.

## 3. Components created or updated

Created:
- `features/manage-livestock/ui/LivestockCreateWorkspace.tsx` - page workspace, two-step flow, validation, server-error mapping, cancellation dialog.
- `features/manage-livestock/ui/LivestockFormSection.tsx` - section shell.
- `features/manage-livestock/ui/LivestockDraftPreview.tsx` - draft preview card.

Updated:
- `features/manage-livestock/ui/LivestockPhotoManager.tsx` - premium uploader (drag & drop, multi-file, previews, primary, reorder, remove, pending/error states).
- `features/manage-livestock/model/livestockSchema.ts` - no fake quantity/price defaults, `numberInputValue`.
- `features/manage-livestock/ui/LivestockForm.tsx` - numeric `setValueAs` fix for the edit form.
- `pages/my-livestock/MyLivestockPage.tsx` - full-width list page, breadcrumb, “Yangi e'lon” workspace switch, success notice.
- `features/manage-livestock/index.ts` - exports.

## 4. API integration preserved

No backend change. The UI uses the existing endpoints only:

- `POST /api/v1/my/livestock` (create)
- `GET /api/v1/my/livestock` (list)
- `GET /api/v1/my/livestock/{id}` (photos refresh after creation)
- `POST /api/v1/my/livestock/{id}/photos` (upload)
- `DELETE /api/v1/my/livestock/{id}/photos/{photoId}`
- `PUT /api/v1/my/livestock/{id}/photos/reorder`
- `POST /api/v1/my/livestock/{id}/photos/{photoId}/primary`
- `GET /api/v1/locations/regions` and `/locations/regions/{id}/districts`

Owner identity and moderation fields are never sent by the client; the created
payload contains only the owner-editable fields.

## 5. Photo upload behavior

- The backend only accepts photos for a persisted listing, so the flow is:
  submit form → create listing → photo step for the real listing id.
- Drag-and-drop and file picker; multiple files uploaded sequentially.
- Client-side pre-checks mirror backend rules: JPEG/PNG/WebP, non-empty, ≤5 MB,
  maximum 5 photos; the backend remains authoritative (413/415 handled).
- Uploads are disabled while pending (duplicate prevention), failures show a
  message and do not fake success, and the photo list refreshes from the API.
- Primary image badge, reorder arrows, set-primary and remove actions call the
  real endpoints. No base64 is stored in listing metadata and storage keys are
  never exposed.

## 6. Validation and UX behavior

- Required indicators (`*`) and “(ixtiyoriy)” for optional fields; title/description counters.
- Quantity and price are required with clear messages; age 0–600 months; quantity 1–10 000; price ≥ 0; UZS only.
- Region change clears the district; district select is disabled until a region is chosen; loading/error/retry states.
- Server validation errors are mapped to the matching fields; the alert keeps the entered values.
- Submit button shows a loading state and cannot double-submit.
- Dirty-form cancellation opens an accessible confirmation dialog (`role="dialog"`, `aria-modal`).
- Success returns to `/profile/listings` with a moderation notice - no invented route.

## 7. Tests

| File | Tests |
| :--- | :--- |
| `LivestockCreateWorkspace.test.tsx` (new) | 7 - layout/sections/preview/moderation note, required validation, region→district dependency, successful create + photo step, server error mapping with preserved values, duplicate-submit prevention, dirty cancel dialog |
| `LivestockPhotoManager.test.tsx` | 6 - rendering, max-5, unsupported type, oversized file, successful upload endpoint, remove/primary endpoints |
| `livestockSchema.test.ts` | 15 - existing rules + required quantity/price + empty numeric mapping |
| `MyLivestockPage.test.tsx` | 3 - list/rejection/resubmit, empty state, open/close creation workspace |

## 8. Build results

- `npm run typecheck`: passed.
- `npm run test`: **220 passed, 1 failed** (221 total). The single failure is the
  pre-existing `PharmacyRoutes` heading expectation for a page that another
  session is concurrently redesigning; it is unrelated to livestock and was not
  modified here. Under heavy machine load two livestock tests timed out once in a
  full parallel run; both pass when re-run (`10/10`).
- `npm run build`: passed (Vite production build, 1801 modules).
- `git diff --check`: clean (exit `0`).

## 9. Browser verification

**Not performed.** No browser automation tooling is available in this
environment. Verification was done through jsdom component tests, typecheck and
the production build. Visual QA at 1440/1280/768/390 px remains manual.

## 10. Remaining limitations

- Photo thumbnails use the existing `photo.url` from the API; the photo-serving
  endpoint is bearer-protected for non-public listings, so owner previews depend
  on the deployment serving both under the same origin.
- No upload percentage - the browser `fetch` API used by the API client does not
  expose upload progress; a spinner/pending state is shown instead.
- Cancellation after the listing was created (photo step) returns to the list;
  the created listing is not rolled back (the backend has no delete-on-cancel
  contract for this flow; soft delete remains available from the list).
- The public marketplace frontend (Checkpoint E) has **not** been started.
