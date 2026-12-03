# VetConnect — REST API Design

## 1. API Conventions

- **Base URL:** `/api/v1`
- **Content Type:** `application/json; charset=utf-8` (except `multipart/form-data` for image upload and binary responses for file serving).
- **Authentication Header:** `Authorization: Bearer <accessToken>`
- **Identifiers:** `UUID` strings for user/domain resources; integer IDs for static `regionId` / `districtId`.
- **Timestamps:** ISO-8601 UTC (`2026-12-03T06:55:00Z`).
- **Primary Language & Errors:** Error responses include machine-readable `code` (e.g., `VALIDATION_ERROR`, `RESOURCE_NOT_FOUND`, `ACCOUNT_BLOCKED`) and localized Uzbek `message` (with optional `Accept-Language: uz` default).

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
  "timestamp": "2026-12-03T06:55:00Z",
  "status": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Kiritilgan ma'lumotlarda xatolik bor",
  "path": "/api/v1/livestock",
  "fieldErrors": [
    {
      "field": "price",
      "message": "Narx 0 dan kichik bo'lishi mumkin emas"
    }
  ]
}
```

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
| `POST` | `/auth/register` | Public | `phoneNumber`, `password`, `fullName`, optional `email`, `accountType` (`USER` or `PROVIDER`) | `201` AuthResponse |
| `POST` | `/auth/login` | Public | `phoneNumber`, `password` | `200` AuthResponse |
| `POST` | `/auth/refresh` | Public (Cookie/Body) | Optional `refreshToken` (if cookie absent) | `200` AuthResponse |
| `POST` | `/auth/logout` | Public/Auth | Optional `refreshToken` (revokes refresh token, clears cookie) | `204` |

**Example `POST /api/v1/auth/register` Request:**
```json
{
  "phoneNumber": "+998901234567",
  "password": "StrongPassword123",
  "fullName": "Alisher Karimov",
  "email": "alisher@example.uz",
  "accountType": "USER"
}
```
**Example `AuthResponse` (`201` / `200`):** *(Refresh token is set in `HttpOnly` cookie)*
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "tokenType": "Bearer",
  "expiresInSeconds": 900,
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "phoneNumber": "+998901234567",
    "fullName": "Alisher Karimov",
    "roles": ["USER"],
    "status": "ACTIVE"
  }
}
```

---

### 4.2 Users (`/api/v1/users`) — *Identity Module*

| Method | Path | Auth | Responsibility | Success |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/users/me` | Authenticated | Fetch current authenticated user profile | `200` UserProfileResponse |
| `PUT` | `/users/me` | Authenticated | Update `fullName`, optional `email` | `200` UserProfileResponse |
| `PUT` | `/users/me/password` | Authenticated | Verify `currentPassword`, set `newPassword`, revoke refresh tokens | `204` |
| `POST` | `/users/me/become-provider` | `USER` | Grant `PROVIDER` role to current user | `200` UserProfileResponse |

---

### 4.3 Veterinarians (`/api/v1/veterinarians`) — *Veterinary Module*

| Method | Path | Auth | Responsibility | Success |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/veterinarians` | Public | Filter `APPROVED`, unblocked vets (`regionId`, `districtId`, `specialization`, `minExperience`, `q`, pagination) | `200` PageResponse |
| `GET` | `/veterinarians/{id}` | Public / Owner / Admin | Detail view (`APPROVED` for public; any status for owner/admin) | `200` VeterinarianDetailResponse |
| `GET` | `/veterinarians/me` | `PROVIDER` | Fetch authenticated provider's own vet profile (including `PENDING`/`REJECTED` & `rejectionReason`) | `200` VeterinarianDetailResponse |
| `POST` | `/veterinarians` | `PROVIDER` | Create own vet profile (`displayName`, `specialization`, `specializationDetails`, `experienceYears`, `contactPhone`, `telegramUsername`, `regionId`, `districtId`, `addressNote`) | `201` VeterinarianDetailResponse |
| `PUT` | `/veterinarians/{id}` | Owner (`PROVIDER`) | Update own vet profile (resets `approvalStatus` to `PENDING` if approved) | `200` VeterinarianDetailResponse |
| `DELETE` | `/veterinarians/{id}` | Owner (`PROVIDER`) | Soft-delete own vet profile | `204` |

**Example `GET /api/v1/veterinarians?regionId=10&specialization=LARGE_ANIMALS&page=0&size=20` Item:**
```json
{
  "id": "b2f1c6b0-4f7c-4b3a-9c5d-81b2a6c4e111",
  "displayName": "Dr. Sardor Rahimov",
  "specialization": "LARGE_ANIMALS",
  "experienceYears": 8,
  "contactPhone": "+998912345678",
  "regionId": 10,
  "regionNameUz": "Samarqand viloyati",
  "districtId": 105,
  "districtNameUz": "Urgut tumani",
  "approvalStatus": "APPROVED"
}
```

---

### 4.4 Pharmacies (`/api/v1/pharmacies`) — *Pharmacy Module*

| Method | Path | Auth | Responsibility | Success |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/pharmacies` | Public | Filter `APPROVED`, unblocked pharmacies (`regionId`, `districtId`, `q`, pagination) | `200` PageResponse |
| `GET` | `/pharmacies/{id}` | Public / Owner / Admin | Detail view (`APPROVED` for public; any status for owner/admin) | `200` PharmacyDetailResponse |
| `GET` | `/pharmacies/my` | `PROVIDER` | Paginated list of provider's own pharmacy profiles | `200` PageResponse |
| `POST` | `/pharmacies` | `PROVIDER` | Create pharmacy profile (`name`, `description`, `contactPhone`, `address`, `workingHours`, `regionId`, `districtId`) | `201` PharmacyDetailResponse |
| `PUT` | `/pharmacies/{id}` | Owner (`PROVIDER`) | Update own pharmacy profile (resets `approvalStatus` to `PENDING` if approved) | `200` PharmacyDetailResponse |
| `DELETE` | `/pharmacies/{id}` | Owner (`PROVIDER`) | Soft-delete own pharmacy profile | `204` |

---

### 4.5 Livestock Marketplace (`/api/v1/livestock`) — *Livestock Module*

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
