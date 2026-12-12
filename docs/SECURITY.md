# VetConnect — Security Design



## 1. Security Architecture Overview



VetConnect uses **Spring Security 6** (Spring Boot 3.x) with stateless **JWT Access Tokens** for API authentication, database-backed **opaque Refresh Tokens** with rotation for session continuity, and strict server-side **RBAC + Ownership Validation** on every protected operation.



Core security rule: **Never trust client-supplied identity, role, status, or ownership identifiers.** The authenticated user's `userId` and `roles` are always extracted from the verified server-side security context.



---



## 2. Authentication Flow



1. **Registration (`POST /api/v1/auth/register`):**

   - Accepts `phoneNumber` (`+998XXXXXXXXX`), `password`, `firstName`, `lastName`, and optional `email`. There is **no** `accountType` field: every public registration creates a `USER` account. `PROVIDER` is granted only through an approved provider application; `ADMIN` is created only by the bootstrap runner.

   - Normalizes the phone number to `+998XXXXXXXXX` via `UzbekPhoneNumber`; duplicate numbers are rejected with `409 PHONE_NUMBER_ALREADY_REGISTERED`.

   - Validates password strength (8–72 characters, at least one letter and one digit) via Bean Validation.

   - Hashes password with **BCrypt** (`BCryptPasswordEncoder`, strength `12`).

   - Creates `User` with `accountStatus = ACTIVE` and the seeded `USER` role only.

   - Persists a hashed refresh token and returns the access token plus a public `UserProfileResponse`; `passwordHash` is never serialized.



2. **Login (`POST /api/v1/auth/login`):**

   - Accepts `phoneNumber` and `password`.

   - Normalizes the phone number and uses a dummy BCrypt hash comparison when the number is unknown so response timing does not reveal account existence.

   - Returns the same generic `401 INVALID_CREDENTIALS` for an unknown number and a wrong password.

   - Rejects login if `user.accountStatus == BLOCKED` (`403 Forbidden` with code `ACCOUNT_BLOCKED`).

   - Issues a short-lived **JWT Access Token** and creates a new hashed **Refresh Token** in `refresh_tokens` with a fresh `family_id`.



3. **Token Refresh (`POST /api/v1/auth/refresh`):**

   - Reads the refresh token only from the `HttpOnly` cookie (`vetconnect_refresh`, path `/api/v1/auth`); there is no request-body fallback. Requests must pass the cookie-CSRF check described in Section 3.

   - Hashes the incoming token with SHA-256 and looks up its record in `refresh_tokens`.

   - Verifies the token is not expired, not revoked, and its owner's `accountStatus == ACTIVE`.

   - **Rotation & Reuse Detection:** Marks the consumed token `revoked_at = NOW()` with `replaced_by_token_id`, issues a fresh access + refresh token in the same family, and saves both changes transactionally. The token row is selected `FOR UPDATE`, so concurrent refreshes serialize: exactly one rotates and the loser observes the committed revocation and is treated as theft, revoking the whole family. `refresh()` uses `@Transactional(noRollbackFor = BusinessException.class)` so the family revocation survives the error.



4. **Logout (`POST /api/v1/auth/logout`):**

   - Revokes the presented refresh token (`revoked_at = NOW()`) and returns an expired refresh cookie (`Max-Age=0` with `204`).



---



## 3. Token Lifecycle & Storage Strategy



| Token Type | Format | TTL | Storage (Server) | Storage (Client) |

| :--- | :--- | :--- | :--- | :--- |

| **Access Token** | Signed JWT (HS256, 256-bit+ secret from `JWT_SIGNING_SECRET`) | **15 minutes** (`JWT_ACCESS_TOKEN_TTL`) | Stateless signature check, plus account state and roles re-read from PostgreSQL on every request | In-memory JS variable (never `localStorage` for XSS defense) |

