Project Proposal: BGP Route Performance Monitoring and Optimization Platform

Version: Phase-aligned draft v0.2

1. Overview

- Background
  - The network currently relies on manual traffic engineering techniques, including AS Path Prepending, to influence BGP routing decisions across multiple upstream providers.
  - These techniques work, but there is no automated mechanism to continuously validate whether traffic is using the optimal upstream or to quantify how much routing is suboptimal.
  - The goal of this project is to build a platform that continuously measures upstream performance, visualizes routing efficiency, and provides actionable insight for traffic engineering.

- Problem Statement
  - No automated visibility into upstream performance.
  - Manual validation of route optimization.
  - No historical reporting of routing performance.
  - Difficulty identifying degraded or suboptimal prefixes.
  - No automated escalation when traffic becomes suboptimal.
  - Limited visualization of optimization across the routing table.

- Project Objectives
  - Retrieve the active BGP routing table.
  - Identify preferred upstream paths.
  - Measure latency across each upstream.
  - Compare upstream performance.
  - Store historical measurements.
  - Calculate optimization percentages.
  - Visualize routing performance interactively.
  - Provide reporting for network operations.
  - Create a foundation for future automation of traffic engineering.

- Current Repository Baseline
  - Phase 0 scaffolding is already in place for the backend, frontend, database migrations, and supporting docs.
  - The backend is a Go HTTP API using the standard library (`net/http`) with an in-memory, thread-safe store seeded with mock data (3 routers, 4 interfaces, 3 jobs). No database connection is wired in yet.
  - The frontend is React 18 with Vite 5 and TypeScript 5, using D3.js 7 for the sunburst visualization and lucide-react for icons.
  - PostgreSQL 16 is the baseline datastore, with TimescaleDB deferred until measurement volume justifies it. The database schema (14 tables) is defined in migrations but not yet connected to the backend.
  - Initial router support is Cisco IOS-XE and FRRouting (validated as `cisco-ios-xe` or `frr` in the API).
  - The current API surface exposes 27 endpoints covering health, metadata, dashboard summary, sunburst, full router CRUD, router enable/disable, private key management (set/delete/test), interface CRUD, autoconfig/undo, jobs, diagnostics (list/run), configuration snapshots, and database backups (list/create).
  - The OpenAPI specification (`docs/api/openapi.yaml`) is a Phase 0 draft documenting only 3 endpoints (`/healthz`, `/api/v1/meta`, `/api/v1/routers` GET+POST) and needs expansion to cover the full API surface.
  - Navigation uses a sidebar layout (240px) with 6 pages organized in 3 groups: Monitoring (Dashboard, Status), Analysis (Route Sunburst, Looking Glass), Configuration (Settings, Backups).
  - RBAC is designed in the database schema (roles, users, user_roles tables with admin/operator/viewer seeded roles) but is NOT yet implemented in the API (no auth middleware) or the UI (Users/Roles sub-tab is a placeholder).

- Success Criteria
  - Retrieve the live BGP routing table.
  - Measure latency across all configured upstreams.
  - Identify optimal and suboptimal routes.
  - Store historical performance data.
  - Display optimization metrics in near real time.
  - Visualize route health using an interactive D3.js sunburst.
  - Support drill-down from /8 to /24.
  - Show the percentage of optimized versus suboptimal routing.
  - Support future automation of traffic engineering in a later phase.

2. Scope

- In Scope
  - Collect BGP routing information from routers over SSH.
  - Parse route attributes from router CLI output.
  - Select representative destinations for prefixes.
  - Measure latency from each upstream to each selected destination.
  - Store current and historical measurements in a database.
  - Provide reporting, diagnostics, and operational management through the UI.

- Out of Scope for Initial Delivery
  - Automatic route changes or automated traffic engineering decisions.
  - SNMP-based collection, unless added in a later phase.
  - Non-BGP routing protocols.

3. System Model

- High-Level Flow
  - Routers -> Collector -> Database -> Analysis Engine -> API -> User Interface

