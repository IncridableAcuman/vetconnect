# VetConnect — Security Design

## 1. Security Architecture Overview

VetConnect uses **Spring Security 6** (Spring Boot 3.x) with stateless **JWT Access Tokens** for API authentication, database-backed **opaque Refresh Tokens** with rotation for session continuity, and strict server-side **RBAC + Ownership Validation** on every protected operation.

Core security rule: **Never trust client-supplied identity, role, status, or ownership identifiers.** The authenticated user's `userId` and `roles` are always extracted from the verified server-side security context.

---

## 2. Authentication Flow

1. **Registration (`POST /api/v1/auth/register`):**
   - Accepts `phoneNumber` (`+998XXXXXXXXX`), `password`, `fullName`, optional `email`, and `accountType` (`USER` or `PROVIDER` only—`ADMIN` cannot be self-registered).
   - Validates password strength (minimum 8 chars, mixed complexity rules enforced via Bean Validation).
   - Hashes password with **BCrypt** (`BCryptPasswordEncoder`, strength `12`).
   - Creates `User` (`status = ACTIVE`) and assigns requested role (`USER` or `PROVIDER`, with `PROVIDER` also holding `USER` privileges or allowed livestock actions).
   - Returns JWT access token + refresh token (or user payload + tokens).

2. **Login (`POST /api/v1/auth/login`):**
   - Accepts `phoneNumber` and `password`.
   - Verifies password via constant-time `PasswordEncoder.matches`.
   - Rejects login if `user.status == BLOCKED` (`403 Forbidden` with code `ACCOUNT_BLOCKED`).
   - Issues short-lived **JWT Access Token** and creates a new hashed **Refresh Token** in `refresh_tokens`.

3. **Token Refresh (`POST /api/v1/auth/refresh`):**
   - Accepts refresh token (via `HttpOnly; Secure; SameSite=Lax` cookie or JSON body—see Section 3).
   - Hashes incoming token with SHA-256 and looks up active record in `refresh_tokens`.
   - Verifies token is not expired, not revoked, and owner `User.status == ACTIVE`.
   - **Rotation & Reuse Detection:** Marks the consumed refresh token as `revoked_at = NOW()` and issues a fresh access + refresh token pair. If an already-revoked token is replayed, revokes all active refresh tokens for that user immediately (theft mitigation).

4. **Logout (`POST /api/v1/auth/logout`):**
   - Revokes the presented refresh token (`revoked_at = NOW()`).

---

## 3. Token Lifecycle & Storage Strategy

| Token Type | Format | TTL | Storage (Server) | Storage (Client) |
| :--- | :--- | :--- | :--- | :--- |
| **Access Token** | Signed JWT (HS256 / RS256, 256-bit+ secret from env) | **15 minutes** | Stateless *(optionally verified against blocked-user check on mutations)* | In-memory JS variable (never `localStorage` for XSS defense) |
| **Refresh Token** | 256-bit CSPRNG opaque string | **14 days** | SHA-256 hash stored in `refresh_tokens` | `HttpOnly`, `Secure`, `SameSite=Lax` cookie scoped to `/api/v1/auth` |

### JWT Claims Payload
- `sub`: `userId` (UUID string)
- `roles`: array of role names (`["USER"]`, `["PROVIDER"]`, `["ADMIN"]`)
- `iat`, `exp`, `jti`
- **No sensitive PII** (no password hash, no email, no internal flags) inside JWT claims.

### Immediate Blocking Enforcement
When an `ADMIN` blocks a user:
1. `Identity` sets `users.status = 'BLOCKED'` and revokes all active rows in `refresh_tokens` for that `userId`.
2. `JwtAuthenticationFilter` (or an active-account check via a lightweight `IdentityQueryPort.isUserActive(userId)` check on authenticated requests) rejects any still-unexpired access token of a `BLOCKED` user with `401/403` (`ACCOUNT_BLOCKED`).
3. `Veterinary`, `Pharmacy`, and `Livestock` set `is_owner_blocked = true` so the user's profiles/listings immediately disappear from public endpoints.

---

## 4. Password Hashing & Credential Protection

- **Algorithm:** `BCrypt` (`BCryptPasswordEncoder` with cost factor `12`).
- **Validation:** Passwords must never be logged, serialized in DTO responses, or returned in error messages.
- **Password Change (`PUT /api/v1/users/me/password`):** Requires verifying `currentPassword` before setting `newPassword`, and revokes all existing refresh tokens for the user to force re-authentication on other devices.
- **Brute-Force Mitigation:** Basic IP/account login throttling (Spring filter / Bucket4j in-memory per-instance rate limiter or reverse-proxy rate limit; no Redis required in MVP) on `/api/v1/auth/login` and `/api/v1/auth/register`.

