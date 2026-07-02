# BGP SmartRoute Implementation Plan

## Purpose

This document converts the Functional Specification Document into an execution plan that can be delivered in controlled phases. The intent is to reduce implementation risk, establish clear dependencies, and produce usable platform increments early.

## Planning Principles

- Deliver the smallest end-to-end slice first.
- Separate core data collection from advanced UI and scale work.
- Keep automatic traffic engineering out of the initial delivery.
- Prefer production-safe defaults over maximum feature breadth.
- Validate routing and latency data quality before expanding automation.

## Recommended Delivery Sequence

| Phase | Name | Primary Outcome |
| --- | --- | --- |
| 0 | Foundation and Architecture | Agreed technical baseline, environments, schemas, and security model |
| 1 | Core Onboarding and Route Collection | Routers can be onboarded and BGP routes can be collected reliably |
| 2 | Measurement Engine and Current-State Analysis | The system can measure upstream latency and compute optimization status |
| 3 | MVP Dashboard and Operations UI | Operators can review current routing efficiency and job progress |
| 4 | Historical Analysis and Visualization | Historical trends and sunburst drill-down become available |
| 5 | Diagnostics, Backups, and Administration | Looking Glass, configuration snapshots, and backup workflows are complete |
| 6 | Scale Hardening and Production Rollout | The platform is tuned for volume, resiliency, and operational handoff |
| 7 | Future Enhancements | Distributed workers, anomaly detection, alerting, and automation |

## Phase 0: Foundation and Architecture

### Goals

- Confirm the first supported router vendors and CLI formats.
- Finalize the initial deployment topology.
- Define the core data model for route snapshots, ping results, summaries, users, and backups.
- Establish authentication, authorization, secrets handling, and audit expectations.
- Create the repository structure and delivery workflow.

### Work Items

- Choose the initial backend framework in Go.
- Choose the frontend stack for dashboard and admin UI.
- Define PostgreSQL schema design for:
  - router configurations
  - discovered upstream interfaces
  - route snapshots
  - ping measurements
  - latest network summaries
  - diagnostic history
  - configuration snapshots
  - users and roles
- Decide whether TimescaleDB is needed in the first release or deferred.
- Define API boundaries between collector, analysis logic, and UI.
- Define environment strategy for local, staging, and production.
- Define secrets storage for SSH credentials, keys, and database access.

### Deliverables

- High-level architecture diagram.
- Initial database schema.
- API contract draft.
- Deployment and environment strategy.
- Security and RBAC baseline.

### Exit Criteria

- Team agrees on the first router types to support.
- Core schema and service boundaries are documented.
- Development and staging environments can be provisioned repeatably.

## Phase 1: Core Onboarding and Route Collection

### Goals

- Allow operators to add upstream routers.
- Authenticate to routers over SSH.
- Pull routing tables automatically after successful onboarding.
- Parse and persist route data and discovered upstream interfaces.

### Work Items

- Build the Settings page for router CRUD and enable or disable state.
- Implement SSH connectivity validation.
- Support initial CLI commands such as `show ip bgp` and `show bgp ipv4 unicast`.
- Build a parser for required fields:
  - prefix
  - next hop
  - preferred route indicator
  - AS path
  - local preference
  - MED
  - upstream
- Persist route snapshots and interface metadata.
- Trigger route collection immediately after successful authentication.
- Add inline help for router onboarding and SSH key setup.

### Deliverables

- Working router onboarding flow.
- Initial route collector service.
- Stored route snapshots and discovered upstream interfaces.
- Basic admin UI for router management.

### Dependencies

- Phase 0 schema and security decisions.
- Confirmed router sample outputs for parser development.

### Exit Criteria

- At least one supported router can be onboarded successfully.
- The system can retrieve and store BGP data without manual database intervention.
- Discovered interfaces are visible in the UI and available for later measurement jobs.

## Phase 2: Measurement Engine and Current-State Analysis

### Goals

- Measure latency per prefix across upstreams.
- Store probe results efficiently.
- Determine whether the default upstream is optimal or suboptimal.
- Produce a current summary record for dashboard use.

### Work Items

- Implement representative destination selection rules.
- Build the ping job scheduler and worker model.
- Support configurable probe count, timeout, spacing, and concurrency.
- Run pings from the correct source interface.
- Persist RTT min, avg, max, packet loss, and optional jitter.
- Create summary generation logic that computes:
  - best upstream by measured latency
  - currently selected default upstream
  - optimization status
  - latest measurement timestamp
- Build the Status tab with near real-time job progress.

### Deliverables

- Measurement engine.
- Job execution and progress tracking.
- Summary table for current network optimization state.
- First usable optimization calculations.

### Dependencies

- Reliable route data from Phase 1.
- Confirmed source-interface behavior on supported routers.

### Exit Criteria

- The platform can execute measurement jobs against onboarded routers.
- Summary records update after measurements complete.
- Operators can see running and completed job progress.

## Phase 3: MVP Dashboard and Operations UI

### Goals

- Deliver an operationally useful first release focused on current-state visibility.
- Let operators review optimization percentages and upstream comparisons without requiring historical analytics.

