# Phase 0 Architecture Baseline

## Initial Support Decisions

- First supported routers: Cisco IOS-XE and FRRouting.
- Collection transport: SSH only.
- Database: PostgreSQL 16.
- Time-series extension: TimescaleDB deferred until Phase 2 load data proves a need.

## System Topology

```mermaid
flowchart LR
    UI[React Dashboard and Admin UI] --> API[Go API Service]
    API --> DB[(PostgreSQL)]
    API --> SECRETS[Secret Provider]
    API --> COLLECTOR[Route Collector Module]
    API --> ANALYZER[Measurement and Summary Module]
    COLLECTOR --> ROUTERS[Supported Routers over SSH]
    ANALYZER --> ROUTERS
```

## Service Boundaries

| Component | Responsibility | Phase 0 Decision |
| --- | --- | --- |
| API service | REST endpoints, RBAC enforcement, job orchestration, audit logging | Single Go service using internal packages and stdlib HTTP |
| Collector module | Router authentication, command execution, route snapshot parsing | Kept as an internal backend module in the first release |
| Analyzer module | Measurement scheduling, summary generation, status tracking | Kept as an internal backend module in the first release |
| Frontend | Dashboard, settings, status, diagnostics, backups UI | React + Vite + TypeScript |
| Database | Relational system of record for config, summaries, history, and audit | PostgreSQL with migration-driven schema |
| Secret provider | Resolve password or SSH key references without storing raw secrets in tables | Provider abstraction, env-backed in dev, external manager in staging or prod |

## API Boundary Rules

- The frontend only talks to the API service.
- Router sessions and raw CLI outputs are never exposed directly to the browser.
- The API owns credential resolution, RBAC checks, audit entries, and orchestration.
- Collector and analyzer code operate behind interfaces so they can move to workers in a later phase without changing the frontend contract.

## Data Model Summary

- `routers`: router definitions, vendor metadata, operational tuning, and secret references.
- `discovered_upstream_interfaces`: source networks discovered after successful onboarding.
- `route_snapshots` and `route_entries`: routing table collections and parsed route data.
- `measurement_jobs` and `ping_measurements`: job lifecycle and latency results.
- `latest_network_summaries`: one current optimization record per prefix.
- `diagnostic_runs`, `configuration_snapshots`, `database_backups`: operational support and history.
- `users`, `roles`, `user_roles`, `audit_logs`: authentication or authorization baseline and sensitive-change traceability.

## Deferred Items

- Automatic traffic engineering remains out of scope.
- TimescaleDB remains deferred pending confirmed ingestion pressure.
- Distributed workers remain deferred until Phase 6.