| **Refresh Token** | 256-bit CSPRNG opaque string | **7 days** (`JWT_REFRESH_TOKEN_TTL`) | SHA-256 hash stored in `refresh_tokens`; raw value never persisted | `HttpOnly`, `Secure` in production, `SameSite=Lax` cookie scoped to `/api/v1/auth` |



### JWT Claims Payload

- `sub`: `userId` (UUID string)

- `roles`: array of role names (`["USER"]`, `["PROVIDER"]`, `["ADMIN"]`)

- `iss`: configured issuer (`JWT_ISSUER`)

- `iat`, `exp`, `jti`

- **No sensitive PII** (no password hash, no email, no internal flags) inside JWT claims.



### Cookie-CSRF Protection for Refresh & Logout

Because the refresh cookie is sent automatically by browsers, the two cookie-authenticated endpoints are additionally protected without enabling Spring's session CSRF (the API is stateless bearer):

- `POST /api/v1/auth/refresh` and `POST /api/v1/auth/logout` require the custom header `X-CSRF-Protection: 1`.

- The request `Origin` (or `Referer` fallback) must exactly match an entry in `CORS_ALLOWED_ORIGINS`.

- The cookie is `SameSite=Lax`, so a cross-site POST never carries it.

- CORS uses an explicit origin allowlist with `allowCredentials = true`; wildcard origins are never allowed with credentials.

- `CookieAuthCsrfFilter` returns `403 CSRF_VALIDATION_FAILED` before the request reaches the controller when either check fails. Path matching uses servlet-normalized paths (context path removed, URL-decoded, path parameters and trailing slashes normalized), so `;param` or encoded variants cannot skip the filter.



### Immediate Blocking Enforcement

> **Status (M06 planning):** steps 1 and 3 describe the M06 admin moderation workflow. The underlying Identity service (`UserModerationService`), refresh-token revocation and JWT re-read enforcement already exist; the admin endpoint that invokes them and the cross-module `is_owner_blocked` wiring are **not implemented yet** (planned M06, `docs/M06_ADMIN_MANAGEMENT_PLAN.md`).

When an `ADMIN` blocks a user (M06 target behavior):

1. `Identity` sets `users.account_status = 'BLOCKED'` and revokes all active rows in `refresh_tokens` for that `userId`.

2. `JwtAuthenticationFilter` validates the JWT signature/issuer/expiry and then re-reads the user through `IdentityQueryPort.findUserSummary(userId)`. It rejects a deleted user with `401 UNAUTHORIZED` and a `BLOCKED` user with `403 ACCOUNT_BLOCKED`, so a still-unexpired access token stops working immediately. Roles for the security context come from the database, never from the token alone.

3. `Veterinary`, `Pharmacy`, and `Livestock` set `is_owner_blocked = true` so the user's profiles/listings immediately disappear from public endpoints.



---



## 4. Password Hashing & Credential Protection



- **Algorithm:** `BCrypt` (`BCryptPasswordEncoder` with cost factor `12`).

- **Validation:** Passwords must never be logged, serialized in DTO responses, or returned in error messages.

- **Password Change (`PUT /api/v1/users/me/password`):** Not implemented in M02; when added it must verify `currentPassword` before setting `newPassword` and revoke all existing refresh tokens for the user to force re-authentication on other devices.

- **Brute-Force Mitigation:** Implemented in C2. Nginx applies per-IP `limit_req` zones to login/register, refresh, owner photo uploads and public directory searches; the backend adds configurable in-memory identity-aware limits (`RateLimitFilter`, `vetconnect.rate-limit.*`) returning `429 RATE_LIMIT_EXCEEDED` with `Retry-After`. `X-Forwarded-For` is trusted only when `RATE_LIMIT_TRUSTED_PROXY=true` (set in production Compose, where the backend has no published port) and only the right-most hop is used.



---



## 4.1 Administrative Provisioning (ADMIN Bootstrap)



The first `ADMIN` is created by `AdminBootstrapRunner`, never by an API call:

- Disabled by default (`ADMIN_BOOTSTRAP_ENABLED=false`); runs only when explicitly enabled.

