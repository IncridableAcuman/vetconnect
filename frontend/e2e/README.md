# VetConnect Browser E2E (Playwright) — run procedure

Real-browser tests against a **real, isolated** backend. The normal
development database/containers are never used or modified.

## 1. Start the isolated E2E backend

From the repository root (separate Compose project `vetconnect-e2e`,
database `vetconnect_e2e`, ports 55432/58080, short access-token TTL so the
automatic-refresh journey is deterministic, bootstrap admin):

```bash
export POSTGRES_DB=vetconnect_e2e
export POSTGRES_USER=vetconnect_e2e_user
export POSTGRES_PASSWORD=e2eTestOnlyPassword123
export POSTGRES_PORT=55432
export SERVER_PORT=58080
export FRONTEND_PORT=55173
export JWT_SIGNING_SECRET=e2e-only-signing-secret-with-32plus-bytes
export JWT_ACCESS_TOKEN_TTL=PT30S
export CORS_ALLOWED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
export ADMIN_BOOTSTRAP_ENABLED=true
export ADMIN_BOOTSTRAP_PHONE_NUMBER=+998900000001
export ADMIN_BOOTSTRAP_PASSWORD=E2eAdmin123
export ADMIN_BOOTSTRAP_FIRST_NAME=E2E
export ADMIN_BOOTSTRAP_LAST_NAME=Admin

docker compose -p vetconnect-e2e -f docker-compose.yml -f docker-compose.e2e.yml up -d --build postgres backend
curl -s http://127.0.0.1:58080/actuator/health   # wait for {"status":"UP"}
```

`docker-compose.e2e.yml` only renames the containers
(`vetconnect-e2e-postgres`/`-backend`) so the isolated project cannot
collide with development containers. Liquibase migrations run on backend
startup; health `UP` means migrations completed.

## 2. Install browser (once)

```bash
cd frontend
npm install            # installs @playwright/test (devDependency)
npx playwright install chromium
```

## 3. Run tests (sequentially, workers=1 is configured)

```bash
cd frontend
npm run test:e2e                                  # all projects
npx playwright test --project=desktop             # business journeys (1440x900)
npx playwright test --project=mobile-390          # responsive smoke only
```

Playwright starts the Vite dev server itself (`webServer`, port 5173)
pointed at the E2E backend via `VITE_API_BASE_URL`. It never starts a
backend. If port 5173 is already in use, stop that process first
(`reuseExistingServer: false`).

Optional overrides: `E2E_BASE_URL`, `E2E_API_BASE_URL`, `E2E_ADMIN_PHONE`,
`E2E_ADMIN_PASSWORD`.

## 4. Stop the isolated backend

```bash
docker compose -p vetconnect-e2e -f docker-compose.yml -f docker-compose.e2e.yml down
# Full reset of E2E data only (never touches development volumes):
docker compose -p vetconnect-e2e -f docker-compose.yml -f docker-compose.e2e.yml down -v
```

Test users/listings are created fresh per test with unique phone numbers
and titles, so no inter-test cleanup is required; the isolated volume can
be dropped at any time with the command above.
