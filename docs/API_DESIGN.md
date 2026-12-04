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

| Method | Path | Request Body | Success |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/identity/provider-applications?status=PENDING&page=0&size=20` | — | `200` PageResponse<ProviderApplicationResponse> |
| `POST` | `/admin/identity/provider-applications/{id}/approve` | — | `200` ProviderApplicationResponse (`APPROVED`, `reviewedBy`, `reviewedAt`) |
| `POST` | `/admin/identity/provider-applications/{id}/reject` | `{ "reason": "..." }` (required) | `200` ProviderApplicationResponse (`REJECTED`, `rejectionReason`) |

Reviewing an application twice returns `422 INVALID_STATE_TRANSITION`.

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

**Approval workflow:** new profiles `PENDING`; only `ADMIN` approves/rejects; only `APPROVED` profiles are public; rejected profiles can be edited and resubmitted; sensitive edits to approved profiles return to `PENDING`; provider cannot self-approve; every review records reviewer + timestamp. (Unified `/api/v1/admin/moderation/**` orchestration + `ModerationAction` audit logging is M05.)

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

**Approval workflow:** new branches `PENDING`; only `ADMIN` approves/rejects; only `APPROVED` branches are public; rejected branches can be edited and resubmitted; sensitive edits to approved branches return to `PENDING`; provider cannot self-approve; every review records reviewer + timestamp. (Unified `/api/v1/admin/moderation/**` orchestration + `ModerationAction` audit logging is M05.)

---

### 4.5 Livestock Marketplace (`/api/v1/livestock`) — *Livestock Module*

> **Status: M05.1 DESIGNED, NOT IMPLEMENTED.** No livestock endpoints exist in code. **M05.1 contract** (supersedes the preserved baseline below): public `GET /api/v1/livestock[/{id}]`; **owner** `POST/GET/PUT /api/v1/my/livestock[/{id}]` + `PATCH .../{id}/status` + `POST .../{id}/resubmit` + photo `POST/DELETE/...`; admin `GET /api/v1/admin/livestock[/{id}]` + `POST .../{id}/approve|reject`. Owner `USER`/`PROVIDER`; no client moderation/owner fields; `LivestockPublicDto` vs `LivestockOwnerDto` vs `LivestockModerationDto`; `LivestockType`; `moderationStatus`≠`listingStatus`. Full detail: `docs/M05_1_LIVESTOCK_FOUNDATION.md`. **Baseline (M00, not implemented) preserved:**


| Method | Path | Auth | Responsibility | Success |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/livestock` | Public | Filter `APPROVED + ACTIVE`, unblocked listings (`category`, `breed`, `gender`, `minAgeMonths`, `maxAgeMonths`, `minPrice`, `maxPrice`, `regionId`, `districtId`, `q`, `sort`) | `200` PageResponse |
| `GET` | `/livestock/{id}` | Public / Owner / Admin | Detail view including ordered image URLs | `200` LivestockDetailResponse |
| `GET` | `/livestock/my` | `USER` / `PROVIDER` | Authenticated user's own listings across all statuses (`moderationStatus`, `listingStatus`) | `200` PageResponse |
| `POST` | `/livestock` | `USER` / `PROVIDER` | Create listing (`title`, `category`, `breed`, `ageMonths`, `gender`, `price`, `currency`, `quantity`, `description`, `contactPhone`, `regionId`, `districtId`) | `201` LivestockDetailResponse |
| `PUT` | `/livestock/{id}` | Owner | Update own listing (resets `moderationStatus` to `PENDING` if sensitive fields modified) | `200` LivestockDetailResponse |
| `PATCH` | `/livestock/{id}/status` | Owner | Update `listingStatus` (`ACTIVE`, `SOLD`, `ARCHIVED`) | `200` LivestockDetailResponse |
| `DELETE` | `/livestock/{id}` | Owner | Soft-delete own listing | `204` |
| `POST` | `/livestock/{id}/images` | Owner | `multipart/form-data` upload (`files`, max 5 total per listing, 5 MB each) | `201` List of LivestockImageResponse |
| `DELETE` | `/livestock/{id}/images/{imageId}` | Owner | Delete image from listing and file storage | `204` |
| `PATCH` | `/livestock/{id}/images/{imageId}/primary` | Owner | Set primary thumbnail image | `200` LivestockImageResponse |

---

### 4.6 Admin Moderation (`/api/v1/admin/moderation`) — *Moderation Module*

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
| `GET` | `/admin/moderation/users` | Search/list users (`q`, `status`, pagination) for user moderation | — | `200` PageResponse |
| `POST` | `/admin/moderation/users/{id}/block` | Block user, revoke tokens, hide owner content, record action | Required `{ "reason": "..." }` | `200` ModerationActionResponse |
| `POST` | `/admin/moderation/users/{id}/unblock` | Unblock user, restore owner content, record action | Optional `{ "reason": "..." }` | `200` ModerationActionResponse |
| `GET` | `/admin/moderation/actions` | Paginated moderation audit history (`targetType`, `targetId`, `moderatorId`) | — | `200` PageResponse |

---

### 4.7 Shared Technical / Reference Endpoints (`shared`, non-business)

| Method | Path | Auth | Responsibility |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/locations/regions` | Public | List all Uzbekistan regions (`id`, `code`, `nameUz`) |
| `GET` | `/api/v1/locations/regions/{regionId}/districts` | Public | List districts within a region (`id`, `regionId`, `code`, `nameUz`) |
| `GET` | `/api/v1/files/{*storageKey}` | Public | Safely serve uploaded livestock images with `nosniff` headers |
