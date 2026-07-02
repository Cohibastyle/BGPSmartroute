package store

import (
	"errors"
	"sort"
	"sync"
	"time"
)

// ErrNotFound is returned when a requested record does not exist.
var ErrNotFound = errors.New("record not found")

// Store is a thread-safe in-memory data store seeded with sample data so the
// UI can be validated over HTTP without a database dependency.
type Store struct {
	mu sync.RWMutex

	routers    map[int64]*Router
	interfaces map[int64]*Interface
	jobs       map[int64]*Job
	diagnostics []*DiagnosticRun
	configSnaps []*ConfigSnapshot
	dbBackups   []*DatabaseBackup

	nextRouterID    int64
	nextInterfaceID int64
	nextJobID       int64
	nextDiagID      int64
	nextSnapID      int64
	nextBackupID    int64
}

// New builds a store populated with representative sample data.
func New() *Store {
	store := &Store{
		routers:    make(map[int64]*Router),
		interfaces: make(map[int64]*Interface),
		jobs:       make(map[int64]*Job),
	}

	store.seed()

	return store
}

func (store *Store) seed() {
	now := time.Now().UTC()

	seedRouters := []*Router{
		{RouterName: "edge-router-01", ProviderName: "ISP-A", Vendor: "cisco-ios-xe", ManagementAddress: "10.0.0.1", Username: "netops", AuthMethod: "private_key_ref", Description: "Primary transit edge", CapacityMbps: 10000, Enabled: true, ParallelPingStreams: 250, TimeBetweenPingsMs: 0, PingTimeoutMs: 1000, BackupIntervalMin: 60, RetentionCount: 30},
		{RouterName: "edge-router-02", ProviderName: "ISP-B", Vendor: "frr", ManagementAddress: "10.0.0.2", Username: "netops", AuthMethod: "private_key_ref", Description: "Secondary transit edge", CapacityMbps: 5000, Enabled: true, ParallelPingStreams: 500, TimeBetweenPingsMs: 5, PingTimeoutMs: 1500, BackupIntervalMin: 120, RetentionCount: 20},
		{RouterName: "peer-router-03", ProviderName: "ISP-C", Vendor: "cisco-ios-xe", ManagementAddress: "10.0.0.3", Username: "netops", AuthMethod: "password_ref", Description: "IX peering router", CapacityMbps: 20000, Enabled: false, ParallelPingStreams: 1000, TimeBetweenPingsMs: 0, PingTimeoutMs: 1000, BackupIntervalMin: 60, RetentionCount: 30},
	}
	for _, router := range seedRouters {
		store.nextRouterID++
		router.ID = store.nextRouterID
		router.CreatedAt = now.Add(-72 * time.Hour)
		router.UpdatedAt = now.Add(-2 * time.Hour)
		store.routers[router.ID] = router
	}

	seedInterfaces := []*Interface{
		{RouterID: 1, InterfaceName: "GigabitEthernet0/0", SourceAddress: "203.0.113.2", SourceNetwork: "203.0.113.0/30", ProviderName: "ISP-A", InterfaceType: "transit", BandwidthMbps: 10000, Enabled: true},
		{RouterID: 2, InterfaceName: "eth0", SourceAddress: "198.51.100.2", SourceNetwork: "198.51.100.0/30", ProviderName: "ISP-B", InterfaceType: "transit", BandwidthMbps: 5000, Enabled: true},
		{RouterID: 3, InterfaceName: "GigabitEthernet0/1", SourceAddress: "192.0.2.2", SourceNetwork: "192.0.2.0/30", ProviderName: "ISP-C", InterfaceType: "peer", BandwidthMbps: 20000, Enabled: true},
	}
	for _, iface := range seedInterfaces {
		store.nextInterfaceID++
		iface.ID = store.nextInterfaceID
		store.interfaces[iface.ID] = iface
	}

	seedJobs := []*Job{
		{RouterName: "edge-router-01", Provider: "ISP-A", State: "running", TotalBlocks: 4096, CompletedBlocks: 2870, WorkerCount: 250, ScheduledAt: now.Add(-18 * time.Minute), EtaSeconds: 540},
		{RouterName: "edge-router-02", Provider: "ISP-B", State: "queued", TotalBlocks: 2048, CompletedBlocks: 0, WorkerCount: 500, ScheduledAt: now.Add(-2 * time.Minute), EtaSeconds: 0},
		{RouterName: "peer-router-03", Provider: "ISP-C", State: "completed", TotalBlocks: 8192, CompletedBlocks: 8192, WorkerCount: 1000, ScheduledAt: now.Add(-90 * time.Minute), EtaSeconds: 0},
	}
	for _, job := range seedJobs {
		store.nextJobID++
		job.ID = store.nextJobID
		store.jobs[job.ID] = job
	}

	store.diagnostics = []*DiagnosticRun{
		{ID: store.nextDiag(), RouterName: "edge-router-01", SourceInterface: "GigabitEthernet0/0", DiagnosticType: "ping", Target: "8.8.8.8", Status: "completed", ExecutedAt: now.Add(-30 * time.Minute), Output: "PING 8.8.8.8: 3 packets\n64 bytes from 8.8.8.8: time=14.2 ms\n64 bytes from 8.8.8.8: time=14.9 ms\n64 bytes from 8.8.8.8: time=15.1 ms\nrtt min/avg/max = 14.2/14.7/15.1 ms, 0% loss"},
	}

	store.configSnaps = []*ConfigSnapshot{
		{ID: store.nextSnap(), RouterName: "edge-router-01", SizeBytes: 48213, Sha256: "a1b2c3", Changed: false, CapturedAt: now.Add(-60 * time.Minute)},
		{ID: store.nextSnap(), RouterName: "edge-router-01", SizeBytes: 48310, Sha256: "d4e5f6", Changed: true, CapturedAt: now.Add(-120 * time.Minute)},
		{ID: store.nextSnap(), RouterName: "edge-router-02", SizeBytes: 31022, Sha256: "aa11bb", Changed: false, CapturedAt: now.Add(-45 * time.Minute)},
	}

	store.dbBackups = []*DatabaseBackup{
		{ID: store.nextBackup(), Status: "completed", SizeBytes: 10485760, Format: "zip", CreatedAt: now.Add(-24 * time.Hour)},
		{ID: store.nextBackup(), Status: "completed", SizeBytes: 11534336, Format: "zip", CreatedAt: now.Add(-1 * time.Hour)},
	}
}