- Core Entities
  - Router configuration: login details and provider metadata for each upstream router.
  - Discovered upstream interface: a ping source network discovered from the router table.
  - Network summary: the latest per-network optimization state and latency summary.
  - Ping measurement: an individual measurement record with timing and loss metrics.
  - Configuration snapshot: a saved router configuration copy captured on schedule.
  - Diagnostic result: the output from ping, traceroute, or BGP lookup actions.

4. Functional Requirements

- Discovery and Routing Collection
  - Connect to routers via SSH.
  - Execute CLI commands to retrieve the routing table.
  - Support router commands such as:
    - show ip bgp
    - show bgp ipv4 unicast
  - Parse at minimum:
    - Network prefix
    - Next hop
    - Preferred route indicator (> )
    - AS Path
    - Local Preference
    - MED
    - Upstream
  - When a router is successfully authenticated, automatically pull the routing table.
  - Auto-discover upstream interfaces from the routing table.
  - Treat discovered upstream interfaces as source networks for ping jobs.
  - Store interface metadata for each discovered interface:
    - Provider
    - Type, such as Peer or Transit
    - Bandwidth in Mbps

- Measurement Execution
  - Select a representative IP address for each routed network.
  - Prefer a reachable host within the prefix when available.
  - Support configurable address selection methods.
  - Ping each selected destination for every upstream.
  - Use the source IP corresponding to the upstream interface.
  - Run multiple probes per destination, with a default of 3.
  - Collect:
    - Average latency
    - Minimum latency
    - Maximum latency
    - Packet loss
    - Jitter, if enabled
  - Support configurable parallel execution.
  - Control the number of simultaneous pings.
  - Allow worker counts such as 100, 250, 500, and 1000.
  - Make the time between pings configurable to avoid overwhelming routers or links.

- Data Storage and Retention
  - Store route snapshots and ping measurements in a database.
  - Suggested route fields:
    - Prefix
    - Prefix length
    - Next hop
    - Upstream
    - ASN
    - Preferred route
    - Default BGP provider
    - Last latency average
    - Optimization status
    - Timestamp
  - Suggested ping result fields:
    - Timestamp
    - Prefix
    - Source interface
    - Destination
    - RTT min
    - RTT avg
    - RTT max
    - Packet loss
  - Store one latest summary record per network so the dashboard can show the current default provider, the latest average latency, whether the network is optimized, and the time of the latest measurement.
  - Retain historical data for weekly, monthly, and custom time ranges.
  - Support trend analysis.
  - PostgreSQL is the recommended primary database for route snapshots, measurement history, summary records, and reporting data.
  - TimescaleDB may be used as an extension on PostgreSQL if time-series ingestion and historical query performance need to be optimized.
  - The database should support indexing and time-based partitioning for high-volume ping records.