- Requires `ADMIN_BOOTSTRAP_PHONE_NUMBER`, `ADMIN_BOOTSTRAP_PASSWORD`, `ADMIN_BOOTSTRAP_FIRST_NAME`, and `ADMIN_BOOTSTRAP_LAST_NAME`; missing values fail startup with a clear error.

- Normalizes the phone number, validates password strength (minimum 8 chars, letter + digit), hashes with BCrypt, and assigns only the seeded `ADMIN` role.

- Idempotent: if an account already exists for the phone number it logs a skip and never overwrites the existing password or roles.

- The password and hash are never logged, returned by an API, or committed to Git.



---



## 5. Authorization Rules & Access Matrix



### Role Hierarchy & Boundaries

- `GUEST`: Unauthenticated visitor (not a DB role). Read-only access to public approved resources and reference locations.

- `USER`: Authenticated livestock owner/buyer/seller. Can manage own user profile, own livestock listings, and submit provider applications (`POST /api/v1/users/me/provider-applications`). Cannot assign roles to itself.

- `PROVIDER`: Authenticated veterinarian or pharmacy owner. Holds all `USER` capabilities and is granted only by `ADMIN` approval of a provider application (transactional role assignment).

- `ADMIN`: Platform moderator. Accesses `/api/v1/admin/identity/**`, `/api/v1/admin/veterinarians/**`, `/api/v1/admin/pharmacies/**`, `/api/v1/admin/livestock/**` (implemented) and `/api/v1/admin/moderation/**` (**planned, M06**); reviews provider applications, moderates provider content, and blocks/unblocks accounts (**planned, M06**). `ADMIN` accounts are provisioned only by `AdminBootstrapRunner` from environment variables—never via public registration.



### Endpoint Authorization Matrix



| Resource / Action | `GUEST` | `USER` | `PROVIDER` | `ADMIN` | Ownership Rule |

| :--- | :---: | :---: | :---: | :---: | :--- |

| `GET /locations/**` | Allow | Allow | Allow | Allow | Public reference data |

| `POST /auth/register, login, refresh` | Allow | Allow | Allow | Allow | Public auth endpoints |

| `GET /users/me`, `PUT /users/me` | Deny | Own | Own | Own | Must match `auth.userId`; body cannot select another user |

| `POST /users/me/provider-applications` | Deny | Own (`USER` only) | Deny (`ALREADY_PROVIDER`) | Deny | Applicant is `auth.userId`; at most one `PENDING` |

| `GET /users/me/provider-applications` | Deny | Own | Own | Own | Lists only `auth.userId` applications |

| `/api/v1/admin/identity/provider-applications/**` | Deny | Deny | Deny | Allow | Strict `hasRole('ADMIN')` at URL and method level |

| `GET /veterinarians`, `GET /veterinarians/{id}` | `APPROVED` only | `APPROVED` only | `APPROVED` only | `APPROVED` only | Public readable; non-approved hidden from everyone public; provider uses `/provider/veterinary-profile/me`, admin uses `/admin/veterinarians/**` |

| `POST /api/v1/provider/veterinary-profile`, `PUT /api/v1/provider/veterinary-profile/me`, `POST /api/v1/provider/veterinary-profile/me/resubmit` | Deny | Deny | Own | Deny | `hasRole('PROVIDER')`; `providerUserId == auth.userId`; no client-controlled moderation fields; provider cannot approve/reject own profile |

| `GET /api/v1/provider/veterinary-profile/me` | Deny | Deny | Own | Deny | `hasRole('PROVIDER')`; only `auth.userId` profile; no IDOR |

| `GET /api/v1/admin/veterinarians`, `GET /api/v1/admin/veterinarians/{id}`, `POST .../approve`, `POST .../reject` | Deny | Deny | Deny | Allow | Strict `hasRole('ADMIN')` at URL + method layer; reviewer recorded as `reviewedBy=auth.userId`; `POST .../reject` requires meaningful `reason`; reviewer ≠ profile owner |

