# BGP SmartRoute

Phase 0 establishes the technical baseline for the BGP SmartRoute platform described in [FSD.md](/Users/yenchoi/Documents/Dev Local/BGPSmartroute/FSD.md) and [plan.md](/Users/yenchoi/Documents/Dev Local/BGPSmartroute/plan.md).

The initial architecture choices in this repository are:

- Backend: Go HTTP API using the standard library for the first service boundary.
- Frontend: React with Vite and TypeScript for the dashboard and admin UI.
- Database: PostgreSQL 16 with a first-party schema migration. TimescaleDB is explicitly deferred until measurement-volume data justifies it.
- Initial router support: Cisco IOS-XE and FRRouting.
- Secrets strategy: secret references in PostgreSQL, resolved by a provider abstraction. Local development uses environment variables; production uses an external secret manager.

## Repository Layout

- `backend/` Go API scaffold and future collector or analysis services.
- `frontend/` React dashboard shell.
- `db/migrations/` PostgreSQL schema migrations.
- `docs/` Architecture, API, deployment, and security baselines.

## Phase 0 Deliverables

- [docs/architecture.md](/Users/yenchoi/Documents/Dev Local/BGPSmartroute/docs/architecture.md)
- [docs/deployment.md](/Users/yenchoi/Documents/Dev Local/BGPSmartroute/docs/deployment.md)
- [docs/security.md](/Users/yenchoi/Documents/Dev Local/BGPSmartroute/docs/security.md)
- [docs/api/openapi.yaml](/Users/yenchoi/Documents/Dev Local/BGPSmartroute/docs/api/openapi.yaml)
- [db/migrations/0001_initial_schema.sql](/Users/yenchoi/Documents/Dev Local/BGPSmartroute/db/migrations/0001_initial_schema.sql)

## Local Development

1. Copy `.env.example` to `.env` and adjust values as needed.
2. Start PostgreSQL with `docker compose up -d db`.
3. Run the backend with `cd backend && go run ./cmd/api`.
4. Install frontend dependencies with `cd frontend && npm install`.
5. Start the frontend with `cd frontend && npm run dev`.

The backend exposes `GET /healthz` and `GET /api/v1/meta` as Phase 0 verification endpoints.