- Reporting and Visualization
  - Display overall optimization percentage.
  - Display optimization percentage by upstream.
  - Display suboptimal routing percentage.
  - Display upstream comparison by average RTT.
  - Display upstream optimization breakdown by provider.
  - The Dashboard page shows 4 KPI cards: optimized percentage, suboptimal percentage, total routes, and upstream count.
  - The Dashboard page shows an upstream list with progress bars for each provider.
  - Example summary:
    - Optimized routes: 92%
    - Suboptimal routes: 8%
  - Example upstream optimization breakdown:
    - ISP-A: 95% optimized
    - ISP-B: 78% optimized
    - ISP-C: 88% optimized
  - Example upstream comparison:
    - ISP-A: 15 ms, Optimal
    - ISP-B: 32 ms, Suboptimal
    - ISP-C: 18 ms, Optimal
  - Note: The current dashboard summary is hardcoded in the in-memory store (ISP-A 95%/15ms, ISP-B 78%/32ms, ISP-C 88%/18ms) and will be replaced with real data once the measurement engine is implemented.
  - Allow users to view historical latency, upstream changes, and optimization trends.
  - Use an interactive sunburst diagram with the hierarchy:
    - IPv4
    - /8
    - /16
    - /21
    - /24
  - Each sunburst segment should represent:
    - Prefix
    - Optimization status
    - Latency
  - Color each arc based on the average optimization percentage of all networks within that block.
  - Use a transition scale from Red to Orange to Yellow to Green.
  - Red shall represent 0% optimal.
  - Orange shall represent approximately 50% optimal.
  - Green shall represent 100% optimal.
  - The percentage thresholds for each color transition shall be configurable in the Settings Page. Note: These thresholds are defined per-router in the database schema (`sunburst_red_threshold`, `sunburst_orange_threshold`, `sunburst_yellow_threshold`, `sunburst_green_threshold`) but are NOT yet exposed through the API or UI. The frontend currently uses hardcoded thresholds (0% Red, 50% Orange, 75% Yellow, 100% Green).
  - The sunburst diagram uses equal-angle spacing for all segments (not size-based proportional spacing) to ensure readability of all prefixes regardless of route count.
  - The sunburst data is generated deterministically from the in-memory store with a fixed set of /8 prefixes (6 octets: 8, 23, 45, 104, 172, 203) and a hierarchy down to /24 leaf nodes.
  - Support zoom, click-to-open, drill-down, hover tooltips, search, and breadcrumb navigation.
  - Use D3.js as the recommended visualization framework.