| `GET /pharmacies`, `GET /pharmacies/{id}` | `APPROVED` only | `APPROVED` only | `APPROVED` only (own any-status via `/provider/pharmacies`) | `APPROVED` only | Public readable; non-approved/deleted/blocked hidden from everyone public; provider self-service uses `/provider/pharmacies/**`, admin uses `/admin/pharmacies/**` |

| `POST/GET /api/v1/provider/pharmacies`, `GET/PUT /api/v1/provider/pharmacies/{id}`, `POST .../{id}/resubmit` | Deny | Deny | Own | Deny* | `hasRole('PROVIDER')`; every operation verifies `branch.providerUserId == auth.userId`; multiple branches per provider; no client-controlled moderation fields; provider cannot approve/reject own branch |

| `GET /api/v1/admin/pharmacies`, `GET .../{id}`, `POST .../{id}/approve`, `POST .../{id}/reject` | Deny | Deny | Deny | Allow | Strict `hasRole('ADMIN')` at URL + method layer; reviewer recorded as `reviewedBy=auth.userId`; `POST .../reject` requires meaningful `reason`; reviewer ≠ branch owner |

| `GET /livestock`, `GET /livestock/{id}` | `APPROVED+ACTIVE` | `APPROVED+ACTIVE` or Own | `APPROVED+ACTIVE` or Own | All | Non-public visible only to owner/admin |

| `POST/PUT/PATCH/DELETE /livestock/**` | Deny | Own | Own | Deny* | `listing.userId == auth.userId` |

| `POST/DELETE/PATCH /livestock/{id}/images/**` | Deny | Own | Own | Deny* | `listing.userId == auth.userId` |

| `/api/v1/admin/moderation/**` (**planned, M06**) | Deny | Deny | Deny | Allow | Strict `hasRole('ADMIN')` at URL + method level |



*\*Admins moderate resources through the per-module admin endpoints (implemented) and, from M06, the unified `/api/v1/admin/moderation/**` surface, not by mutating user-owned listing content directly. Existing per-module admin contracts remain backward compatible (M06 decision D5).*



---



### M03 Veterinary Profile Security (Veterinary module)



- **Role boundaries:** Public directory `GET /api/v1/veterinarians[/**]` is `permitAll` (GUEST + any role) but returns **only `APPROVED`, unblocked, non-deleted** profiles; `PENDING`/`REJECTED` are hidden with `404`. Provider endpoints require `hasRole('PROVIDER')`. Moderation endpoints require `hasRole('ADMIN')` at both URL (`/api/v1/admin/veterinarians/**`) and method level. No second authentication system; roles re-read from DB per request.

- **Ownership / no IDOR:** `providerUserId` is always taken from the verified security context; never from the request body. Provider update/resubmit operate only on `auth.userId`'s own active profile (`/me`); there are no provider-facing `/{id}` mutation endpoints. Service layer re-verifies `profile.isOwnedBy(currentUserId)`. A provider cannot read another provider's profile.

- **No client-controlled moderation:** `UpsertVeterinaryProfileCommand` contains only owner-editable content; `approvalStatus`, `rejectionReason`, `reviewedBy`, `reviewedAt`, `providerUserId`, `isOwnerBlocked`, `deletedAt`, `id` are not accepted; unknown fields are ignored. Moderation transitions happen only inside ADMIN-only, transactional domain methods.

- **Provider cannot self-approve:** `VeterinaryProfile.approve/reject` throws `403 FORBIDDEN` if `reviewerId == providerUserId`, independent of role checks.

- **Rejection:** `POST /admin/veterinarians/{id}/reject` requires a **meaningful** `reason` (non-blank, trimmed length ≥3, ≤2000) → else `400 VALIDATION_ERROR`; rejection reason shown only to owner + admin.

- **Reapproval on sensitive edit:** any sensitive owner edit to an `APPROVED` profile returns it to `PENDING` (removed from public) until re-approved; editing `REJECTED` keeps it hidden until resubmission; `REJECTED → PENDING` only via `POST .../me/resubmit`.

