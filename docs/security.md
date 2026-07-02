# Security and RBAC Baseline

## Authentication and Authorization

- The API is the policy enforcement point.
- Role-based access control starts with three roles: `admin`, `operator`, and `viewer`.
- Sensitive actions require an authenticated user with the relevant role and produce an audit entry.

## Secret Handling

- Router passwords and SSH private keys are represented by secret references in the database.
- Local development may resolve references from environment variables.
- Staging and production must use an external secret manager.
- The backend is responsible for decrypting or resolving secrets and never returns them through API responses.

## Audit Requirements

- Audit all router create or update operations.
- Audit credential changes and secret reference changes.
- Audit backup creation, download, restore, and user-management events.
- Store actor, action, target resource, and structured metadata.

## Network and Transport Controls

- Router communication uses SSH.
- Browser-to-API traffic must use HTTPS outside local development.
- PostgreSQL access should be private to the backend network path.

## MVP Security Decisions

- Password authentication is supported only through secret references.
- Key-based authentication is the preferred production mode.
- The frontend receives only masked credential metadata.
- Session or token issuance is deferred to the authentication implementation selected in Phase 1, but the role model and audit schema are fixed in Phase 0.