# VetConnect — REST API Design



## 1. API Conventions



- **Base URL:** `/api/v1`

- **Content Type:** `application/json; charset=utf-8` (except `multipart/form-data` for image upload and binary responses for file serving).

- **Authentication Header:** `Authorization: Bearer <accessToken>`

- **Identifiers:** `UUID` strings for all resources, including static `regionId` / `districtId` (ADR-010).

- **Timestamps:** ISO-8601 UTC (`2026-12-03T06:55:00Z`).

- **Primary Language & Errors:** Error responses include machine-readable `code` (e.g., `VALIDATION_ERROR`, `RESOURCE_NOT_FOUND`, `ACCOUNT_BLOCKED`) and localized Uzbek `message`.

- **Response Envelope:** Every success response is wrapped in `ApiResponse<T>` (`success`, `data`, `timestamp`, `correlationId`); every error uses `ApiErrorResponse` (`success`, `error`, `timestamp`, `correlationId`) per ADR-009.



### Success Envelope

```json

{

  "success": true,

  "data": {},

  "timestamp": "2026-12-03T06:55:00Z",

  "correlationId": "5ce0d1e2-0f5c-4f80-8e1a-2ac2f7a9b111"

}

```



---



## 2. Pagination, Sorting & Filtering



### Request Query Parameters

- `page` (integer, 0-based, default `0`, min `0`)

- `size` (integer, default `20`, min `1`, max `50`)

- `sort` (whitelisted per endpoint, e.g., `createdAt,desc`, `price,asc`, `experienceYears,desc`)



### Standard Paginated Response Envelope

```json

{

  "items": [],

  "page": 0,

  "size": 20,

  "totalElements": 142,

  "totalPages": 8,

  "hasNext": true,

  "hasPrevious": false

}

```



---



## 3. Standard Error Handling & HTTP Status Codes



### Validation & Error Response Structure

```json

{

  "success": false,

  "error": {

    "code": "VALIDATION_ERROR",

    "message": "Kiritilgan ma'lumotlarda xatolik bor",

    "details": [

      {

        "field": "price",

        "message": "Narx 0 dan kichik bo'lishi mumkin emas"

      }

    ]

  },

  "timestamp": "2026-12-03T06:55:00Z",

  "correlationId": "5ce0d1e2-0f5c-4f80-8e1a-2ac2f7a9b111"

}

```

The HTTP status accompanies the envelope; the body never leaks stack traces or internal class names.



### Standard HTTP Status Codes

| Code | Meaning | Typical Trigger |

| :--- | :--- | :--- |

| `200 OK` | Success | Read, update, status transition, moderation action |

| `201 Created` | Resource created | Register, create profile/listing, upload image |

| `204 No Content` | Success without body | Logout, soft delete, image deletion |

| `400 Bad Request` | Syntax / Bean Validation failure | Missing fields, invalid phone format, `districtId` mismatch |

| `401 Unauthorized` | Missing/invalid/expired token | Unauthenticated request or invalid refresh token |

| `403 Forbidden` | Insufficient role / non-owner / blocked | Non-owner edit, non-admin moderation, `ACCOUNT_BLOCKED` |

| `404 Not Found` | Missing or hidden resource | Unknown ID or unapproved item requested by non-owner |

| `409 Conflict` | Business/uniqueness conflict | Duplicate phone number, duplicate vet profile for user |

| `413 Payload Too Large` | File size limit exceeded | Image > 5 MB |

| `415 Unsupported Media Type` | Invalid file MIME/magic bytes | Non-JPEG/PNG/WEBP file uploaded |

| `422 Unprocessable Entity` | Domain rule violation | Max 5 images reached, invalid status transition |



---



## 4. Endpoint Specifications



### 4.1 Authentication (`/api/v1/auth`) — *Identity Module*



| Method | Path | Auth | Request DTO Responsibilities | Success |

| :--- | :--- | :--- | :--- | :--- |

| `POST` | `/auth/register` | Public | `phoneNumber`, `password`, `firstName`, `lastName`, optional `email`; always creates `USER` | `201` AuthResponse |

| `POST` | `/auth/login` | Public | `phoneNumber`, `password` | `200` AuthResponse |

| `POST` | `/auth/refresh` | Cookie + `X-CSRF-Protection` | No body; reads `HttpOnly` refresh cookie, rotates the token | `200` AuthResponse |