- **Reviewer audit:** every approve/reject records `reviewedBy` (ADMIN `auth.userId`) + `reviewedAt` in the same transaction as the status change.

- **Location integrity:** `regionId` must exist, `districtId` must exist and belong to `regionId` (`LocationQueryPort.isDistrictInRegion`), checked on create + update; DB FKs to `regions`/`districts`.

- **Public DTO hygiene:** `VeterinarianPublicDto` exposes no `providerUserId`, moderation fields, `isOwnerBlocked`, `deletedAt`, or internal IDs; admin-only `VeterinaryModerationDto` is returned exclusively on ADMIN endpoints.

- **One active profile:** DB partial unique index `uq_veterinarian_profiles_active_user (user_id) WHERE deleted_at IS NULL` + service check → `409 DUPLICATE_VETERINARY_PROFILE`; soft-deleted profiles are inactive. (User blocking interplay `is_owner_blocked` via `VeterinaryModerationPort.suspendByOwner/restoreByOwner` is wired for **M06**.)



### M04 Pharmacy Branch Security (Pharmacy module)



- **Role boundaries:** Public directory `GET /api/v1/pharmacies[/{id}]` is `permitAll` (GUEST + any role) but returns **only `APPROVED`, unblocked, non-deleted** branches; `PENDING`/`REJECTED` are hidden with `404`. Provider endpoints require `hasRole('PROVIDER')`. Admin endpoints require `hasRole('ADMIN')` at both URL (`/api/v1/admin/pharmacies/**`) and method level. No second authentication system; roles re-read from DB per request.

- **Multiple branches, strict ownership:** a PROVIDER may own many branches. Every provider read/update/resubmit loads the branch by id and verifies `branch.isOwnedBy(auth.userId)`; non-owned and unknown branches both return `404` so existence is not leaked. `providerUserId` is always taken from the verified security context, never from the body.

- **No client-controlled moderation:** `UpsertPharmacyBranchCommand` contains only owner-editable content; `approvalStatus`, `rejectionReason`, `reviewedBy`, `reviewedAt`, `providerUserId`, `isOwnerBlocked`, `deletedAt`, `id` are not accepted; unknown fields are ignored. Moderation transitions happen only inside ADMIN-only, transactional domain methods.

- **Provider cannot self-approve:** `PharmacyBranch.approve/reject` throws `403 FORBIDDEN` if `reviewerId == providerUserId`, independent of role checks.

- **Rejection:** `POST /admin/pharmacies/{id}/reject` requires a **meaningful** `reason` (non-blank, trimmed length ≥3, ≤2000) → else `400 VALIDATION_ERROR`; rejection reason shown only to the owner + admin.

- **Reapproval on sensitive edit:** any sensitive owner edit to an `APPROVED` branch returns it to `PENDING` (removed from public) until re-approved; editing `REJECTED` keeps it hidden until resubmission; `REJECTED → PENDING` only via `POST .../{id}/resubmit`.

- **Reviewer audit:** every approve/reject records `reviewedBy` (ADMIN `auth.userId`) + `reviewedAt` in the same transaction as the status change.

- **Location integrity:** `regionId` must exist, `districtId` must exist and belong to `regionId` (`LocationQueryPort.isDistrictInRegion`), checked on create + update; DB FKs to `regions`/`districts`.

- **Public DTO hygiene:** `PharmacyPublicDto` exposes no `providerUserId`, moderation fields, `isOwnerBlocked`, `deletedAt`, or internal IDs; admin-only `PharmacyModerationDto` is returned exclusively on ADMIN endpoints.

- **Owner blocking:** `PharmacyModerationPort.suspendByOwner/restoreByOwner` toggles `is_owner_blocked` on **every** active branch owned by the user (wired for **M06**).



### M06 Audit Foundation (M06.0 implemented)

