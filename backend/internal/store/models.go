package store

import "time"

// Router is an upstream router configuration record.
type Router struct {
	ID                  int64          `json:"id"`
	RouterName          string         `json:"routerName"`
	ProviderName        string         `json:"providerName"`
	Vendor              string         `json:"vendor"`
	RouterModel         string         `json:"routerModel"`
	ManagementAddress   string         `json:"managementAddress"`
	Username            string         `json:"username"`
	AuthMethod          string         `json:"authMethod"`
	HasPrivateKey       bool           `json:"hasPrivateKey"`
	KeyTestStatus       string         `json:"keyTestStatus"`
	KeyLastTestedAt     *time.Time     `json:"keyLastTestedAt,omitempty"`
	PrivateKey          string         `json:"-"`
	Description         string         `json:"description"`
	CapacityMbps        int            `json:"capacityMbps"`
	Enabled             bool           `json:"enabled"`
	ParallelPingStreams int            `json:"parallelPingStreams"`
	TimeBetweenPingsMs  int            `json:"timeBetweenPingsMs"`
	PingTimeoutMs       int            `json:"pingTimeoutMs"`
	PollIntervalSeconds int            `json:"pollIntervalSeconds"`
	BackupIntervalMin   int            `json:"backupIntervalMinutes"`
	RetentionCount      int            `json:"retentionCount"`
	PollingStages       []PollingStage `json:"pollingStages"`
	CreatedAt           time.Time      `json:"createdAt"`
	UpdatedAt           time.Time      `json:"updatedAt"`
}

// PollingStage captures one step in the router polling lifecycle.
type PollingStage struct {
	Name        string     `json:"name"`
	State       string     `json:"state"`
	StartedAt   *time.Time `json:"startedAt,omitempty"`
	CompletedAt *time.Time `json:"completedAt,omitempty"`
	UpdatedAt   time.Time  `json:"updatedAt"`
}

// Interface is a discovered upstream interface used as a ping source network.
type Interface struct {
	ID            int64  `json:"id"`
	RouterID      int64  `json:"routerId"`
	InterfaceName string `json:"interfaceName"`
	SourceAddress string `json:"sourceAddress"`
	SourceNetwork string `json:"sourceNetwork"`
	ProviderName  string `json:"providerName"`
	InterfaceType string `json:"interfaceType"`
	BandwidthMbps int    `json:"bandwidthMbps"`
	Description   string `json:"description"`
	Enabled       bool   `json:"enabled"`
}

// UpstreamStat summarizes optimization and latency for a single upstream provider.
type UpstreamStat struct {
	Provider        string  `json:"provider"`
	OptimizedPct    float64 `json:"optimizedPct"`
	AvgRttMs        float64 `json:"avgRttMs"`
	Status          string  `json:"status"`
	RoutesMonitored int     `json:"routesMonitored"`
}

// DashboardSummary is the current-state optimization snapshot for the dashboard.
type DashboardSummary struct {
	OptimizedPct  float64        `json:"optimizedPct"`
	SuboptimalPct float64        `json:"suboptimalPct"`
	TotalRoutes   int            `json:"totalRoutes"`
	LastUpdated   time.Time      `json:"lastUpdated"`
	Upstreams     []UpstreamStat `json:"upstreams"`
}

// Job is a measurement job with progress tracking.
type Job struct {
	ID              int64     `json:"id"`
	RouterName      string    `json:"routerName"`
	Provider        string    `json:"provider"`
	State           string    `json:"state"`
	TotalBlocks     int       `json:"totalBlocks"`
	CompletedBlocks int       `json:"completedBlocks"`
	WorkerCount     int       `json:"workerCount"`
	ScheduledAt     time.Time `json:"scheduledAt"`
	EtaSeconds      int       `json:"etaSeconds"`
}

// DiagnosticRun is a stored Looking Glass result.
type DiagnosticRun struct {
	ID              int64     `json:"id"`
	RouterName      string    `json:"routerName"`
	SourceInterface string    `json:"sourceInterface"`
	DiagnosticType  string    `json:"diagnosticType"`
	Target          string    `json:"target"`
	Output          string    `json:"output"`
	Status          string    `json:"status"`
	ExecutedAt      time.Time `json:"executedAt"`
}

// ConfigSnapshot is a saved router configuration copy.
type ConfigSnapshot struct {
	ID         int64     `json:"id"`
	RouterName string    `json:"routerName"`
	SizeBytes  int64     `json:"sizeBytes"`
	Sha256     string    `json:"sha256"`
	Changed    bool      `json:"changed"`
	CapturedAt time.Time `json:"capturedAt"`
}

// DatabaseBackup is a platform database backup record.
type DatabaseBackup struct {
	ID        int64     `json:"id"`
	Status    string    `json:"status"`
	SizeBytes int64     `json:"sizeBytes"`
	Format    string    `json:"format"`
	CreatedAt time.Time `json:"createdAt"`
}

// SunburstNode is a node in the prefix optimization hierarchy
// (IPv4 -> /8 -> /16 -> /21 -> /24) used by the D3 sunburst.
type SunburstNode struct {
	Name            string          `json:"name"`
	Prefix          string          `json:"prefix"`
	OptimizationPct float64         `json:"optimizationPct"`
	AvgLatencyMs    float64         `json:"avgLatencyMs"`
	RouteCount      int             `json:"routeCount"`
	Children        []*SunburstNode `json:"children,omitempty"`
}
