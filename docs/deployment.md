# Deployment and Environment Strategy

## Environments

### Local

- PostgreSQL runs in Docker Compose.
- Backend and frontend run directly on the developer machine.
- Secrets come from environment variables or a local development secret file ignored by Git.

### Staging

- Single logical deployment matching production topology at smaller scale.
- PostgreSQL managed separately from the app process.
- Secrets resolved from a managed secret store.
- Router access limited to test devices or sanitized CLI fixtures.

### Production

- Backend deployed as a stateless service instance set.
- Frontend served as static assets behind a reverse proxy or CDN.
- PostgreSQL backed up regularly and isolated on a private network.
- Secret manager required. Raw credentials are not committed or stored in plain text.

## Configuration Surface

- `APP_ENV`: runtime environment name.
- `HTTP_ADDR`: backend listen address.
- `DATABASE_DSN`: PostgreSQL connection string.
- `APP_MASTER_KEY`: application-level encryption key for local secret handling.
- `FRONTEND_ORIGIN`: allowed browser origin for API access.

## Provisioning Rules

- Schema changes are migration-driven.
- Environment configuration is explicit and reproducible from tracked files.
- Local bootstrap requires only Docker, Node.js, and Go.
- The same schema migration set is used across local, staging, and production.

## Initial Delivery Topology

```mermaid
flowchart TD
    Browser --> Frontend
    Frontend --> ReverseProxy
    ReverseProxy --> API
    API --> PostgreSQL
    API --> SecretManager
    API --> Routers
```

## Backup Baseline

- Database backups are zip-compressed logical backups.
- Router configuration snapshots are stored separately from database backup payloads, then referenced by metadata.
- Backup and restore actions are audit logged.