| `POST` | `/auth/logout` | Cookie + `X-CSRF-Protection` | No body; revokes the refresh token and clears the cookie | `204` |



**Example `POST /api/v1/auth/register` Request:**

```json

{

  "phoneNumber": "+998901234567",

  "password": "StrongPassword123",

  "firstName": "Alisher",

  "lastName": "Karimov",

  "email": "alisher@example.uz"

}

```

**Example `AuthResponse` (`201` / `200`):** *(Refresh token is set only in the `vetconnect_refresh` `HttpOnly` cookie)*

```json

{

  "success": true,

  "data": {

    "accessToken": "eyJhbGciOiJIUzI1NiIs...",

    "tokenType": "Bearer",

    "expiresInSeconds": 900,

    "user": {

      "id": "550e8400-e29b-41d4-a716-446655440000",

      "phoneNumber": "+998901234567",

      "email": "alisher@example.uz",

      "firstName": "Alisher",

      "lastName": "Karimov",

      "accountStatus": "ACTIVE",

      "roles": ["USER"],

      "createdAt": "2026-12-03T06:55:00Z",

      "updatedAt": "2026-12-03T06:55:00Z"

    }

  },

  "timestamp": "2026-12-03T06:55:00Z",

  "correlationId": "5ce0d1e2-0f5c-4f80-8e1a-2ac2f7a9b111"

}

```



**Authentication errors:**

| Status | Code | Meaning |

| :--- | :--- | :--- |

| `401` | `INVALID_CREDENTIALS` | Generic login failure; does not reveal whether the phone number exists |

| `403` | `ACCOUNT_BLOCKED` | Correct credentials but the account is `BLOCKED` |

| `409` | `PHONE_NUMBER_ALREADY_REGISTERED` | Registration conflict |

| `401` | `INVALID_REFRESH_TOKEN` | Missing, expired, or unknown refresh cookie |

| `401` | `REFRESH_TOKEN_REUSE_DETECTED` | A revoked token was replayed; its whole family is revoked |

| `403` | `CSRF_VALIDATION_FAILED` | Missing protection header or disallowed Origin on refresh/logout |



---



### 4.2 Users (`/api/v1/users`) — *Identity Module*



| Method | Path | Auth | Responsibility | Success |

| :--- | :--- | :--- | :--- | :--- |

| `GET` | `/users/me` | Authenticated | Fetch current authenticated user profile | `200` UserProfileResponse |

| `PUT` | `/users/me` | Authenticated | Update `firstName`, `lastName`, optional `email`; body cannot change `id`, roles, or status | `200` UserProfileResponse |

| `POST` | `/users/me/provider-applications` | `USER` | Submit `applicationNote`; rejected if a `PENDING` application exists (`409`) or the account is already `PROVIDER` | `201` ProviderApplicationResponse |

| `GET` | `/users/me/provider-applications` | Authenticated | List the authenticated user's applications, newest first | `200` ProviderApplicationResponse[] |



**Provider application statuses:** `PENDING` → `APPROVED` (grants `PROVIDER` transactionally) or `PENDING` → `REJECTED` (requires a non-blank `reason` in the request body, returned as `rejectionReason`). Reapplication is allowed after rejection.



### 4.2.1 Admin Identity (`/api/v1/admin/identity`) — *Identity Module*



All endpoints require `ADMIN` at both the URL and method-security layers.

> **Status:** the three endpoints below are **IMPLEMENTED**. `GET .../provider-applications/{id}`
> (detail with applicant summary) is **planned for M06**; see `docs/M06_ADMIN_MANAGEMENT_PLAN.md`.



| Method | Path | Request Body | Success |

| :--- | :--- | :--- | :--- |

| `GET` | `/admin/identity/provider-applications?status=PENDING&page=0&size=20` | — | `200` PageResponse<ProviderApplicationResponse> |

| `POST` | `/admin/identity/provider-applications/{id}/approve` | — | `200` ProviderApplicationResponse (`APPROVED`, `reviewedBy`, `reviewedAt`) |

| `POST` | `/admin/identity/provider-applications/{id}/reject` | `{ "reason": "..." }` (required) | `200` ProviderApplicationResponse (`REJECTED`, `rejectionReason`) |



Reviewing an application twice returns `409 INVALID_STATE_TRANSITION`.



### 4.2.2 Admin User Directory (`/api/v1/admin/users`) — *Identity Module*, **M06.2A IMPLEMENTED**