func (store *Store) nextDiag() int64   { store.nextDiagID++; return store.nextDiagID }
func (store *Store) nextSnap() int64   { store.nextSnapID++; return store.nextSnapID }
func (store *Store) nextBackup() int64 { store.nextBackupID++; return store.nextBackupID }

// Routers returns all routers ordered by ID.
func (store *Store) Routers() []*Router {
	store.mu.RLock()
	defer store.mu.RUnlock()

	list := make([]*Router, 0, len(store.routers))
	for _, router := range store.routers {
		list = append(list, router)
	}
	sort.Slice(list, func(i, j int) bool { return list[i].ID < list[j].ID })

	return list
}

// Router returns a single router by ID.
func (store *Store) Router(id int64) (*Router, error) {
	store.mu.RLock()
	defer store.mu.RUnlock()

	router, ok := store.routers[id]
	if !ok {
		return nil, ErrNotFound
	}

	return router, nil
}

// CreateRouter adds a new router and returns the stored record.
func (store *Store) CreateRouter(router *Router) *Router {
	store.mu.Lock()
	defer store.mu.Unlock()

	store.nextRouterID++
	router.ID = store.nextRouterID
	now := time.Now().UTC()
	router.CreatedAt = now
	router.UpdatedAt = now
	store.routers[router.ID] = router

	return router
}

// UpdateRouter replaces mutable fields on an existing router.
func (store *Store) UpdateRouter(id int64, updated *Router) (*Router, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	existing, ok := store.routers[id]
	if !ok {
		return nil, ErrNotFound
	}

	updated.ID = existing.ID
	updated.CreatedAt = existing.CreatedAt
	updated.UpdatedAt = time.Now().UTC()
	store.routers[id] = updated

	return updated, nil
}

// SetRouterEnabled toggles the enabled state of a router.
func (store *Store) SetRouterEnabled(id int64, enabled bool) (*Router, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	router, ok := store.routers[id]
	if !ok {
		return nil, ErrNotFound
	}

	router.Enabled = enabled
	router.UpdatedAt = time.Now().UTC()

	return router, nil
}

// DeleteRouter removes a router by ID.
func (store *Store) DeleteRouter(id int64) error {
	store.mu.Lock()
	defer store.mu.Unlock()

	if _, ok := store.routers[id]; !ok {
		return ErrNotFound
	}

	delete(store.routers, id)

	return nil
}

// InterfacesByRouter returns discovered interfaces for a router.
func (store *Store) InterfacesByRouter(routerID int64) []*Interface {
	store.mu.RLock()
	defer store.mu.RUnlock()

	list := make([]*Interface, 0)
	for _, iface := range store.interfaces {
		if iface.RouterID == routerID {
			list = append(list, iface)
		}
	}
	sort.Slice(list, func(i, j int) bool { return list[i].ID < list[j].ID })

	return list
}

