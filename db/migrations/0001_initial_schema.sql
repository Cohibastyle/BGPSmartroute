CREATE TABLE roles (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_roles (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE routers (
    id BIGSERIAL PRIMARY KEY,
    router_name TEXT NOT NULL,
    provider_name TEXT NOT NULL,
    vendor TEXT NOT NULL,
    model TEXT,
    management_address INET NOT NULL,
    ssh_port INTEGER NOT NULL DEFAULT 22 CHECK (ssh_port BETWEEN 1 AND 65535),
    username TEXT NOT NULL,
    auth_method TEXT NOT NULL CHECK (auth_method IN ('password_ref', 'private_key_ref')),
    password_secret_ref TEXT,
    private_key_secret_ref TEXT,
    description TEXT NOT NULL DEFAULT '',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    parallel_ping_streams INTEGER NOT NULL DEFAULT 250 CHECK (parallel_ping_streams BETWEEN 1 AND 5000),
    time_between_pings_ms INTEGER NOT NULL DEFAULT 0 CHECK (time_between_pings_ms BETWEEN 0 AND 10000),
    ping_timeout_ms INTEGER NOT NULL DEFAULT 1000 CHECK (ping_timeout_ms BETWEEN 100 AND 10000),
    backup_interval_minutes INTEGER NOT NULL DEFAULT 60 CHECK (backup_interval_minutes BETWEEN 5 AND 1440),
    retention_count INTEGER NOT NULL DEFAULT 30 CHECK (retention_count BETWEEN 1 AND 365),
    sunburst_red_threshold SMALLINT NOT NULL DEFAULT 0 CHECK (sunburst_red_threshold BETWEEN 0 AND 100),
    sunburst_orange_threshold SMALLINT NOT NULL DEFAULT 50 CHECK (sunburst_orange_threshold BETWEEN 0 AND 100),
    sunburst_yellow_threshold SMALLINT NOT NULL DEFAULT 75 CHECK (sunburst_yellow_threshold BETWEEN 0 AND 100),
    sunburst_green_threshold SMALLINT NOT NULL DEFAULT 100 CHECK (sunburst_green_threshold BETWEEN 0 AND 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK ((auth_method = 'password_ref' AND password_secret_ref IS NOT NULL) OR (auth_method = 'private_key_ref' AND private_key_secret_ref IS NOT NULL))
);

CREATE TABLE discovered_upstream_interfaces (
    id BIGSERIAL PRIMARY KEY,
    router_id BIGINT NOT NULL REFERENCES routers(id) ON DELETE CASCADE,
    interface_name TEXT NOT NULL,
    source_address INET NOT NULL,
    source_network CIDR NOT NULL,
    provider_name TEXT NOT NULL,
    interface_type TEXT NOT NULL CHECK (interface_type IN ('peer', 'transit', 'other')),
    bandwidth_mbps INTEGER NOT NULL CHECK (bandwidth_mbps > 0),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (router_id, interface_name, source_network)
);

CREATE TABLE route_snapshots (
    id BIGSERIAL PRIMARY KEY,
    router_id BIGINT NOT NULL REFERENCES routers(id) ON DELETE CASCADE,
    cli_command TEXT NOT NULL,
    collection_status TEXT NOT NULL CHECK (collection_status IN ('queued', 'running', 'completed', 'failed')),
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    raw_output_sha256 TEXT,
    error_message TEXT
);

CREATE TABLE route_entries (
    id BIGSERIAL PRIMARY KEY,
    snapshot_id BIGINT NOT NULL REFERENCES route_snapshots(id) ON DELETE CASCADE,
    prefix CIDR NOT NULL,
    next_hop INET,
    is_preferred BOOLEAN NOT NULL DEFAULT FALSE,
    as_path TEXT NOT NULL,
    local_preference INTEGER,
    med INTEGER,
    upstream_name TEXT NOT NULL,
    origin_asn BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE measurement_jobs (
    id BIGSERIAL PRIMARY KEY,
    router_id BIGINT NOT NULL REFERENCES routers(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'paused', 'completed', 'failed')),
    probe_count INTEGER NOT NULL DEFAULT 3 CHECK (probe_count BETWEEN 1 AND 20),
    worker_count INTEGER NOT NULL DEFAULT 250 CHECK (worker_count BETWEEN 1 AND 5000),
    timeout_ms INTEGER NOT NULL DEFAULT 1000 CHECK (timeout_ms BETWEEN 100 AND 10000),
    spacing_ms INTEGER NOT NULL DEFAULT 0 CHECK (spacing_ms BETWEEN 0 AND 10000),
    scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    summary JSONB NOT NULL DEFAULT '{}'::JSONB
);

CREATE TABLE ping_measurements (
    id BIGSERIAL PRIMARY KEY,
    job_id BIGINT NOT NULL REFERENCES measurement_jobs(id) ON DELETE CASCADE,
    route_entry_id BIGINT REFERENCES route_entries(id) ON DELETE SET NULL,
    source_interface_id BIGINT NOT NULL REFERENCES discovered_upstream_interfaces(id) ON DELETE CASCADE,
    prefix CIDR NOT NULL,
    destination_ip INET NOT NULL,
    rtt_min_ms NUMERIC(8,3),
    rtt_avg_ms NUMERIC(8,3),
    rtt_max_ms NUMERIC(8,3),
    packet_loss_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
    jitter_ms NUMERIC(8,3),
    measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE latest_network_summaries (
    prefix CIDR PRIMARY KEY,
    router_id BIGINT NOT NULL REFERENCES routers(id) ON DELETE CASCADE,
    default_upstream TEXT NOT NULL,
    best_upstream TEXT NOT NULL,
    default_rtt_avg_ms NUMERIC(8,3),
    best_rtt_avg_ms NUMERIC(8,3),
    optimization_status TEXT NOT NULL CHECK (optimization_status IN ('optimized', 'suboptimal', 'unknown')),
    is_optimized BOOLEAN NOT NULL DEFAULT FALSE,
    last_measurement_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE diagnostic_runs (
    id BIGSERIAL PRIMARY KEY,
    requested_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    router_id BIGINT NOT NULL REFERENCES routers(id) ON DELETE CASCADE,
    source_interface_id BIGINT REFERENCES discovered_upstream_interfaces(id) ON DELETE SET NULL,
    diagnostic_type TEXT NOT NULL CHECK (diagnostic_type IN ('ping', 'traceroute', 'bgp_lookup')),
    target TEXT NOT NULL,
    parameters JSONB NOT NULL DEFAULT '{}'::JSONB,
    output TEXT,
    status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed')),
    executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE configuration_snapshots (
    id BIGSERIAL PRIMARY KEY,
    router_id BIGINT NOT NULL REFERENCES routers(id) ON DELETE CASCADE,
    storage_key TEXT NOT NULL,
    content_sha256 TEXT NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
    captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    diff_base_snapshot_id BIGINT REFERENCES configuration_snapshots(id) ON DELETE SET NULL
);

CREATE TABLE database_backups (
    id BIGSERIAL PRIMARY KEY,
    requested_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed', 'restored')),
    storage_key TEXT NOT NULL,
    compression_format TEXT NOT NULL DEFAULT 'zip',
    restore_source_backup_id BIGINT REFERENCES database_backups(id) ON DELETE SET NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_routers_vendor_enabled ON routers (vendor, enabled);
CREATE INDEX idx_route_snapshots_router_collected_at ON route_snapshots (router_id, collected_at DESC);
CREATE INDEX idx_route_entries_snapshot_prefix ON route_entries (snapshot_id, prefix);
CREATE INDEX idx_ping_measurements_job_measured_at ON ping_measurements (job_id, measured_at DESC);
CREATE INDEX idx_ping_measurements_prefix_measured_at ON ping_measurements (prefix, measured_at DESC);
CREATE INDEX idx_latest_network_summaries_router_status ON latest_network_summaries (router_id, optimization_status);
CREATE INDEX idx_diagnostic_runs_router_executed_at ON diagnostic_runs (router_id, executed_at DESC);
CREATE INDEX idx_configuration_snapshots_router_captured_at ON configuration_snapshots (router_id, captured_at DESC);
CREATE INDEX idx_audit_logs_user_created_at ON audit_logs (user_id, created_at DESC);

INSERT INTO roles (name, description)
VALUES
    ('admin', 'Full access to configuration, credentials, backups, and user management.'),
    ('operator', 'Operational access to dashboards, measurement jobs, and diagnostics.'),
    ('viewer', 'Read-only access to dashboards and historical reports.');