Read-only administrative user directory. Both endpoints require `ADMIN` at the
URL rule (`/api/v1/admin/**`) and at the controller's class-level
`@PreAuthorize("hasRole('ADMIN')")`.

| Method | Path | Request | Success |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/users` | query: `q?` (≤100 chars), `role?` ∈ `USER\|PROVIDER\|ADMIN`, `status?` ∈ `ACTIVE\|BLOCKED`, `page` (default 0), `size` (default 20, clamped 1–50), `sort?` | `200` `ApiResponse<PageResponse<AdminUserSummaryResponse>>` |
| `GET` | `/admin/users/{id}` | path `UUID` | `200` `ApiResponse<AdminUserDetailResponse>` |

`AdminUserSummaryResponse`:

```json
{
  "id": "uuid",
  "firstName": "Aziza",
  "lastName": "Karimova",
  "phoneNumber": "+998901234567",
  "email": "aziza@example.com",
  "roles": ["USER", "PROVIDER"],
  "accountStatus": "ACTIVE",
  "createdAt": "2026-12-07T10:15:30Z"
}
```

`AdminUserDetailResponse` adds `updatedAt`. Neither response contains
`passwordHash`, password, access/refresh tokens or any other credential.

Rules:

- `q` is matched case-insensitively against phone number, email, first name and
  last name. `%`, `_` and `\` are matched literally (`ESCAPE '!'`), and every
  value is a bound parameter.
- Phone-like input is normalized with `UzbekPhoneNumber`, so `90XXXXXXX`,
  `+998 90 XXX XX XX` and `+99890XXXXXXX` match the same stored value. Input that
  is not a phone number falls back to plain text search.
- `sort` accepts only `createdAt`, `firstName`, `lastName`, `phoneNumber` with
  optional `,asc|,desc` (default `createdAt,desc`); `id` is the deterministic
  tiebreaker. Unknown field or direction → `400 INVALID_PARAMETER`.
- Unknown `role`/`status` → `400 INVALID_PARAMETER`; `q` over 100 characters →
  `400 VALIDATION_ERROR`; unknown UUID → `404 RESOURCE_NOT_FOUND`; guest → `401`;
  `USER`/`PROVIDER` → `403`.
- Pagination runs in the database: one count query, one id page query, then one
  entity query with roles fetched in the same statement (no N+1). Roles and
  status are filtered with `EXISTS`/equality predicates, so no row duplication.
- Search uses `%term%` (`LIKE`), which cannot use the existing phone/email
  indexes; it is a sequential scan on `users`. Acceptable at current scale; a
  trigram index is deliberately deferred (no migration in M06.2A).

Block/unblock of users (M06.2B) uses the same base path
(`POST /admin/users/{id}/block`, `POST /admin/users/{id}/unblock`).



---



### 4.3 Veterinarians — *Veterinary Module (implemented in M03)*



**Naming:** aggregate `VeterinaryProfile`; table `veterinarian_profiles`; public resource `veterinarian`. All success responses use `ApiResponse<T>`, pagination uses `PageResponse<T>`, errors use `ApiErrorResponse`. Provider identity is **never** accepted from request payloads; moderation fields cannot be client-controlled.



#### Public directory (`/api/v1/veterinarians`) — `GUEST`, `USER`, `PROVIDER`, `ADMIN`



| Method | Path | Auth | Responsibility | Success |

| :--- | :--- | :--- | :--- | :--- |

| `GET` | `/veterinarians` | Public | Paginated directory of `APPROVED`, unblocked, non-deleted profiles. Filters: `name` (alias `q`, name search), `specialization`, `regionId`, `districtId`, `minExperience` (alias `minExperienceYears`, min years); pagination `page`/`size` (0-based, default 20, max 50); stable `sort` (`createdAt`, `firstName`, `lastName`, `experienceYears` + `,asc|,desc`, unique `id` tiebreaker; unknown fields → default `createdAt,desc`) | `200` PageResponse<VeterinarianPublicDto> |

| `GET` | `/veterinarians/{id}` | Public | Approved public profile only; `PENDING`/`REJECTED`/deleted/unknown return `404` | `200` VeterinarianPublicDto |



**Public `VeterinarianPublicDto`:** `id`, `firstName`, `lastName`, `professionalTitle`, `specialization`, `experienceYears`, `education`, `description`, `phone`, `regionId`, `regionNameUz`, `districtId`, `districtNameUz`, `address`. **No** `providerUserId`, `approvalStatus`, `rejectionReason`, `reviewedBy`, `reviewedAt`, `isOwnerBlocked`, `deletedAt`, or any internal moderation field.



#### Provider self-service (`/api/v1/provider/veterinary-profile`) — `PROVIDER` only



| Method | Path | Responsibility | Success |

| :--- | :--- | :--- | :--- |

| `POST` | `/provider/veterinary-profile` | Create own profile. New profiles always `PENDING`. Body `UpsertVeterinaryProfileCommand`. `409 DUPLICATE_VETERINARY_PROFILE` if an active profile already exists. | `201` VeterinaryProfileDto |

| `GET` | `/provider/veterinary-profile/me` | Current provider's own profile + approval status + `rejectionReason`. | `200` VeterinaryProfileDto |

| `PUT` | `/provider/veterinary-profile/me` | Update own profile. Sensitive edits to an `APPROVED` profile return it to `PENDING`. Editing a `REJECTED` profile keeps it rejected until resubmitted. | `200` VeterinaryProfileDto |

| `POST` | `/provider/veterinary-profile/me/resubmit` | Resubmit a `REJECTED` profile: `REJECTED → PENDING`, clears `rejectionReason`. `422 INVALID_STATE_TRANSITION` otherwise. | `200` VeterinaryProfileDto |



**Rules:** ownership derived from authenticated principal; `providerUserId`, `approvalStatus`, `rejectionReason`, `reviewedBy`, `reviewedAt`, `isOwnerBlocked`, `deletedAt`, `id` are ignored/rejected; provider cannot approve/reject own profile; `regionId` must exist and `districtId` must belong to `regionId` (`400 VALIDATION_ERROR`); `experienceYears` `0..80`.



**`UpsertVeterinaryProfileCommand`:** `firstName`, `lastName`, `professionalTitle`, `specialization`, `experienceYears`, `education?`, `description?`, `phone`, `regionId`, `districtId`, `address`. Unknown/moderation fields are ignored.



**Provider `VeterinaryProfileDto`:** public fields + `providerUserId`, `approvalStatus`, `rejectionReason`, `createdAt`, `updatedAt` (owner-only view).



#### Admin moderation (`/api/v1/admin/veterinarians`) — `ADMIN` only



| Method | Path | Responsibility | Success |

| :--- | :--- | :--- | :--- |

| `GET` | `/admin/veterinarians` | Moderation queue; `status` filter (`PENDING` default, `APPROVED`, `REJECTED`, omit for all); pagination; stable FIFO (`createdAt`,`id`) | `200` PageResponse<VeterinaryModerationDto> |

| `GET` | `/admin/veterinarians/{id}` | Complete moderation details | `200` VeterinaryModerationDto |

| `POST` | `/admin/veterinarians/{id}/approve` | `PENDING → APPROVED`; records `reviewedBy` (reviewer ≠ owner) + `reviewedAt`; clears `rejectionReason`; `422 INVALID_STATE_TRANSITION` if not `PENDING`. Transactional. | `200` VeterinaryModerationDto |

| `POST` | `/admin/veterinarians/{id}/reject` | `PENDING\|APPROVED → REJECTED`; body `{ "reason": "..." }` **required, meaningful** (`400 VALIDATION_ERROR`, trimmed ≥3, ≤2000); records `reviewedBy` + `reviewedAt`. Transactional. | `200` VeterinaryModerationDto |



**Admin `VeterinaryModerationDto`:** provider + public fields + `approvalStatus`, `rejectionReason`, `reviewedBy`, `reviewedAt`, `isOwnerBlocked`, `createdAt`, `updatedAt`. ADMIN-only; never exposed publicly.



**Approval workflow:** new profiles `PENDING`; only `ADMIN` approves/rejects; only `APPROVED` profiles are public; rejected profiles can be edited and resubmitted; sensitive edits to approved profiles return to `PENDING`; provider cannot self-approve; every review records reviewer + timestamp. (Unified `/api/v1/admin/moderation/**` orchestration + `ModerationAction` audit logging is **M06, planned**; see `docs/M06_ADMIN_MANAGEMENT_PLAN.md`.)



---



### 4.4 Pharmacies (`/api/v1/pharmacies`) — *Pharmacy Module (implemented in M04)*



**Naming:** aggregate `PharmacyBranch`; table `pharmacy_branches`; public resource `pharmacy`. **One PROVIDER can own multiple branches** — there is no one-profile-per-provider constraint. All success responses use `ApiResponse<T>`, pagination uses `PageResponse<T>`, errors use `ApiErrorResponse`. Provider identity is **never** accepted from request payloads; moderation fields cannot be client-controlled.



#### Public directory (`/api/v1/pharmacies`) — `GUEST`, `USER`, `PROVIDER`, `ADMIN`



| Method | Path | Auth | Responsibility | Success |

| :--- | :--- | :--- | :--- | :--- |

| `GET` | `/pharmacies` | Public | Paginated directory of `APPROVED`, unblocked, non-deleted branches. Filters: `name` (alias `q`, name search), `regionId`, `districtId`; pagination `page`/`size` (0-based, default 20, max 50); stable `sort` (`createdAt`, `name` + `,asc|,desc`, unique `id` tiebreaker; unknown fields → default `createdAt,desc`) | `200` PageResponse<PharmacyPublicDto> |

| `GET` | `/pharmacies/{id}` | Public | Approved public branch only; `PENDING`/`REJECTED`/deleted/unknown return `404` | `200` PharmacyPublicDto |



**Public `PharmacyPublicDto`:** `id`, `name`, `description`, `phone`, `regionId`, `regionNameUz`, `districtId`, `districtNameUz`, `address`, `workingHours`. **No** `providerUserId`, `approvalStatus`, `rejectionReason`, `reviewedBy`, `reviewedAt`, `isOwnerBlocked`, `deletedAt`, or any internal moderation field.



#### Provider self-service (`/api/v1/provider/pharmacies`) — `PROVIDER` only



| Method | Path | Responsibility | Success |

| :--- | :--- | :--- | :--- |

| `POST` | `/provider/pharmacies` | Create a branch. New branches always `PENDING`. Body `UpsertPharmacyBranchCommand`. Multiple branches per provider are allowed. | `201` PharmacyBranchDto |

| `GET` | `/provider/pharmacies` | **All** branches belonging to the authenticated provider (newest first; optional `page`/`size` pagination; no cap on a provider's own listing) incl. moderation status | `200` PageResponse<PharmacyBranchDto> |

| `GET` | `/provider/pharmacies/{id}` | One owned branch + approval status + `rejectionReason`; non-owned/unknown → `404` | `200` PharmacyBranchDto |

| `PUT` | `/provider/pharmacies/{id}` | Update own branch. Sensitive edits to an `APPROVED` branch return it to `PENDING`. Editing a `REJECTED` branch keeps it rejected until resubmitted. | `200` PharmacyBranchDto |

| `POST` | `/provider/pharmacies/{id}/resubmit` | Resubmit a `REJECTED` branch: `REJECTED → PENDING`, clears `rejectionReason`. `422 INVALID_STATE_TRANSITION` otherwise. | `200` PharmacyBranchDto |



**Rules:** `hasRole('PROVIDER')`; ownership derived from authenticated principal on every operation; `providerUserId`, `approvalStatus`, `rejectionReason`, `reviewedBy`, `reviewedAt`, `isOwnerBlocked`, `deletedAt`, `id` are ignored/rejected; provider cannot approve/reject own branch; provider cannot modify moderation fields; `regionId` must exist and `districtId` must belong to `regionId` (`400 VALIDATION_ERROR`); non-owned branches → `404` (no IDOR).



**`UpsertPharmacyBranchCommand`:** `name`, `description?`, `phone`, `regionId`, `districtId`, `address`, `workingHours`. Unknown/moderation fields are ignored.



**Provider `PharmacyBranchDto`:** branch fields + `providerUserId`, `approvalStatus`, `rejectionReason`, `createdAt`, `updatedAt` (owner-only view).



#### Admin moderation (`/api/v1/admin/pharmacies`) — `ADMIN` only



| Method | Path | Responsibility | Success |

| :--- | :--- | :--- | :--- |

| `GET` | `/admin/pharmacies` | Moderation queue; `status` filter (`PENDING` default, `APPROVED`, `REJECTED`, `ALL` = no filter); pagination; stable FIFO (`createdAt`,`id`) | `200` PageResponse<PharmacyModerationDto> |

| `GET` | `/admin/pharmacies/{id}` | Complete moderation details | `200` PharmacyModerationDto |

| `POST` | `/admin/pharmacies/{id}/approve` | `PENDING → APPROVED`; records `reviewedBy` (reviewer ≠ owner) + `reviewedAt`; clears `rejectionReason`; `422 INVALID_STATE_TRANSITION` if not `PENDING`. Transactional. | `200` PharmacyModerationDto |

| `POST` | `/admin/pharmacies/{id}/reject` | `PENDING\|APPROVED → REJECTED`; body `{ "reason": "..." }` **required, meaningful** (`400 VALIDATION_ERROR`, trimmed ≥3, ≤2000); records `reviewedBy` + `reviewedAt`. Transactional. | `200` PharmacyModerationDto |



**Admin `PharmacyModerationDto`:** provider + branch fields + `approvalStatus`, `rejectionReason`, `reviewedBy`, `reviewedAt`, `isOwnerBlocked`, `createdAt`, `updatedAt`. ADMIN-only; never exposed publicly.



**Approval workflow:** new branches `PENDING`; only `ADMIN` approves/rejects; only `APPROVED` branches are public; rejected branches can be edited and resubmitted; sensitive edits to approved branches return to `PENDING`; provider cannot self-approve; every review records reviewer + timestamp. (Unified `/api/v1/admin/moderation/**` orchestration + `ModerationAction` audit logging is **M06, planned**; see `docs/M06_ADMIN_MANAGEMENT_PLAN.md`.)



---



### 4.5 Livestock Marketplace (`/api/v1/livestock`, `/api/v1/my/livestock`, `/api/v1/admin/livestock`) — *Livestock Module (M05.2 IMPLEMENTED)*



**Naming:** aggregate `LivestockListing`; table `livestock_listings`; photos `livestock_listing_photos`. `ApiResponse`/`PageResponse`/`ApiErrorResponse`. `LivestockType`=`CATTLE/SHEEP/GOAT/HORSE/OTHER`; `LivestockGender`=`MALE/FEMALE/MIXED`; `listingStatus`=`ACTIVE/SOLD/INACTIVE` (separate from `moderationStatus`); `moderationStatus`=`PENDING/APPROVED/REJECTED`. **UZS only.** `ageInMonths`. `page`0-based/`size`1..50; stable `sort`(`createdAt`,`title`,`price`,`ageInMonths`,`id`-tiebreaker; unknown→`createdAt,desc`). Public = `APPROVED+ACTIVE`+unblocked+non-deleted. Owner=`USER`/`PROVIDER`. No client owner/moderation. (M05.1→M05.2 implemented; no M06.)



#### Public

| Method | Path | Auth | Responsibility | Success |

| :--- | :--- | :--- | :--- | :--- |

| `GET` | `/api/v1/livestock` | Public | `APPROVED+ACTIVE`; filters `q`/`name`,`livestockType`,`breed`,`gender`,`minAgeMonths`,`maxAgeMonths`,`minPrice`,`maxPrice`,`regionId`,`districtId`,`sort`,`page`,`size` | `PageResponse<LivestockPublicDto>` |

| `GET` | `/api/v1/livestock/{id}` | Public | Detail + ordered `photos`; non-public→`404` | `LivestockPublicDto` |

| `GET` | `/api/v1/livestock/{id}/photos/{photoId}` | Public/Owner/Admin | Controlled photo serving `nosniff`, `inline`; no raw fs path | `image/*` |



#### Owner (`hasAnyRole('USER','PROVIDER')`, own only)

| Method | Path | Responsibility | Success |

| :--- | :--- | :--- | :--- |

| `POST` | `/api/v1/my/livestock` | Create; always `PENDING+ACTIVE`. `CreateLivestockCommand` | `201 LivestockOwnerDto` |

| `GET` | `/api/v1/my/livestock` | All own statuses; pagination | `PageResponse<LivestockOwnerDto>` |

| `GET` | `/api/v1/my/livestock/stats` | Owner dashboard aggregate: `total`,`active`,`pending`,`sold`,`rejected` (non-deleted own listings) | `LivestockOwnerStats` |

| `GET` | `/api/v1/my/livestock/{id}` | Own; `moderationStatus`,`listingStatus`,`rejectionReason` | `LivestockOwnerDto` |

| `PUT` | `/api/v1/my/livestock/{id}` | Update own; sensitive→`PENDING`; rejected stays→resubmit | `LivestockOwnerDto` |

| `PATCH` | `/api/v1/my/livestock/{id}/status` | `{listingStatus}` `ACTIVE/SOLD/INACTIVE`; non-sensitive; no reapproval | `LivestockOwnerDto` |

| `POST` | `/api/v1/my/livestock/{id}/resubmit` | `REJECTED→PENDING`; clears reason | `LivestockOwnerDto` |

| `DELETE` | `/api/v1/my/livestock/{id}` | Soft-delete own listing; afterwards `404` everywhere (public/owner/admin); non-owned/deleted→`404` | `204` |

| `POST` | `/api/v1/my/livestock/{id}/photos` | `multipart/form-data` `file`, ≤5,5MB,JPEG/PNG/WebP magic-byte; owner-only; `413`/`415` | `201 LivestockPhotoDto` |

| `DELETE` | `/api/v1/my/livestock/{id}/photos/{photoId}` | Remove photo + storage; owner-only | `204` |

| `PUT` | `/api/v1/my/livestock/{id}/photos/reorder` | `{orderedPhotoIds}` full set; owner-only | `LivestockPhotoDto[]` |

| `POST` | `/api/v1/my/livestock/{id}/photos/{photoId}/primary` | Set primary; owner-only | `LivestockPhotoDto` |



#### Admin (`hasRole('ADMIN')`)

| Method | Path | Responsibility | Success |

| :--- | :--- | :--- | :--- |

| `GET` | `/api/v1/admin/livestock` | `status` default `PENDING`,`APPROVED`,`REJECTED`,`ALL`; pagination; FIFO `createdAt,id` | `PageResponse<LivestockModerationDto>` |

| `GET` | `/api/v1/admin/livestock/{id}` | Complete + owner + photos + moderation | `LivestockModerationDto` |

| `POST` | `/api/v1/admin/livestock/{id}/approve` | `PENDING→APPROVED`; `reviewedBy`(≠owner)+`reviewedAt`; `422` if not `PENDING`; tx | `LivestockModerationDto` |

| `POST` | `/api/v1/admin/livestock/{id}/reject` | `PENDING\|APPROVED→REJECTED`; `{reason}` meaningful ≥3≤2000; `400`; tx | `LivestockModerationDto` |



**`CreateLivestockCommand`/`UpdateLivestockCommand`:** `title`,`description`,`livestockType`,`breed?`,`gender`,`ageInMonths?`,`weightKg?`,`quantity`,`price`,`currency?`(UZS),`regionId`,`districtId`,`address?`,`contactPhone`. Unknown/moderation/owner fields ignored. `LivestockPublicDto` excludes `ownerUserId`,`moderationStatus`,`rejectionReason`,`reviewedBy`,`reviewedAt`,`isOwnerBlocked`,`deletedAt`,storage keys.



**`LivestockModerationPort` (M06; implemented as livestock contract, NOT M06 module):** `approveListing`,`rejectListing`,`suspendByOwner`,`restoreByOwner`,`countPendingReview`.



**Status:** all endpoints above are **IMPLEMENTED** and covered by `LivestockApiIntegrationTest` (19 tests: visibility, filters/sort/pagination, owner scoping, IDOR, client-field spoofing, blocked accounts, validation, location, moderation, self-moderation, resubmission, sensitive-edit reapproval, photo limits/oversize, soft delete, invalid transitions). Owner-initiated **soft delete is exposed** (`DELETE /api/v1/my/livestock/{id}` → `204`, Checkpoint C; domain `softDelete`). Photo filesystem storage, upload validation and orphan cleanup are **IMPLEMENTED** (`docs/M05_2_CHECKPOINT_D.md`); livestock frontend pages remain a separate checkpoint. No M06 module.



---



### 4.6 Admin Moderation (`/api/v1/admin/moderation`) — *Moderation Module*

> **Status: M06.0 IMPLEMENTED (audit foundation); M06.1 IMPLEMENTED (dashboard);
> M06.2A IMPLEMENTED (admin user read API at `/api/v1/admin/users`); the
> remaining M06.2B–M06.5 moderation endpoints stay PLANNED.** The moderation
> foundation (`moderation_actions`, append-only trigger, `AdminAuditPort`) is
> live. The final reviewed contract is in
> `docs/M06_ADMIN_MANAGEMENT_PLAN.md` §7; the rows below remain the target
> surface unless the plan says otherwise (per-module moderation endpoints stay
> backward compatible and are audited by the existing admin mutation paths).

All endpoints strictly require `ADMIN` role.



| Method | Path | Responsibility | Request Body | Success |

| :--- | :--- | :--- | :--- | :--- |

| `GET` | `/admin/moderation/pending` | Filterable pending queue (`targetType=VETERINARIAN_PROFILE\|PHARMACY_PROFILE\|LIVESTOCK_LISTING`, pagination) | — | `200` PageResponse |

| `POST` | `/admin/moderation/veterinarians/{id}/approve` | Approve veterinarian profile + record `ModerationAction` | Optional `{ "reason": "..." }` | `200` ModerationActionResponse |

| `POST` | `/admin/moderation/veterinarians/{id}/reject` | Reject veterinarian profile + record `ModerationAction` | Required `{ "reason": "..." }` | `200` ModerationActionResponse |

| `POST` | `/admin/moderation/pharmacies/{id}/approve` | Approve pharmacy profile + record `ModerationAction` | Optional `{ "reason": "..." }` | `200` ModerationActionResponse |

| `POST` | `/admin/moderation/pharmacies/{id}/reject` | Reject pharmacy profile + record `ModerationAction` | Required `{ "reason": "..." }` | `200` ModerationActionResponse |

| `POST` | `/admin/moderation/livestock/{id}/approve` | Approve livestock listing + record `ModerationAction` | Optional `{ "reason": "..." }` | `200` ModerationActionResponse |

| `POST` | `/admin/moderation/livestock/{id}/reject` | Reject livestock listing + record `ModerationAction` | Required `{ "reason": "..." }` | `200` ModerationActionResponse |

| `GET` | `/admin/users` | **M06.2A IMPLEMENTED** — user directory (`q`, `role`, `status`, pagination, sort); see §4.2.2 | — | `200` PageResponse<AdminUserSummaryResponse> |

| `POST` | `/admin/users/{id}/block` | Block user, revoke tokens, hide owner content, record action (M06.2B) | Required `{ "reason": "..." }` | `200` |

| `POST` | `/admin/users/{id}/unblock` | Unblock user, restore owner content, record action (M06.2B) | Optional `{ "reason": "..." }` | `200` |

| `GET` | `/admin/moderation/actions` | Paginated moderation audit history (`targetType`, `targetId`, `moderatorId`) | — | `200` PageResponse |

#### 4.6.1 Admin Dashboard (`/api/v1/admin/dashboard`) — **M06.1 IMPLEMENTED**

All endpoints strictly require `ADMIN` role (`SecurityConfig` +
`@PreAuthorize`). One request returns every statistic; the frontend must not
fabricate numbers and must render the real response.

| Method | Path | Responsibility | Success |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/dashboard` | Aggregated dashboard: user/role/blocked counts, veterinarian/pharmacy/livestock/provider-application counts by status, and the 10 most recent moderation actions | `200` `AdminDashboardResponse` |

`AdminDashboardResponse` shape:

```json
{
  "users": { "total": 27, "active": 24, "userRole": 12, "providerRole": 11, "adminRole": 2, "blocked": 3 },
  "veterinary": { "total": 10, "pending": 3, "approved": 6, "rejected": 1 },
  "pharmacy": { "total": 12, "pending": 2, "approved": 9, "rejected": 1 },
  "livestock": { "total": 35, "pendingModeration": 6, "approved": 20, "sold": 4, "active": 26, "rejected": 3 },
  "providerApplications": { "total": 14, "pending": 4, "approved": 9, "rejected": 1 },
  "recentActivity": { "limit": 10, "actions": [] }
}
```

Each module owns its counts: Identity provides user/application totals through
`IdentityAdminQueryPort`, Veterinary/Pharmacy/Livestock provide
`moderationStats()` through their `api` ports, and Moderation owns the recent
activity read from `moderation_actions`. No module's JPA entities are accessed
across boundaries.



---



### 4.7 Shared Technical / Reference Endpoints (`shared`, non-business)



| Method | Path | Auth | Responsibility |

| :--- | :--- | :--- | :--- |

| `GET` | `/api/v1/locations/regions` | Public | List all Uzbekistan regions (`id`, `code`, `nameUz`) |

| `GET` | `/api/v1/locations/regions/{regionId}/districts` | Public | List districts within a region (`id`, `regionId`, `code`, `nameUz`) |

| `GET` | `/api/v1/files/{*storageKey}` | Public | Safely serve uploaded livestock images with `nosniff` headers |