### Work Items

- Build the main dashboard with:
  - overall optimization percentage
  - suboptimal percentage
  - optimization by upstream
  - upstream average RTT comparison
- Add filters for provider, router, and time of latest update where appropriate.
- Make dashboard and admin flows responsive for desktop, tablet, and mobile.
- Add role-based access control for core views.
- Add audit-friendly handling for sensitive settings changes.

### Deliverables

- MVP dashboard.
- Responsive UI shell for Dashboard, Settings, and Status.
- Initial RBAC enforcement.

### Dependencies

- Current-state summary generation from Phase 2.

### Exit Criteria

- Operators can answer whether routing is currently optimized.
- Core views are usable across supported screen sizes.
- Access to sensitive admin functions is restricted by role.

## Phase 4: Historical Analysis and Visualization

### Goals

- Add historical insight and the main analytical visualization described in the FSD.
- Enable prefix drill-down from broad network blocks to individual routing slices.

### Work Items

- Build historical trend queries for weekly, monthly, and custom ranges.
- Add views for latency trends, upstream changes, and optimization trends.
- Implement the D3 sunburst hierarchy:
  - IPv4
  - /8
  - /16
  - /21
  - /24
- Add configurable color thresholds from settings.
- Implement zoom, hover, breadcrumbs, search, and click-to-open interactions.

### Deliverables

- Historical reporting views.
- Interactive sunburst visualization.
- Drill-down workflow for route health exploration.

### Dependencies

- Stable history retention and summary logic.
- Enough retained measurement data to make trends meaningful.

### Exit Criteria

- Operators can compare routing performance over time.
- The sunburst provides usable drill-down from top-level blocks to smaller prefixes.

## Phase 5: Diagnostics, Backups, and Administration

### Goals

- Complete the operational support features needed for daily network use.
- Provide diagnostics, configuration history, and database backup or restore capability.

### Work Items

- Build the Looking Glass tab for ping, traceroute, and BGP lookups.
- Persist diagnostic history and display output clearly.
- Implement scheduled configuration snapshot collection.
- Store and compare snapshots by router.
- Build diff views for changed configurations.
- Add database backup creation, download, restore history, and restore controls.
- Expand RBAC to administrative actions including user creation and role assignment.

### Deliverables

- Looking Glass functionality.
- Configuration Backups tab.
- Database backup and restore workflows.
- Full user and role administration support.

### Dependencies

- Stable router access and scheduling support.
- Security review for restore and privileged actions.

### Exit Criteria

- Operators can run diagnostics on demand.
- Configuration changes can be reviewed historically.
- Backup and restore operations are role-restricted and auditable.

## Phase 6: Scale Hardening and Production Rollout

### Goals

- Prepare the platform for production traffic volumes and sustained operation.
- Remove single-node bottlenecks where needed.

### Work Items

- Tune ingestion, indexing, and partitioning for measurement volume.
- Benchmark target throughput against the nonfunctional requirement.
- Add retry, timeout, and failure-recovery behavior for collectors and workers.
- Add observability for queue depth, job failure rates, SSH failures, and database performance.
- Document runbooks for deployment, rollback, backup, restore, and incident handling.
- Perform staged rollout with real routers and production-like measurement load.

### Deliverables

- Performance test results.
- Operational dashboards and alerts.
- Runbooks and deployment procedures.
- Production readiness checklist.

### Exit Criteria

- The platform meets agreed throughput and responsiveness targets.
- Operational teams can support the system with documented procedures.
- Staging and production rollout complete without unresolved critical defects.

## Phase 7: Future Enhancements

### Candidate Work

- Distributed measurement workers.
- Incremental scans and smarter sampling policies.
- Improved path ranking and anomaly detection.
- Alerting and escalation workflows.
- SNMP integration.
- Automated traffic engineering recommendations.
- Closed-loop route changes, if later approved.

## Cross-Phase Workstreams

These workstreams should continue through most phases rather than being treated as one-time tasks.

- Testing
  - Parser fixtures for supported router outputs.
  - Integration tests for collector, scheduler, and API flows.
  - UI tests for critical operational paths.
- Security
  - Secret handling.
  - RBAC verification.
  - Audit logging for sensitive actions.
- Data Quality
  - Validation of route parsing accuracy.
  - Validation of measurement consistency.
  - Review of representative destination quality.
- Operations
  - Logging and metrics.
  - Deployment automation.
  - Backup validation.

## Suggested MVP Boundary

If the goal is to reach a usable first release quickly, the MVP should end after Phase 3 with the following capabilities:

- Router onboarding and SSH validation.
- Route collection and parsing.
- Upstream interface discovery.
- Ping-based measurement execution.
- Optimization summary calculation.
- Dashboard for current-state reporting.
- Settings and Status views.

This keeps historical visualization, diagnostics, backups, and advanced administration for subsequent phases while still delivering operational value.

## Key Decisions to Resolve Early

- Which router vendors and output variants are in the first support set.
- Whether destination sampling is exhaustive or policy-limited for the first release.
- Whether TimescaleDB is required initially.
- What production scan interval is acceptable.
- Whether alerting belongs in the MVP or a later phase.