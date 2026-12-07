# VetConnect — Backend Audit (READ-ONLY)

Source: `docs/PROJECT_READINESS_AUDIT.md` sections 3, 6, 7, 9, 11–13 plus direct source inspection.

## Architecture

Hexagonal modular monolith. Modules: identity, veterinary, pharmacy, livestock, moderation, shared, admin. Layers per module: `api` / `application` / `domain` / `infrastructure`. Cross-module ports: `IdentityQueryPort`, `VeterinaryModerationPort`, `PharmacyModerationPort`, `LivestockModerationPort`, `AdminAuditPort`. Ownership derived from authenticated principal; DTOs exclude owner/moderation fields. Domain aggregates enforce transitions.

## Endpoint inventory

See master audit §3.2. All verified to exist. Shared, identity, veterinary, pharmacy, livestock, moderation, admin identity endpoints.

## Validation & errors

Bean Validation on DTOs; domain invariants (price/quantity/age/weight, rejection reason ≥3, reviewer≠owner); location consistency; uniform `ApiResponse`; `GlobalExceptionHandler` → `ApiErrorResponse` with correlation id. Live: `403` USER→admin, `400 INVALID_PARAMETER` for vet `status=ALL`.

## File storage

`LocalLivestockPhotoStorageAdapter`: UUID keys, magic-byte verification (png/jpeg/webp), 5 MB cap, path confinement, served via controlled endpoint with nosniff + cache headers. Seeded photo verified HTTP 200, image/png, 16355 bytes.

## Security

JWT 15 min + opaque refresh (SHA-256, rotation, family reuse detection), cookie scoped to `/api/v1/auth`, SameSite, CSRF header, BCrypt strength 12, stateless, `@PreAuthorize`, ADMIN-only URL rule, timing-equalized login, blocked-account handling, admin bootstrap via env. Missing: password reset, phone verification, 2FA, rate limiting.

## Tests

`./gradlew test` → 325 tests, 1 failed (`ModularArchitectureTest`, 30 violations in uncommitted `AdminDashboardService` injecting repositories directly).

## Critical backend issues

1. ArchUnit module-boundary violation in `AdminDashboardService` (blocks green build).
2. Moderation audit only recorded for provider applications; vet/pharmacy/livestock approve/reject leave no `moderation_actions` row.
3. Admin vet "ALL" status filter returns 400 (endpoint binds enum directly).
4. Admin user management has no HTTP surface (`UserModerationService` exists but no controller).
5. Three duplicate `ApprovalStatus` enums.

## Technical debt

See master audit §12.

## M06.1 stabilization update

ArchUnit `ModularArchitectureTest` now passes; `AdminDashboardService` coordinates
exclusively through `IdentityAdminQueryPort`, `VeterinaryModerationPort`,
`PharmacyModerationPort`, `LivestockModerationPort` and the moderation module's own
`ModerationActionRepository`. Full backend suite: 325+ tests green.