// Interfaces returns all discovered interfaces.
func (store *Store) Interfaces() []*Interface {
	store.mu.RLock()
	defer store.mu.RUnlock()

	list := make([]*Interface, 0, len(store.interfaces))
	for _, iface := range store.interfaces {
		list = append(list, iface)
	}
	sort.Slice(list, func(i, j int) bool { return list[i].ID < list[j].ID })

	return list
}

// Jobs returns all measurement jobs.
func (store *Store) Jobs() []*Job {
	store.mu.RLock()
	defer store.mu.RUnlock()

	list := make([]*Job, 0, len(store.jobs))
	for _, job := range store.jobs {
		list = append(list, job)
	}
	sort.Slice(list, func(i, j int) bool { return list[i].ID < list[j].ID })

	return list
}

// Summary computes the current dashboard optimization summary.
func (store *Store) Summary() DashboardSummary {
	store.mu.RLock()
	defer store.mu.RUnlock()

	upstreams := []UpstreamStat{
		{Provider: "ISP-A", OptimizedPct: 95, AvgRttMs: 15, Status: "optimal", RoutesMonitored: 4096},
		{Provider: "ISP-B", OptimizedPct: 78, AvgRttMs: 32, Status: "suboptimal", RoutesMonitored: 2048},
		{Provider: "ISP-C", OptimizedPct: 88, AvgRttMs: 18, Status: "optimal", RoutesMonitored: 8192},
	}

	var totalRoutes int
	var weighted float64
	for _, upstream := range upstreams {
		totalRoutes += upstream.RoutesMonitored
		weighted += upstream.OptimizedPct * float64(upstream.RoutesMonitored)
	}
	optimized := weighted / float64(totalRoutes)

	return DashboardSummary{
		OptimizedPct:  round1(optimized),
		SuboptimalPct: round1(100 - optimized),
		TotalRoutes:   totalRoutes,
		LastUpdated:   time.Now().UTC(),
		Upstreams:     upstreams,
	}
}

// Diagnostics returns stored Looking Glass results, newest first.
func (store *Store) Diagnostics() []*DiagnosticRun {
	store.mu.RLock()
	defer store.mu.RUnlock()

	list := make([]*DiagnosticRun, len(store.diagnostics))
	copy(list, store.diagnostics)
	sort.Slice(list, func(i, j int) bool { return list[i].ExecutedAt.After(list[j].ExecutedAt) })

	return list
}

// RunDiagnostic executes a mock diagnostic and stores the result.
func (store *Store) RunDiagnostic(routerName, sourceInterface, diagnosticType, target, output string) *DiagnosticRun {
	store.mu.Lock()
	defer store.mu.Unlock()

	run := &DiagnosticRun{
		ID:              store.nextDiag(),
		RouterName:      routerName,
		SourceInterface: sourceInterface,
		DiagnosticType:  diagnosticType,
		Target:          target,
		Output:          output,
		Status:          "completed",
		ExecutedAt:      time.Now().UTC(),
	}
	store.diagnostics = append(store.diagnostics, run)

	return run
}

// ConfigSnapshots returns configuration snapshots, newest first.
func (store *Store) ConfigSnapshots() []*ConfigSnapshot {
	store.mu.RLock()
	defer store.mu.RUnlock()

	list := make([]*ConfigSnapshot, len(store.configSnaps))
	copy(list, store.configSnaps)
	sort.Slice(list, func(i, j int) bool { return list[i].CapturedAt.After(list[j].CapturedAt) })

	return list
}

// DatabaseBackups returns database backups, newest first.
func (store *Store) DatabaseBackups() []*DatabaseBackup {
	store.mu.RLock()
	defer store.mu.RUnlock()

	list := make([]*DatabaseBackup, len(store.dbBackups))
	copy(list, store.dbBackups)
	sort.Slice(list, func(i, j int) bool { return list[i].CreatedAt.After(list[j].CreatedAt) })

	return list
}

// CreateDatabaseBackup adds a new database backup record.
func (store *Store) CreateDatabaseBackup() *DatabaseBackup {
	store.mu.Lock()
	defer store.mu.Unlock()

	backup := &DatabaseBackup{
		ID:        store.nextBackup(),
		Status:    "completed",
		SizeBytes: 12058624,
		Format:    "zip",
		CreatedAt: time.Now().UTC(),
	}
	store.dbBackups = append(store.dbBackups, backup)

	return backup
}

func round1(value float64) float64 {
	return float64(int(value*10+0.5)) / 10
}
