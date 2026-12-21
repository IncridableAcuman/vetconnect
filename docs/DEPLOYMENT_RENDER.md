# Deploying VetConnect on Render

VetConnect runs on Render as two Docker web services in one workspace/region,
with managed data services in Neon:

| Piece | Where | Notes |
| --- | --- | --- |
| Spring Boot API | Render web service `backend` | `backend/Dockerfile`, **paid** `0.5c-512mb` |
| React SPA + nginx | Render web service `frontend` | `frontend/Dockerfile`, Free plan |
| PostgreSQL | Neon | pooled connection string |
| Livestock photo storage | Neon Object Storage | S3-compatible bucket |

The frontend nginx proxies `/api/` to the backend over Render's private
network (`http://backend:8080`), so the browser talks to a single origin and
the refresh cookie stays `SameSite=Lax`. Keep the backend service named
`backend`; `infrastructure/docker/nginx.conf` resolves that hostname.

## Why the backend is paid

Render **Free** web services *cannot receive* private network traffic. The
frontend nginx proxy reaches the backend privately, so the backend must run on
a paid plan (`0.5c-512mb`, $7/month). A Free service *can send* private traffic,
so the frontend may stay Free. Without this, the frontend gets 502/504 from the
proxy.

The cheaper-looking alternative (Render Static Site + public backend) is **not
safe on `*.onrender.com`**: `onrender.com` is a Public Suffix List entry, so
`frontend.onrender.com` and `backend.onrender.com` are different *sites*, and a
`SameSite=Lax` refresh cookie is not sent on cross-site fetches. It only works
with two same-site custom domains (for example `app.example.com` and
`api.example.com`). See
`docs/audit/R22_RENDER_ARCHITECTURE_DECISION_REPORT.md`.

## 1. Prerequisites

- A Render account with this repository connected.
- A Neon project with:
  - a PostgreSQL database (the pooled connection string),
  - an object storage bucket (for example `uploads`),
  - an S3 credential with `storage:read` and `storage:write` scopes.
- Render region `ohio` (Neon is in `us-east-2`); both services must share a
  workspace and region for private networking.

## 2. Values to provide

`render.yaml` contains only non-secret values. These are requested in the
Render Dashboard when the Blueprint is created (`sync: false`):

| Key | Service | Value |
| --- | --- | --- |
| `DB_PASSWORD` | backend | Neon database role password |
| `AWS_ACCESS_KEY_ID` | backend | Neon credential `token_id` (`nak_live_...`) |
| `AWS_SECRET_ACCESS_KEY` | backend | Neon `s3_secret_access_key` (`nsk_live_...`) |

Render generates `JWT_SIGNING_SECRET` automatically. Never commit any of
these secrets; `.env` is gitignored.

Already set in `render.yaml`:

- `DB_URL` (Neon pooler host + `sslmode=require&channelBinding=require`),
- `DB_USERNAME=neondb_owner`,
- `S3_BUCKET=uploads`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION=us-east-2`,
- `LIVESTOCK_STORAGE_TYPE=s3`, `S3_FORCE_PATH_STYLE=true`,
- `SPRING_PROFILES_ACTIVE=prod`, `PORT=SERVER_PORT=8080`,
- `CORS_ALLOWED_ORIGINS=https://frontend.onrender.com` (update to the real URL),
- `PASSWORD_RESET_FRONTEND_BASE_URL=https://frontend.onrender.com`,
- `REFRESH_COOKIE_SECURE=true`, `REFRESH_COOKIE_SAME_SITE=Lax`,
- `MANAGEMENT_ENDPOINTS_WEB_EXPOSURE_INCLUDE=health` (metrics stay closed).

## 3. Deploy

1. Push the repository to the branch Render watches (only with the owner's
   approval).
2. In Render: **New > Blueprint**, select the repository. Render reads
   `render.yaml`.
3. Enter the three secret values from the table above.
4. Apply the Blueprint. Render builds both images and starts the services.
5. Wait for the backend health check (`/actuator/health`) to pass. Liquibase
   applies the schema on first boot (`ddl-auto: validate`).

## 4. After the first deploy

- Open the `frontend` service URL. If it is not
  `https://frontend.onrender.com` (Render can suffix the subdomain when the
  name is taken), update `CORS_ALLOWED_ORIGINS` **and**
  `PASSWORD_RESET_FRONTEND_BASE_URL` on the backend to the real origin and
  redeploy.
- Optional: provision the first admin by setting `ADMIN_BOOTSTRAP_*` once,
  deploying, then setting `ADMIN_BOOTSTRAP_ENABLED=false` again.
- Verify uploads: create a listing with a photo and confirm the object appears
  in the Neon bucket under `livestock/<listing-id>/`.
- For a custom domain, add it to the frontend service and update the two origin
  variables. Keep the API behind the same origin.

## 5. Operational notes

- **Free frontend plan**: the frontend web service spins down after 15 minutes
  of inactivity (cold start ~1 minute) and shares 750 instance hours per
  workspace per month. The backend is paid and stays warm. Upgrade the
  frontend to `0.5c-512mb` as well ($14/month total) if cold starts matter.
- **Storage**: photos are served only through authorized API endpoints; the
  bucket stays private. The local orphan sweeper is disabled for S3
  (`LIVESTOCK_CLEANUP_ENABLED=false`).
- **Password reset**: the prod profile defaults to `PASSWORD_RESET_DELIVERY=none`
  because no mail provider is configured. Set a real sender before relying on
  password recovery.
- **Rate limiting**: `RATE_LIMIT_TRUSTED_PROXY=true` is safe on Render because
  the right-most `X-Forwarded-For` hop is appended by Render's edge.
- **Logs**: `docker logs` output goes to the Render log stream; health probes
  are exposed at `/actuator/health`.

## 6. Rollback

Render Dashboard → service → **Rollback** to the previous successful deploy.
`render.yaml` changes can be reverted and re-synced. The Neon database is not
touched by a rollback; Liquibase is forward-only, so a bad migration requires
stopping the service and restoring a Neon branch with the owner's approval.
