# VetConnect

VetConnect is a Modular Monolith web platform connecting livestock owners in Uzbekistan with veterinary professionals, veterinary pharmacies, and livestock buyers and sellers.

## Technology Stack

- **Backend:** Java 21, Spring Boot 3.4, Gradle 8.10, Spring Web, Spring Data JPA, Spring Security, Bean Validation, Spring Boot Actuator, PostgreSQL 16+, Liquibase, ArchUnit, JUnit 5, Testcontainers
- **Frontend:** React 18, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui, React Router, TanStack Query, React Hook Form, Zod, Vitest + React Testing Library
- **Infrastructure:** Docker, Docker Compose, Nginx

## Repository Structure

```text
vetconnect/
├── backend/                  # Spring Boot modular monolith (Java 21 + Gradle)
│   ├── src/main/java/com/vetconnect/
│   │   ├── shared/           # Technical utilities, API envelopes, exceptions, geo kernel
│   │   ├── identity/         # Identity module (api, application, domain, infrastructure)
│   │   ├── veterinary/       # Veterinary module
│   │   ├── pharmacy/         # Pharmacy module
│   │   ├── livestock/        # Livestock module
│   │   └── moderation/       # Moderation module
│   ├── src/main/resources/db/changelog/  # Liquibase migrations & Uzbekistan geo seed
│   └── Dockerfile
├── frontend/                 # React + TypeScript SPA (simplified Feature-Sliced Design)
│   ├── src/
│   │   ├── app/
│   │   ├── pages/
│   │   ├── widgets/
│   │   ├── features/
│   │   ├── entities/
│   │   └── shared/
│   └── Dockerfile
├── infrastructure/
│   └── docker/               # Reverse-proxy & container config
├── docs/                     # Architecture & planning documentation
├── docker-compose.yml
├── render.yaml               # Render Blueprint (backend + frontend web services)
├── .env.example
└── README.md
```

## Prerequisites

- **Java 21** (JDK 21)
- **Node.js 22+** and **npm 10+**
- **Docker** and **Docker Compose** (required for containerized services and Testcontainers)

## Environment Configuration

Copy `.env.example` to `.env` and set local credentials before running the application:

```bash
cp .env.example .env
```

Key environment variables:
- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`
- `SPRING_PROFILES_ACTIVE` (`local`, `test`, or `production`/`prod`)
- `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`
- `CORS_ALLOWED_ORIGINS`
- `VITE_API_BASE_URL`, `VITE_APP_NAME`, `FRONTEND_PORT`

Never commit `.env` or actual secrets to version control.

## Running with Docker Compose

Start PostgreSQL, backend, and frontend together:

```bash
docker compose up --build
```

Stop containers (preserving PostgreSQL volume):

```bash
docker compose down
```

Stop and remove volumes:

```bash
docker compose down -v
```

Once running:
- Frontend: `http://localhost:5173`
- Backend Health Check: `http://localhost:8080/actuator/health`
- API Health Envelope: `http://localhost:8080/api/v1/health`
- Uzbekistan Regions Reference: `http://localhost:8080/api/v1/locations/regions`

## Deploying to Render

`render.yaml` defines the Render Blueprint: a `backend` Docker web service and a
`frontend` Docker web service (nginx proxies `/api/` to the backend over the
private network). The backend runs on the paid `0.5c-512mb` plan ($7/month)
because Render Free web services cannot receive private traffic; the frontend
can stay Free. PostgreSQL and livestock photo storage use Neon (S3-compatible
object storage). See [docs/DEPLOYMENT_RENDER.md](docs/DEPLOYMENT_RENDER.md) for
the required environment variables and step-by-step instructions, and
[docs/audit/R22_RENDER_ARCHITECTURE_DECISION_REPORT.md](docs/audit/R22_RENDER_ARCHITECTURE_DECISION_REPORT.md)
for the architecture comparison.

Object storage is selected with `LIVESTOCK_STORAGE_TYPE` (`local` by default,
`s3` for Neon) plus `S3_BUCKET` and the standard `AWS_*` variables.

## Local Development Setup

### 1. Start PostgreSQL
```bash
docker compose up -d postgres
```

### 2. Run Backend
The default Spring profile is now `prod` (fail-closed). For local work explicitly
activate `local`, which loads `../.env` if present:
```bash
cd backend
SPRING_PROFILES_ACTIVE=local ./gradlew bootRun
```
*(If port `5432` is already occupied on your machine by a local PostgreSQL service, update `POSTGRES_PORT` and `DB_URL` in `.env`, e.g. to `5433`.)*

### 3. Run Frontend
```bash
cd frontend
npm install
npm run dev
```

## Testing & Verification Commands

### Backend
```bash
cd backend
./gradlew test              # Runs ArchUnit, unit tests, Liquibase & PostgreSQL Testcontainers tests
./gradlew build             # Full compilation, tests, and executable JAR packaging
```

### Frontend
```bash
cd frontend
npm run typecheck           # Strict TypeScript check
npm run test                # Vitest + React Testing Library rendering tests
npm run build               # Production TypeScript + Vite build
```

## Architecture Documentation

All architectural specifications and decision records live in `docs/`:
- [Project Overview](docs/PROJECT_OVERVIEW.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [API Design](docs/API_DESIGN.md)
- [Security Design](docs/SECURITY.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [Architecture Decision Records](docs/ARCHITECTURE_DECISIONS.md)
