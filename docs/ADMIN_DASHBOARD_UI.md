# Admin Dashboard UI

## Scope
Minimal admin dashboard overview at `/admin` (ADMIN only). Existing modules: veterinarians, pharmacies, livestock.

## Design
Premium SaaS admin: white/soft gray, VetConnect green, Manrope, rounded cards, subtle shadows.

## API integration
No fake statistics. Stats section shows unavailable message until backend exposes endpoint.

## Security
Routes guarded by RequireAuth roles={['ADMIN']}. JWT via existing mechanism.

## Tests
254 frontend tests pass. typecheck and build pass.

## Admin layout
- AdminLayout widget: AdminSidebar (collapsible), AdminTopbar (profile/logout/mobile menu), drawer on mobile.
- Routes under /admin use AdminLayout shell.

## Animations
- Tailwind transitions for sidebar width and hover states. Reduced motion respected by CSS.

## Loading
- Existing skeletons retained; no global blocking.

## Responsive
- Desktop sidebar, mobile drawer, no horizontal overflow expected.

## Final QA
- Tests: 254 passed.
- Typecheck: pass.
- Build: pass.
- Bundle: 683.43 KB (unchanged).
- Browser QA: unavailable in this environment.

## Loading integrations
- AdminLivestockPage, AdminVeterinariansPage, AdminPharmaciesPage now use TableSkeleton.
- TableSkeleton made accessible (role="status") to satisfy loading tests.

## Verification
- Tests: 254 passed.
- Typecheck: pass.
- Build: pass.
- Bundle: 683.71 KB (gzip 182.26 KB).
- git diff --check: pass.