- Administrative and Operational UI
  - The UI uses a sidebar navigation layout (240px wide) with 6 pages organized in 3 groups:
    - Monitoring: Dashboard, Status
    - Analysis: Route Sunburst, Looking Glass
    - Configuration: Settings, Backups
  - The sidebar also displays the API connection status (colored dot), the environment, and the current phase.
  - Provide a Settings Page for router configuration and administration.
  - Provide a Status Page for measurement progress and router polling lifecycle visibility.
  - Provide a Looking Glass Page for diagnostics.
  - Provide a Backups Page for configuration snapshot listing and database backup management.

  - Settings Page
    - Purpose
      - Provide a central place to configure each upstream router used by the platform.
      - Store the connection details needed for route collection and latency measurement.
      - Allow operators to add, edit, disable, and review upstream router definitions.
      - Automatically pull the routing table after successful authentication so the system can discover upstream interfaces used as ping source networks.
    - Sub-tabs
      - Routers: fully implemented with a router list, router editor drawer, and interface management.
      - Users/Roles: placeholder for RBAC user management (not yet implemented).
      - System Settings: placeholder for global system configuration (not yet implemented).
    - Router Configuration Fields
      - Router Name: a human-readable name identifying the router (required).
      - Provider Name: the upstream ISP or provider label associated with the router (required).
      - Management Address: the management or SSH-accessible IP address of the upstream router (required).
      - Vendor: the router vendor/CLI type, validated as `cisco-ios-xe` or `frr` (required).
      - Router Model: a free-text model identifier for the router hardware.
      - Username: the SSH login username used to connect to the router.
      - Auth Method: the authentication method used for SSH, defaulting to `private_key_ref`. Password-based authentication uses a `password_secret_ref` pattern (secret reference stored, not plaintext).
      - Private Key: the SSH private key used for key-based authentication. Managed through a lifecycle of upload (set), test, and delete operations. The key material is stored in the in-memory store; in production it will be stored as a secret reference.
      - Password: the SSH password, if password authentication is enabled. Stored as a secret reference (`password_secret_ref`), not in plaintext.
      - SSH Port: the TCP port for SSH connections (defined in the database schema, default 22; not yet exposed in the API or UI).
      - Description: a human-readable note describing the router, site, or role.
      - Poll Interval (seconds): the wait time between scan cycles for this router.
        - Default: 300
        - Allowed range: 1 to 86400
      - Parallel Ping Streams: configurable number of concurrent ping streams used by measurement jobs.
        - Default: 250
        - Allowed range: 1 to 5000
      - Time Between Pings (ms): configurable delay between ping attempts.
        - Default: 0
        - Allowed range: 0 to 10000
      - Ping Timeout (ms): configurable timeout per ping attempt in milliseconds.
        - Default: 1000
        - Allowed range: 100 to 10000
      - Sunburst Color Thresholds: configurable percentage values used to map optimization scores to the arc color scale. These thresholds are defined per-router in the database schema (`sunburst_red_threshold`, `sunburst_orange_threshold`, `sunburst_yellow_threshold`, `sunburst_green_threshold`) but are NOT yet exposed through the API or UI. The frontend currently uses hardcoded thresholds (0% Red, 50% Orange, 75% Yellow, 100% Green).
        - Default Red Threshold: 0%
        - Default Orange Threshold: 50%
        - Default Yellow Threshold: 75%
        - Default Green Threshold: 100%
      - Backup Interval (minutes): configurable interval used to capture and store router configuration snapshots.
        - Default: 60
        - Allowed range: 5 to 1440
      - Retention Count: configurable number of backup snapshots to keep per router.
        - Default: 30
        - Allowed range: 1 to 365
      - Router Onboarding Help: a help file or guided walkthrough that explains how to obtain the SSH certificate or key, install it into the system, and complete router setup.
    - Private Key Lifecycle
      - Upload (Set): operators can paste or upload an SSH private key for a router. The key is stored and the router's `has_private_key` flag is set to true.
      - Test: operators can test the stored private key against the router. The test result (`key_test_status`) and timestamp (`key_last_tested_at`) are recorded.
      - Delete: operators can remove the stored private key. The `has_private_key` flag is cleared.
    - Autoconfig
      - After a router is configured, operators can trigger an autoconfig action that simulates pulling the routing table and discovering upstream interfaces.
      - An undo action is available to revert the autoconfig state.

    - Database Backup and Restore
      - Support backup of the platform database from the Settings Page (currently accessible from the Backups page).
      - Support restore of the platform database from a selected backup file (NOT yet implemented).
      - Store backup jobs, backup timestamps, and restore history.
      - Compress downloadable backup files using zip because the data is primarily text (NOT yet implemented).
      - Allow downloaded backup archives to include configuration snapshots, route history, measurement history, summary records, and related metadata (NOT yet implemented).
      - Restrict backup and restore actions to authorized roles only (NOT yet enforced).
      - Current implementation status: Database backup creation is scaffolded and returns mock data. Actual database export, download, and restore are NOT yet implemented.
    - Discovered Upstream Interfaces
      - After a router is successfully authenticated, the system shall pull the routing table and auto-discover upstream interfaces.
      - Each discovered interface shall be available as a ping source network for measurement jobs.
      - Each interface stores the following fields:
        - Interface Name: the name of the interface on the router.
        - Source Address: the IP address of the interface used as the ping source.
        - Source Network: the CIDR network associated with the interface.
        - Interface Type: classified as `peer`, `transit`, or `other`.
        - Bandwidth in Mbps: the configured capacity of the upstream link.
      - Interfaces support inline CRUD operations from the Settings Page router editor.
    - Page Behavior
      - Support one configuration record per upstream router.
      - Validate required fields before saving.
      - Validate numeric limits for Parallel Ping Streams, Ping Timeout (ms), Time Between Pings (ms), Sunburst Color Thresholds, Backup Interval, and Retention Count before saving.
      - Allow credentials to be updated without changing unrelated router metadata.
      - Mark router configurations as enabled or disabled for measurement workflows.
      - Present the configured upstream routers in a list or table for quick review.
      - Apply updated Parallel Ping Streams, Ping Timeout (ms), Time Between Pings (ms), and Sunburst Color Thresholds to new jobs or visualization rendering after save.
      - Pull the routing table immediately after a router is authenticated successfully.
      - Auto-discover upstream interfaces and make them available as source networks for ping jobs.
      - Allow discovered interfaces to be reviewed and used before measurement jobs are scheduled.
      - Allow database backups to be created, downloaded, and restored from Settings.
      - Show contextual help for SSH certificate setup when a new router is added.
      - Provide inline help, hover tips, and setup instructions for settings fields wherever clarification is useful.
      - Show a router onboarding help file or wizard that explains how to obtain the SSH certificate or key, install it into the system, and complete router setup.
      - Provide help icons or hover hints next to router connection fields, backup settings, and interface metadata fields.
    - Router Polling Status
      - Show the live polling lifecycle for each router in the Status page.
      - Surface the following stages in order:
        - Logging into router
        - Fetching routing table
        - Fetching configuration
        - Parsing routing table
        - Pinging network
      - Each stage has a state machine with the following states:
        - `pending`: the stage has not yet started.
        - `running`: the stage is currently executing.
        - `completed`: the stage finished successfully.
        - `failed`: the stage encountered an error.
      - Each stage records timestamps: `started_at`, `completed_at`, and `updated_at`.
      - Display a visible state for each stage so operators can see where each router is in the polling workflow.
      - Highlight the active stage so operators can see where each router is in the polling workflow.
      - Router health is derived from the polling stages: a router is considered healthy if all stages have completed successfully.
      - The Status page auto-refreshes every 10 seconds to show updated polling progress.
      - Job progress includes countdown timers showing estimated time remaining for active jobs.
    - RBAC and User Management
      - Support role-based access control for the Settings Page.
      - Allow different role types to control access to router configuration, reporting, visualization, and administrative functions.
      - Support user creation from the Settings Page.
      - Allow administrators to assign roles to users when they are created or updated.
      - Restrict sensitive actions such as editing credentials, adding routers, and managing users to authorized roles only.
      - Store user accounts and role assignments so access rules remain consistent across sessions.
      - Current implementation status: RBAC is designed in the database schema (tables: `roles`, `users`, `user_roles` with seeded roles `admin`, `operator`, `viewer`) but is NOT yet implemented in the API (no authentication middleware) or the UI (the Users/Roles sub-tab in Settings is a placeholder).

  - Status Page
    - Purpose
      - Show live progress for ongoing ping and measurement jobs.
      - Give operators a quick view of scan completion and estimated finish time.
      - Display router health status with color-coded cards (green/healthy, yellow/degraded, red/unhealthy).
    - Status Metrics
      - Pinged IP blocks completed.
      - Pinged IP blocks remaining.
      - Total blocks scheduled for processing.
      - Estimated time of completion.
      - Current job state, such as queued, running, paused, completed, or failed.
    - Page Behavior
      - Update progress in near real time while scans are running.
      - Auto-refresh every 10 seconds.
      - Support filtering or grouping by job, upstream, or time range if multiple scans are active.
      - Display counts for completed and pending blocks in a way that is easy to scan.
      - Recalculate estimated completion time as throughput changes.
      - Show a detail view with a stage table for each router when selected.

  - Looking Glass Page
    - Purpose
      - Provide a network diagnostics interface for testing connectivity and routing from any configured upstream router.
      - Allow operators to run on-demand ping, traceroute, and BGP lookup commands from a selected source interface.
    - Available Actions
      - Ping tests from a chosen upstream router and source interface.
      - Traceroute tests from a chosen upstream router and source interface.
      - BGP lookups from a chosen upstream router and source interface.
    - Input Requirements
      - Select an upstream router from the configured router list (dropdown).
      - Select or enter a source interface for the diagnostic command (text input with a datalist of known interfaces).
      - Select a diagnostic type from a dropdown (ping, traceroute, bgp_lookup).
      - Enter a destination IP address, prefix, or host name as appropriate for the test.
      - Optional test parameters such as ping count, traceroute hop limit, and BGP lookup query type are planned but NOT yet implemented in the current UI.
    - Page Behavior
      - Execute diagnostics against any router configured in Settings.
      - Respect the selected source interface when the router supports interface-scoped testing.
      - Display command output in a readable, copyable format. Currently returns mock output as the measurement engine is not yet implemented.
      - Preserve the history of recent diagnostic actions for operator review (displayed in a history table).
      - Restrict access to the Looking Glass page based on RBAC permissions (not yet enforced).

  - Configuration Backups Page
    - Purpose
      - List configuration snapshots for each upstream router captured at the configured backup interval.
      - Allow operators to review historical router configurations and compare changes over time.
      - Provide downloadable copies of each configuration snapshot.
    - Backup List
      - Display configuration snapshots in a table showing router name, snapshot size, SHA256 hash, a "changed" pill indicator, and timestamp.
      - Show the backup timestamp for each snapshot.
      - Show the router name and provider name when available.
      - Indicate whether the configuration is unchanged compared with the previous backup (changed pill).
      - Note: Per-router grouping is planned but NOT yet implemented. Snapshots are currently displayed in a flat table.
    - Diff View
      - When a configuration differs, display a diff log using plus and minus lines.
      - Highlight added, removed, and modified configuration lines.
      - Preserve the previous and current snapshot so operators can compare them directly.
      - Note: The diff view is planned but NOT yet implemented in the current UI.
    - Download Behavior
      - Allow each configuration snapshot to be downloaded individually.
      - Allow the diff output to be downloaded as part of the backup record when changes are present.
      - Support downloading the full configuration history for a selected router.
      - Note: Download functionality is planned but NOT yet implemented in the current UI.
    - Database Backups
      - The page also includes a database backups table with a "Create Backup" button.
      - Database backup creation is scaffolded (returns mock data); actual database export is NOT yet implemented.
      - Database backup restore is NOT yet implemented.
    - Page Behavior
      - Respect the backup interval configured in the Settings Page.
      - Automatically capture and store snapshots on schedule.
      - Mark a backup as unchanged when the router configuration matches the prior snapshot.
      - Mark a backup as changed when the router configuration differs from the prior snapshot.
      - Restrict access to configuration backups based on RBAC permissions (not yet enforced).