- `moderation_actions` is append-only: `AdminAuditPort` is the only write contract, the repository exposes no update/delete, and a PostgreSQL trigger rejects `UPDATE`/`DELETE`.
- The actor comes from the authenticated principal (`CurrentUserProvider`), never from the client.
- Metadata is allowlist-validated (`previousStatus`, `newStatus`, `roles`, `applicationId`) and rejects credential/token/secret/contact-like values.
- Audit rows are written with `@Transactional(MANDATORY)` inside the moderated operation's transaction, so they commit or roll back together.
- `moderator_id` is `ON DELETE RESTRICT`; `target_id` is polymorphic with no FK so audit survives target deletion.
- Admin management APIs (user block/unblock, unified moderation, activity log) remain **planned** for M06.1–M06.5.

## 6. Resource Ownership Validation



1. **No Client-Supplied Owner IDs:** Create/update DTOs **never** accept `userId` or `ownerId` fields. Ownership is assigned on the server directly from `CurrentUserProvider.getUserId()`.

2. **Service-Layer Ownership Guard:** Every update, status transition, image upload/delete, or soft-delete use case loads the entity and explicitly verifies:

   ```java

   if (!entity.getUserId().equals(currentUserId)) {

       throw new AccessDeniedException("Resource does not belong to current user");

   }

   ```

   (Executed inside the owning module's application service before any state mutation.)

3. **Moderation Re-Trigger on Sensitive Edits:** If an owner edits an already-`APPROVED` VeterinarianProfile, PharmacyBranch, or LivestockListing (modifying text, phone, category, price, or address), the domain entity resets `approvalStatus` / `moderationStatus` back to `PENDING` so unmoderated content cannot bypass review.



---



## 6.1 Livestock (Marketplace) Security — *M05.2 IMPLEMENTED*



- **Roles:** create own listings = authenticated `USER` **or** `PROVIDER` (account not blocked, M02); **no** `ADMIN` self-posting; moderate = `hasRole('ADMIN')`. Public `GET /api/v1/livestock[/{id}]` returns only `APPROVED+ACTIVE`, unblocked, non-deleted.

- **Ownership / no IDOR:** `ownerUserId` from `CurrentUserProvider`, never body; every owner op re-verifies `isOwnedBy`; non-owned→`404`.

- **No client-controlled moderation:** `approvalStatus`/`moderationStatus`/`rejectionReason`/`reviewedBy`/`reviewedAt`/`isOwnerBlocked`/`deletedAt`/`id`/`ownerUserId` not accepted; transitions only in `@Transactional` ADMIN domain methods. Provider cannot self-approve. Sensitive edit→`PENDING`. Listing-status (`ACTIVE/SOLD/INACTIVE`) separate, no reapproval. Rejection meaningful reason.

- **Public DTO hygiene:** no owner id / moderation / audit / internal storage keys; photos only `id/url/displayOrder/isPrimary`.

- **Location:** `LocationQueryPort.isDistrictInRegion` + DB FKs.

- **Photos:** §7 conventions; ≤5; 5MB; magic bytes; don't trust client filename/MIME; `nosniff`; path-traversal; owner-only upload/remove; no unauthorized private access; orphan cleanup. **M05.2: `LivestockPhotoStoragePort` + `LocalLivestockPhotoStorageAdapter` (local FS; `nosniff`; no raw paths); no cloud; `FileStoragePort` not in code** (ADR-007 planned shared). **Checkpoint D:** the orphan sweeper is root-confined, never follows symlinks, honours a grace period and never deletes referenced files; the Docker named volume `livestock_photos` (owned by the non-root runtime user) persists binaries across restarts.

- **Owner block (M06):** `LivestockModerationPort.suspendByOwner/restoreByOwner` → `is_owner_blocked`, hides public.

- **Blocked accounts:** a `BLOCKED` user is rejected by `JwtAuthenticationFilter` on every request (`403 ACCOUNT_BLOCKED`), so they cannot create or modify listings even with a still-valid access token (verified by `LivestockApiIntegrationTest.blockedAccountCannotCreateOrModify`).

- **Owner soft-delete:** `DELETE /api/v1/my/livestock/{id}` is owner-only (`USER`/`PROVIDER`, non-owned → `404`, pure `ADMIN` → `403`, guest → `401`); after deletion the record is `404` for public, owner and admin reads/writes (see Checkpoint C tests).

- **Checkpoint C verification (M05.2):** API integration tests additionally verify that `PENDING`/`REJECTED`/`SOLD`/`INACTIVE`/soft-deleted/owner-blocked listings are hidden from the public list and detail (`404`), owner list scoping, admin queue status filtering, DTO validation, and region/district existence + consistency.

- `docs/M05_1_LIVESTOCK_FOUNDATION.md`. **Not implemented in M05.1.**



## 7. File Upload Security (Livestock Images)



Livestock listing image uploads (`POST /api/v1/livestock/{id}/images`) represent a primary attack surface and must enforce strict defense-in-depth:



1. **Authorization & Quota Checks Before Writing:**

   - Verify authenticated user owns the target `LivestockListing` and listing is not deleted.

   - Enforce maximum **5 images per listing**.

2. **Size Limits:**

   - Maximum **5 MB per image** and **25 MB per multipart request**, enforced both in Spring multipart config and file validator.

3. **MIME & Magic-Byte Validation:**

   - Never trust `Content-Type` header or filename extension alone.

   - Inspect file header magic bytes (e.g., via Apache Tika or direct byte-signature verification) to permit **only** `image/jpeg`, `image/png`, and `image/webp`. Reject SVGs, HTML, PDFs, or executables (`415 Unsupported Media Type` / `400 Bad Request`).

4. **Image Re-Encoding / Metadata Stripping (Recommended in M04):**

   - Decode and re-encode uploaded raster images (or strip EXIF metadata and normalize dimensions) using Java `ImageIO` / `Thumbnailator` before saving to neutralize polyglot payloads and remove GPS EXIF privacy leaks.

5. **Safe Storage & Path Traversal Prevention:**

   - Discard original client filename completely.

   - Generate UUID-based `storageKey` (e.g., `livestock/<listingId>/<uuid>.webp` or `.jpg`), validate resolved path stays strictly inside configured upload root directory (`normalizedPath.startsWith(uploadRoot)`).

   - Store outside application classpath / webroot in a dedicated Docker volume.

6. **Safe Serving Headers:**

   - Serve files via controlled download endpoint (`GET /api/v1/files/{key}` or Nginx static route) with:

     - `X-Content-Type-Options: nosniff`

     - `Content-Security-Policy: default-src 'none'`

     - `Cache-Control: public, max-age=86400` only for guest requests (guests can only reach publicly visible listing photos); authenticated owner/admin previews of hidden listings use `private, max-age=86400` (M05.2 Checkpoint H)



---



## 8. Transport, CORS & Configuration Security



- **HTTPS / TLS:** Terminated at reverse proxy (Nginx/Caddy in Docker deployment) in production; HSTS enabled on HTTPS.

- **Profile fail-closed (C2):** `application.yml` defaults to `prod` when `SPRING_PROFILES_ACTIVE` is unset. Local development explicitly sets `local` (docker-compose and `.env.example`), and `ProductionConfigurationGuard` rejects localhost/wildcard CORS, non-Secure cookies and `SameSite=None` in the prod profile.

- **CORS:** Explicit allowlist of configured frontend origin(s) (`CORS_ALLOWED_ORIGINS`), `allowCredentials = true` for refresh cookie flow, restricted methods (`GET, POST, PUT, PATCH, DELETE, OPTIONS`).

- **Secrets Management:** JWT signing keys, DB credentials, and initial admin bootstrap password are injected exclusively via environment variables—never committed to Git.

- **Error Masking:** Production `@RestControllerAdvice` never leaks stack traces, SQL errors, or internal class names to clients.
