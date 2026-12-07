# VetConnect — Database Audit (READ-ONLY)

Source: `docs/PROJECT_READINESS_AUDIT.md` section 5 plus Liquibase changelogs.

## Tables

12 domain + 2 Liquibase: `regions`, `districts`, `roles`, `users`, `user_roles`, `refresh_tokens`, `provider_applications`, `veterinarian_profiles`, `pharmacy_branches`, `livestock_listings`, `livestock_listing_photos`, `moderation_actions`.

## Reference data

14 regions, 175 districts seeded and verified.

## Constraints

- Non-null/FK: all ownership and location FKs present; 0 orphans.
- Check constraints: statuses, price ≥0, quantity 1–10000, age 0–600, weight ≥0, currency=UZS, photo size/type/order.
- Uniqueness: phone, email (case-insensitive), role name, one active vet profile per provider, one PENDING provider application per user, one primary photo per listing, photo `(listing_id, display_order)` unique.
- Partial indexes: public-visibility for vet/pharmacy/livestock; moderation queue indexes.
- Soft delete: `deleted_at` on profiles/branches/listings, filtered from all queries.
- Audit: `moderation_actions` append-only trigger rejects UPDATE/DELETE; moderator FK `ON DELETE RESTRICT`.
- Migration state: all 15 changeSets EXECUTED; `ddl-auto: validate`.

## Seed data requirements

Development-only seeding via `dev-seed` Spring profile (see `backend/src/main/java/com/vetconnect/devseed/`). Idempotent, no duplicates. Counts verified post-seed (users 27, vet 10, pharmacy 12 branches, livestock 35, applications 14, moderation 54).

## No destructive behavior

No table DROP/TRUNCATE; constraints not weakened; append-only audit untouched.