- User Interface Requirements
  - The user interface shall adapt to mobile, tablet, and desktop screen sizes.
  - The layout shall reflow cleanly without horizontal scrolling on supported viewports.
  - Primary pages such as Dashboard, Settings, Status, Looking Glass, and Backups shall remain usable on smaller screens.
  - Mobile support shall prioritize quick status review, summaries, and key actions.
  - Tablet support shall preserve the full workflow with compact navigation and readable tables.
  - Desktop support shall provide the full analytical view, including charts, tables, and drill-down navigation.
  - Controls shall remain touch-friendly on mobile and tablet devices.
  - Tables and cards shall collapse or stack appropriately on narrow screens.
  - Navigation shall remain accessible across all supported device sizes via the sidebar layout.
  - Charts and dashboards shall resize responsively to fit the available viewport.
  - The interface shall preserve readability of key metrics, labels, and status indicators at smaller sizes.
  - The interface shall provide hover tooltips, inline help text, and contextual clarifications in as many places as practical.
  - Important actions such as adding routers, restoring backups, and running diagnostics shall include help affordances and short explanatory guidance.
  - Router onboarding shall include a step-by-step help path for SSH certificate acquisition, installation, and validation.

  - API Endpoints
    - The backend exposes 27 HTTP endpoints under `/api/v1/` (plus `/healthz`). All endpoints are registered in `backend/internal/http/server.go`.
    - Current implementation status: All endpoints return data from the in-memory store. No database connection is wired yet. RBAC is not enforced on any endpoint.

    | Method | Path | Purpose |
    |--------|------|---------|
    | GET | /healthz | Health check |
    | GET | /api/v1/meta | Platform metadata (version, environment, phase) |
    | GET | /api/v1/dashboard/summary | Dashboard KPI cards and upstream list |
    | GET | /api/v1/sunburst | Sunburst hierarchy data |
    | GET | /api/v1/routers | List all routers |
    | POST | /api/v1/routers | Create a new router |
    | GET | /api/v1/routers/{name} | Get a single router by name |
    | PUT | /api/v1/routers/{name} | Update a router |
    | DELETE | /api/v1/routers/{name} | Delete a router |
    | POST | /api/v1/routers/{name}/enable | Enable polling for a router |
    | POST | /api/v1/routers/{name}/disable | Disable polling for a router |
    | POST | /api/v1/routers/{name}/private-key | Upload/replace private key |
    | DELETE | /api/v1/routers/{name}/private-key | Delete private key |
    | POST | /api/v1/routers/{name}/private-key/test | Test private key connectivity |
    | GET | /api/v1/routers/{name}/interfaces | List discovered upstream interfaces |
    | POST | /api/v1/routers/{name}/interfaces | Add a discovered interface |
    | GET | /api/v1/routers/{name}/interfaces/{id} | Get a single interface |
    | PUT | /api/v1/routers/{name}/interfaces/{id} | Update an interface |
    | DELETE | /api/v1/routers/{name}/interfaces/{id} | Delete an interface |
    | POST | /api/v1/routers/{name}/autoconfig | Trigger auto-configuration |
    | POST | /api/v1/routers/{name}/autoconfig/undo | Undo auto-configuration |
    | GET | /api/v1/jobs | List measurement jobs |
    | GET | /api/v1/jobs/{id} | Get a single measurement job |
    | GET | /api/v1/diagnostics | List diagnostic runs |
    | POST | /api/v1/diagnostics/run | Run a diagnostic (looking glass) |
    | GET | /api/v1/config-snapshots | List configuration snapshots |
    | GET | /api/v1/backups | List database backups |
    | POST | /api/v1/backups | Create a database backup |

    - Note: The OpenAPI specification in `docs/api/openapi.yaml` currently documents only 3 endpoints and is significantly outdated relative to the implemented API.

  - Database Schema
    - The database schema is defined in `db/migrations/0001_initial_schema.sql` for PostgreSQL 16.
    - TimescaleDB hypertable extension is deferred (not yet applied).
    - The schema defines 14 tables and 11 indexes.
    - Current implementation status: The database schema is defined but NOT yet connected to the Go backend. The backend uses an in-memory store with mock/seed data.

    - Tables:
      - `roles` — RBAC roles. Seeded with 3 roles: admin, operator, viewer.
      - `users` — Platform users with password hash and salt.
      - `user_roles` — Junction table linking users to roles.
      - `routers` — Upstream router definitions with connection details, polling config, and sunburst color thresholds.
      - `discovered_upstream_interfaces` — Interfaces discovered from each router's routing table.
      - `route_snapshots` — Point-in-time snapshots of the routing table.
      - `route_entries` — Individual route entries within a snapshot.
      - `measurement_jobs` — Ping measurement jobs with 5-stage polling state machine.
      - `ping_measurements` — Individual ping measurement results.
      - `latest_network_summaries` — Latest optimization summary per network.
      - `diagnostic_runs` — Looking glass diagnostic run records.
      - `configuration_snapshots` — Router configuration backups with SHA256 hash.
      - `database_backups` — Database backup records.
      - `audit_logs` — Audit log entries for tracking user actions and system events.

    - Indexes (11 total):
      - `idx_routers_name` on `routers(name)`
      - `idx_discovered_upstream_interfaces_router_id` on `discovered_upstream_interfaces(router_id)`
      - `idx_route_snapshots_router_id` on `route_snapshots(router_id)`
      - `idx_route_snapshots_captured_at` on `route_snapshots(captured_at)`
      - `idx_route_entries_snapshot_id` on `route_entries(snapshot_id)`
      - `idx_measurement_jobs_router_id` on `measurement_jobs(router_id)`
      - `idx_measurement_jobs_status` on `measurement_jobs(status)`
      - `idx_ping_measurements_job_id` on `ping_measurements(job_id)`
      - `idx_latest_network_summaries_router_id` on `latest_network_summaries(router_id)`
      - `idx_configuration_snapshots_router_id` on `configuration_snapshots(router_id)`
      - `idx_audit_logs_created_at` on `audit_logs(created_at)`

