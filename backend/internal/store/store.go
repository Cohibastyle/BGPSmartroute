package store

import (
	"errors"
	"sort"
	"sync"
	"time"
)

// ErrNotFound is returned when a requested record does not exist.
var ErrNotFound = errors.New("record not found")

// ErrNoAutoConfigSnapshot is returned when there is no saved autoconfig snapshot to undo.
var ErrNoAutoConfigSnapshot = errors.New("no autoconfig snapshot")

// Store is a thread-safe in-memory data store seeded with sample data so the
// UI can be validated over HTTP without a database dependency.
type Store struct {
	mu sync.RWMutex

	routers     map[int64]*Router
	interfaces  map[int64]*Interface
	lastAutoCfg map[int64][]*Interface
	jobs        map[int64]*Job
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
		routers:     make(map[int64]*Router),
		interfaces:  make(map[int64]*Interface),
		lastAutoCfg: make(map[int64][]*Interface),
		jobs:        make(map[int64]*Job),
	}

	store.seed()

	return store
}

func (store *Store) seed() {
	now := time.Now().UTC()

	seedRouters := []*Router{
		{RouterName: "edge-router-01", ProviderName: "ISP-A", Vendor: "cisco-ios-xe", RouterModel: "ASR-1001-X", ManagementAddress: "10.0.0.1", Username: "netops", AuthMethod: "private_key_ref", HasPrivateKey: true, PrivateKey: "-----BEGIN PRIVATE KEY-----\nmock\n-----END PRIVATE KEY-----", KeyTestStatus: "passed", Description: "Primary transit edge", CapacityMbps: 10000, Enabled: true, ParallelPingStreams: 250, TimeBetweenPingsMs: 0, PingTimeoutMs: 1000, PollIntervalSeconds: 180, BackupIntervalMin: 60, RetentionCount: 30, PollingStages: defaultPollingStages("running")},
		{RouterName: "edge-router-02", ProviderName: "ISP-B", Vendor: "frr", RouterModel: "FRR 10.1", ManagementAddress: "10.0.0.2", Username: "netops", AuthMethod: "private_key_ref", HasPrivateKey: true, PrivateKey: "-----BEGIN PRIVATE KEY-----\nmock\n-----END PRIVATE KEY-----", KeyTestStatus: "untested", Description: "Secondary transit edge", CapacityMbps: 5000, Enabled: true, ParallelPingStreams: 500, TimeBetweenPingsMs: 5, PingTimeoutMs: 1500, PollIntervalSeconds: 300, BackupIntervalMin: 120, RetentionCount: 20, PollingStages: defaultPollingStages("pending")},
		{RouterName: "peer-router-03", ProviderName: "ISP-C", Vendor: "cisco-ios-xe", RouterModel: "NCS-540", ManagementAddress: "10.0.0.3", Username: "netops", AuthMethod: "password_ref", KeyTestStatus: "not_applicable", Description: "IX peering router", CapacityMbps: 20000, Enabled: false, ParallelPingStreams: 1000, TimeBetweenPingsMs: 0, PingTimeoutMs: 1000, PollIntervalSeconds: 600, BackupIntervalMin: 60, RetentionCount: 30, PollingStages: defaultPollingStages("failed")},
	}
	for _, router := range seedRouters {
		store.nextRouterID++
		router.ID = store.nextRouterID
		if router.AuthMethod == "private_key_ref" && router.HasPrivateKey {
			testedAt := now.Add(-90 * time.Minute)
			router.KeyLastTestedAt = &testedAt
		}
		router.CreatedAt = now.Add(-72 * time.Hour)
		switch router.ID {
		case 1:
			router.UpdatedAt = now.Add(-45 * time.Second)
		case 2:
			router.UpdatedAt = now.Add(-250 * time.Second)
		default:
			router.UpdatedAt = now.Add(-2 * time.Hour)
		}
		store.routers[router.ID] = router
	}

	seedInterfaces := []*Interface{
		{RouterID: 1, InterfaceName: "GigabitEthernet0/0", SourceAddress: "203.0.113.2", SourceNetwork: "203.0.113.0/30", ProviderName: "ISP-A", InterfaceType: "transit", BandwidthMbps: 10000, Description: "Primary upstream handoff", Enabled: true},
		{RouterID: 1, InterfaceName: "GigabitEthernet0/1", SourceAddress: "203.0.113.6", SourceNetwork: "203.0.113.4/30", ProviderName: "ISP-A", InterfaceType: "peer", BandwidthMbps: 10000, Description: "Public peering fabric", Enabled: true},
		{RouterID: 2, InterfaceName: "eth0", SourceAddress: "198.51.100.2", SourceNetwork: "198.51.100.0/30", ProviderName: "ISP-B", InterfaceType: "transit", BandwidthMbps: 5000, Description: "Transit uplink", Enabled: true},
		{RouterID: 3, InterfaceName: "GigabitEthernet0/1", SourceAddress: "192.0.2.2", SourceNetwork: "192.0.2.0/30", ProviderName: "ISP-C", InterfaceType: "peer", BandwidthMbps: 20000, Description: "Exchange peer interface", Enabled: true},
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
	if router.AuthMethod != "private_key_ref" {
		router.PrivateKey = ""
		router.HasPrivateKey = false
		router.KeyTestStatus = "not_applicable"
	} else if router.HasPrivateKey {
		router.KeyTestStatus = "untested"
	} else if router.KeyTestStatus == "" {
		router.KeyTestStatus = "missing"
	}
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
	updated.PollingStages = existing.PollingStages
	updated.PrivateKey = existing.PrivateKey
	updated.HasPrivateKey = existing.HasPrivateKey
	updated.KeyTestStatus = existing.KeyTestStatus
	updated.KeyLastTestedAt = existing.KeyLastTestedAt
	if updated.AuthMethod != "private_key_ref" {
		updated.PrivateKey = ""
		updated.HasPrivateKey = false
		updated.KeyTestStatus = "not_applicable"
		updated.KeyLastTestedAt = nil
	}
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
	if !enabled {
		for _, iface := range store.interfaces {
			if iface.RouterID == id {
				iface.Enabled = false
			}
		}
	}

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

// SetRouterPrivateKey stores or replaces a router private key.
func (store *Store) SetRouterPrivateKey(id int64, privateKey string) (*Router, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	router, ok := store.routers[id]
	if !ok {
		return nil, ErrNotFound
	}

	router.PrivateKey = privateKey
	router.HasPrivateKey = true
	router.KeyTestStatus = "untested"
	router.KeyLastTestedAt = nil
	router.AuthMethod = "private_key_ref"
	router.UpdatedAt = time.Now().UTC()

	return router, nil
}

// DeleteRouterPrivateKey removes a stored router private key.
func (store *Store) DeleteRouterPrivateKey(id int64) (*Router, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	router, ok := store.routers[id]
	if !ok {
		return nil, ErrNotFound
	}

	router.PrivateKey = ""
	router.HasPrivateKey = false
	router.KeyTestStatus = "missing"
	router.KeyLastTestedAt = nil
	router.UpdatedAt = time.Now().UTC()

	return router, nil
}

// TestRouterPrivateKey runs a mock private key validation.
func (store *Store) TestRouterPrivateKey(id int64) (*Router, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	router, ok := store.routers[id]
	if !ok {
		return nil, ErrNotFound
	}

	testedAt := time.Now().UTC()
	router.KeyLastTestedAt = &testedAt
	if router.AuthMethod != "private_key_ref" {
		router.KeyTestStatus = "not_applicable"
	} else if router.PrivateKey == "" {
		router.KeyTestStatus = "missing"
	} else {
		router.KeyTestStatus = "passed"
	}
	router.UpdatedAt = testedAt

	return router, nil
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

// AutoConfigInterfaces discovers and replaces interfaces for a router.
func (store *Store) AutoConfigInterfaces(routerID int64) ([]*Interface, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	router, ok := store.routers[routerID]
	if !ok {
		return nil, ErrNotFound
	}

	enabledByName := make(map[string]bool)
	backup := make([]*Interface, 0)
	for id, iface := range store.interfaces {
		if iface.RouterID != routerID {
			continue
		}
		backup = append(backup, cloneInterface(iface))
		enabledByName[iface.InterfaceName] = iface.Enabled
		delete(store.interfaces, id)
	}
	if len(backup) > 0 {
		sort.Slice(backup, func(i, j int) bool { return backup[i].ID < backup[j].ID })
		store.lastAutoCfg[routerID] = backup
	}

	seedOctet := int((routerID % 220) + 20) // keep inside usable RFC5737-like range
	templates := []struct {
		name      string
		source    string
		network   string
		ifaceType string
		desc      string
		bandwidth int
	}{
		{
			name:      "GigabitEthernet0/0",
			source:    "198.51." + itoa(seedOctet) + ".2",
			network:   "198.51." + itoa(seedOctet) + ".0/30",
			ifaceType: "transit",
			desc:      "Auto-discovered transit uplink",
			bandwidth: maxInt(router.CapacityMbps, 1000),
		},
		{
			name:      "GigabitEthernet0/1",
			source:    "203.0." + itoa(seedOctet) + ".2",
			network:   "203.0." + itoa(seedOctet) + ".0/30",
			ifaceType: "peer",
			desc:      "Auto-discovered peering interface",
			bandwidth: maxInt(router.CapacityMbps, 1000),
		},
	}

	if router.Vendor == "frr" {
		templates[0].name = "eth0"
		templates[1].name = "eth1"
	}

	result := make([]*Interface, 0, len(templates))
	for _, template := range templates {
		store.nextInterfaceID++
		enabled, seen := enabledByName[template.name]
		if !seen {
			enabled = true
		}
		iface := &Interface{
			ID:            store.nextInterfaceID,
			RouterID:      routerID,
			InterfaceName: template.name,
			SourceAddress: template.source,
			SourceNetwork: template.network,
			ProviderName:  router.ProviderName,
			InterfaceType: template.ifaceType,
			BandwidthMbps: template.bandwidth,
			Description:   template.desc,
			Enabled:       enabled,
		}
		store.interfaces[iface.ID] = iface
		result = append(result, iface)
	}

	sort.Slice(result, func(i, j int) bool { return result[i].ID < result[j].ID })

	return result, nil
}

// UndoAutoConfigInterfaces restores the previous interface set saved during autoconfig.
func (store *Store) UndoAutoConfigInterfaces(routerID int64) ([]*Interface, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	if _, ok := store.routers[routerID]; !ok {
		return nil, ErrNotFound
	}

	backup, ok := store.lastAutoCfg[routerID]
	if !ok || len(backup) == 0 {
		return nil, ErrNoAutoConfigSnapshot
	}

	for id, iface := range store.interfaces {
		if iface.RouterID == routerID {
			delete(store.interfaces, id)
		}
	}

	result := make([]*Interface, 0, len(backup))
	for _, saved := range backup {
		store.nextInterfaceID++
		restored := cloneInterface(saved)
		restored.ID = store.nextInterfaceID
		store.interfaces[restored.ID] = restored
		result = append(result, restored)
	}

	delete(store.lastAutoCfg, routerID)

	return result, nil
}

// UpdateInterface replaces mutable fields on an existing interface.
func (store *Store) UpdateInterface(id int64, updated *Interface) (*Interface, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	existing, ok := store.interfaces[id]
	if !ok {
		return nil, ErrNotFound
	}

	updated.ID = existing.ID
	updated.RouterID = existing.RouterID
	updated.ProviderName = existing.ProviderName
	store.interfaces[id] = updated

	return updated, nil
}

// CreateInterface adds a new interface to a router.
func (store *Store) CreateInterface(routerID int64, iface *Interface) (*Interface, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	router, ok := store.routers[routerID]
	if !ok {
		return nil, ErrNotFound
	}

	store.nextInterfaceID++
	iface.ID = store.nextInterfaceID
	iface.RouterID = routerID
	iface.ProviderName = router.ProviderName
	store.interfaces[iface.ID] = iface

	return iface, nil
}

// DeleteInterface removes an interface by ID.
func (store *Store) DeleteInterface(id int64) error {
	store.mu.Lock()
	defer store.mu.Unlock()

	if _, ok := store.interfaces[id]; !ok {
		return ErrNotFound
	}

	delete(store.interfaces, id)

	return nil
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

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func cloneInterface(iface *Interface) *Interface {
	return &Interface{
		ID:            iface.ID,
		RouterID:      iface.RouterID,
		InterfaceName: iface.InterfaceName,
		SourceAddress: iface.SourceAddress,
		SourceNetwork: iface.SourceNetwork,
		ProviderName:  iface.ProviderName,
		InterfaceType: iface.InterfaceType,
		BandwidthMbps: iface.BandwidthMbps,
		Description:   iface.Description,
		Enabled:       iface.Enabled,
	}
}

func defaultPollingStages(activeState string) []PollingStage {
	stages := []string{
		"logging into router",
		"fetching routing table",
		"fetching configuration",
		"parsing routing table",
		"pinging network",
	}

	result := make([]PollingStage, 0, len(stages))
	activeIndex := 0
	switch activeState {
	case "pending":
		activeIndex = 0
	case "running":
		activeIndex = 2
	case "failed":
		activeIndex = 3
	default:
		activeIndex = len(stages) - 1
	}

	now := time.Now().UTC()

	for index, name := range stages {
		state := "completed"
		updatedAt := now.Add(time.Duration(index-len(stages)) * 3 * time.Minute)
		var startedAt *time.Time
		var completedAt *time.Time
		switch {
		case index < activeIndex:
			state = "completed"
		case index == activeIndex:
			state = activeState
		default:
			state = "pending"
		}

		if state == "completed" || state == "running" || state == "failed" {
			started := updatedAt.Add(-2 * time.Minute)
			startedAt = &started
		}
		if state == "completed" {
			completed := updatedAt
			completedAt = &completed
		}

		result = append(result, PollingStage{
			Name:        name,
			State:       state,
			StartedAt:   startedAt,
			CompletedAt: completedAt,
			UpdatedAt:   updatedAt,
		})
	}

	return result
}