---

## 5. Authorization Rules & Access Matrix

### Role Hierarchy & Boundaries
- `GUEST`: Unauthenticated visitor (not a DB role). Read-only access to public approved resources and reference locations.
- `USER`: Authenticated livestock owner/buyer/seller. Can manage own user profile and own livestock listings. Can upgrade to `PROVIDER` via `POST /api/v1/users/me/become-provider`.
- `PROVIDER`: Authenticated veterinarian or pharmacy owner. Can manage own veterinarian profile / pharmacy profiles, plus all `USER` capabilities (own livestock listings).
- `ADMIN`: Platform moderator. Accesses `/api/v1/admin/moderation/**` and can view any profile/listing regardless of approval status for moderation review. `ADMIN` accounts are seeded or provisioned by database/CLI bootstrap—never via public registration.

### Endpoint Authorization Matrix

| Resource / Action | `GUEST` | `USER` | `PROVIDER` | `ADMIN` | Ownership Rule |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `GET /locations/**` | Allow | Allow | Allow | Allow | Public reference data |
| `POST /auth/register, login, refresh` | Allow | Allow | Allow | Allow | Public auth endpoints |
| `GET /users/me`, `PUT /users/me` | Deny | Own | Own | Own | Must match `auth.userId` |
| `GET /veterinarians`, `GET /veterinarians/{id}` | `APPROVED` only | `APPROVED` only | `APPROVED` or Own | All | Non-approved visible only to owner/admin |
| `POST/PUT/DELETE /veterinarians/**` | Deny | Deny | Own | Deny* | `profile.userId == auth.userId` |
| `GET /pharmacies`, `GET /pharmacies/{id}` | `APPROVED` only | `APPROVED` only | `APPROVED` or Own | All | Non-approved visible only to owner/admin |
| `POST/PUT/DELETE /pharmacies/**` | Deny | Deny | Own | Deny* | `profile.userId == auth.userId` |
| `GET /livestock`, `GET /livestock/{id}` | `APPROVED+ACTIVE` | `APPROVED+ACTIVE` or Own | `APPROVED+ACTIVE` or Own | All | Non-public visible only to owner/admin |
| `POST/PUT/PATCH/DELETE /livestock/**` | Deny | Own | Own | Deny* | `listing.userId == auth.userId` |
| `POST/DELETE/PATCH /livestock/{id}/images/**` | Deny | Own | Own | Deny* | `listing.userId == auth.userId` |
| `/api/v1/admin/moderation/**` | Deny | Deny | Deny | Allow | Strict `hasRole('ADMIN')` |

*\*Admins moderate resources through `/api/v1/admin/moderation/**`, not by mutating user-owned listing content directly.*

---

## 6. Resource Ownership Validation

1. **No Client-Supplied Owner IDs:** Create/update DTOs **never** accept `userId` or `ownerId` fields. Ownership is assigned on the server directly from `CurrentUserProvider.getUserId()`.
2. **Service-Layer Ownership Guard:** Every update, status transition, image upload/delete, or soft-delete use case loads the entity and explicitly verifies:
   ```java
   if (!entity.getUserId().equals(currentUserId)) {
       throw new AccessDeniedException("Resource does not belong to current user");
   }
   ```
   (Executed inside the owning module's application service before any state mutation.)
3. **Moderation Re-Trigger on Sensitive Edits:** If an owner edits an already-`APPROVED` VeterinarianProfile, PharmacyProfile, or LivestockListing (modifying text, phone, category, price, or address), the domain entity resets `approvalStatus` / `moderationStatus` back to `PENDING` so unmoderated content cannot bypass review.

---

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
     - `Cache-Control: public, max-age=86400`

---

## 8. Transport, CORS & Configuration Security

- **HTTPS / TLS:** Terminated at reverse proxy (Nginx/Caddy in Docker deployment) in production; HSTS enabled on HTTPS.
- **CORS:** Explicit allowlist of configured frontend origin(s) (`CORS_ALLOWED_ORIGINS`), `allowCredentials = true` for refresh cookie flow, restricted methods (`GET, POST, PUT, PATCH, DELETE, OPTIONS`).
- **Secrets Management:** JWT signing keys, DB credentials, and initial admin bootstrap password are injected exclusively via environment variables—never committed to Git.
- **Error Masking:** Production `@RestControllerAdvice` never leaks stack traces, SQL errors, or internal class names to clients.