5. Nonfunctional Requirements

- Performance and Scale
  - Sequential scanning of every prefix is not practical.
  - Example scale issue: 1 ping across 5,000,000 destinations equals approximately 58 days.
  - The system shall therefore consider parallel execution, the number of simultaneous pings, configurable time between pings, distributed workers, and incremental scans.
  - The platform should comfortably handle 100,000 measurement records per hour.

- Responsiveness and Usability
  - The UI must be usable on mobile, tablet, and desktop devices.
  - The core dashboards and operational tabs must remain readable at smaller viewport sizes.

6. Technology Stack

- Backend
  - Go is the recommended backend language for the production platform.
  - Reasons:
    - Strong concurrency support for parallel pings, route collection, diagnostics, and background workers.
    - Efficient compiled runtime for high-throughput network processing.
    - Simple deployment through static binaries and predictable performance in long-running services.
    - Good fit for API services, collectors, schedulers, and measurement engines.
  - Python is not chosen for the main backend because:
    - It is more likely to become CPU-bound at scale when processing large volumes of measurements and route data.
    - Interpreter overhead and the GIL make high-concurrency workloads less efficient than Go for this use case.
    - It is better suited to prototyping and experimentation than the production measurement pipeline.
  - Rust and C# remain alternative options, but Go is the preferred implementation language.

- Database
  - PostgreSQL is the recommended primary database for route snapshots, measurement history, summary records, configuration snapshots, and reporting data.
  - TimescaleDB may be used as an extension on PostgreSQL if time-series ingestion and historical query performance need to be optimized.
  - The database should support indexing and time-based partitioning for high-volume ping records.

- Communication
  - Router access shall initially use:
    - SSH
    - CLI commands
  - Future communication options may include:
    - SNMP

- Deployment
  - Linux-based server.
  - Responsibilities:
    - Route collection
    - Ping workers
    - Database
    - API
    - Dashboard
  - The server serves as the central collaboration and execution environment for the project.

7. Assumptions

- Routers expose BGP state through CLI commands.
- Representative destinations can be selected from prefixes or a configured reachable host list.
- Upstream interfaces can be mapped to source IPs for latency testing.
- The initial dashboard will focus on visualization and reporting rather than automated route changes.

8. Open Questions

- Which router vendors and CLI variants must be supported first?
- Should prefix sampling be exhaustive or limited by policy in the first implementation?
- What database technology should be used for route history and measurement data?
- What is the acceptable scan interval for production use?
- Should alerting be part of the first release or a later phase?

9. Delivery Phases

- Phase 0
  - Foundation and architecture baseline.
  - Repository scaffold, schema, API contract, deployment strategy, and security model.

- Phase 1
  - Core onboarding and route collection.
  - SSH router onboarding, route parsing, and discovery of upstream interfaces.

- Phase 2
  - Measurement engine and current-state analysis.
  - Latency probes, summary generation, and optimization status.

- Phase 3
  - MVP dashboard and operations UI.
  - Current optimization visibility, upstream comparisons, and RBAC enforcement.

- Phase 4
  - Historical analysis and visualization.
  - Trends, retention queries, and the interactive D3 sunburst.

- Phase 5
  - Diagnostics, backups, and administration.
  - Looking Glass, configuration snapshots, backup workflows, and user administration.

- Phase 6
  - Scale hardening and production rollout.
  - Volume, resiliency, and operational handoff improvements.

- Phase 7
  - Future enhancements.
  - Distributed workers, anomaly detection, alerting, and automation.

10. Roadmap

- MVP
  - Route collection over SSH.
  - Route parsing and storage.
  - Basic latency measurement.
  - Summary reporting.

- Phase 1
  - Historical trend reporting.
  - Interactive sunburst visualization.
  - Prefix drill-down.

- Phase 2
  - Distributed workers.
  - Incremental scans.
  - Improved ranking and anomaly detection.

- Future Enhancements
  - Automated traffic engineering.
  - SNMP integration.
  - Automated escalation and alerting.
