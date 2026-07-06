package httpserver

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/yenchoi/bgpsmartroute/backend/internal/store"
)

func (server *Server) handleSummary(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, server.store.Summary())
}

func (server *Server) handleSunburst(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, server.store.Sunburst())
}

func (server *Server) handleListRouters(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, map[string]any{"items": server.store.Routers()})
}

type routerRequest struct {
	RouterName          string               `json:"routerName"`
	ProviderName        string               `json:"providerName"`
	Vendor              string               `json:"vendor"`
	RouterModel         string               `json:"routerModel"`
	ManagementAddress   string               `json:"managementAddress"`
	Username            string               `json:"username"`
	AuthMethod          string               `json:"authMethod"`
	PrivateKey          string               `json:"privateKey"`
	Description         string               `json:"description"`
	CapacityMbps        int                  `json:"capacityMbps"`
	Enabled             bool                 `json:"enabled"`
	ParallelPingStreams int                  `json:"parallelPingStreams"`
	TimeBetweenPingsMs  int                  `json:"timeBetweenPingsMs"`
	PingTimeoutMs       int                  `json:"pingTimeoutMs"`
	PollIntervalSeconds int                  `json:"pollIntervalSeconds"`
	BackupIntervalMin   int                  `json:"backupIntervalMinutes"`
	RetentionCount      int                  `json:"retentionCount"`
	PollingStages       []store.PollingStage `json:"pollingStages"`
}

func (payload routerRequest) validate() error {
	if strings.TrimSpace(payload.RouterName) == "" {
		return fmt.Errorf("routerName is required")
	}
	if strings.TrimSpace(payload.ProviderName) == "" {
		return fmt.Errorf("providerName is required")
	}
	if payload.Vendor != "cisco-ios-xe" && payload.Vendor != "frr" {
		return fmt.Errorf("vendor must be cisco-ios-xe or frr")
	}
	if strings.TrimSpace(payload.ManagementAddress) == "" {
		return fmt.Errorf("managementAddress is required")
	}
	if payload.ParallelPingStreams < 1 || payload.ParallelPingStreams > 5000 {
		return fmt.Errorf("parallelPingStreams must be between 1 and 5000")
	}
	if payload.PingTimeoutMs < 100 || payload.PingTimeoutMs > 10000 {
		return fmt.Errorf("pingTimeoutMs must be between 100 and 10000")
	}
	if payload.TimeBetweenPingsMs < 0 || payload.TimeBetweenPingsMs > 10000 {
		return fmt.Errorf("timeBetweenPingsMs must be between 0 and 10000")
	}
	if payload.PollIntervalSeconds < 1 || payload.PollIntervalSeconds > 86400 {
		return fmt.Errorf("pollIntervalSeconds must be between 1 and 86400")
	}
	return nil
}

func (payload routerRequest) withDefaults() routerRequest {
	if strings.TrimSpace(payload.ProviderName) == "" {
		payload.ProviderName = payload.RouterName
	}
	if payload.ParallelPingStreams == 0 {
		payload.ParallelPingStreams = 250
	}
	if payload.PingTimeoutMs == 0 {
		payload.PingTimeoutMs = 1000
	}
	if payload.PollIntervalSeconds == 0 {
		payload.PollIntervalSeconds = 300
	}
	if payload.BackupIntervalMin == 0 {
		payload.BackupIntervalMin = 60
	}
	if payload.RetentionCount == 0 {
		payload.RetentionCount = 30
	}
	if payload.AuthMethod == "" {
		payload.AuthMethod = "private_key_ref"
	}
	return payload
}

func (payload routerRequest) toRouter() *store.Router {
	return &store.Router{
		RouterName:          payload.RouterName,
		ProviderName:        payload.ProviderName,
		Vendor:              payload.Vendor,
		RouterModel:         payload.RouterModel,
		ManagementAddress:   payload.ManagementAddress,
		Username:            payload.Username,
		AuthMethod:          payload.AuthMethod,
		HasPrivateKey:       strings.TrimSpace(payload.PrivateKey) != "",
		KeyTestStatus:       privateKeyStatus(payload.AuthMethod, payload.PrivateKey),
		PrivateKey:          strings.TrimSpace(payload.PrivateKey),
		Description:         payload.Description,
		CapacityMbps:        payload.CapacityMbps,
		Enabled:             payload.Enabled,
		ParallelPingStreams: payload.ParallelPingStreams,
		TimeBetweenPingsMs:  payload.TimeBetweenPingsMs,
		PingTimeoutMs:       payload.PingTimeoutMs,
		PollIntervalSeconds: payload.PollIntervalSeconds,
		BackupIntervalMin:   payload.BackupIntervalMin,
		RetentionCount:      payload.RetentionCount,
		PollingStages:       payload.PollingStages,
	}
}

func (server *Server) handleCreateRouter(response http.ResponseWriter, request *http.Request) {
	var payload routerRequest
	if err := json.NewDecoder(request.Body).Decode(&payload); err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid JSON body")
		return
	}

	payload = payload.withDefaults()
	if err := payload.validate(); err != nil {
		server.writeError(response, http.StatusBadRequest, err.Error())
		return
	}

	created := server.store.CreateRouter(payload.toRouter())
	server.writeJSON(response, http.StatusCreated, created)
}

func (server *Server) handleUpdateRouter(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid router id")
		return
	}

	var payload routerRequest
	if err := json.NewDecoder(request.Body).Decode(&payload); err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid JSON body")
		return
	}

	payload = payload.withDefaults()
	if err := payload.validate(); err != nil {
		server.writeError(response, http.StatusBadRequest, err.Error())
		return
	}

	updated, err := server.store.UpdateRouter(id, payload.toRouter())
	if err != nil {
		server.writeError(response, http.StatusNotFound, "router not found")
		return
	}

	server.writeJSON(response, http.StatusOK, updated)
}

func (server *Server) handleDeleteRouter(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid router id")
		return
	}

	if err := server.store.DeleteRouter(id); err != nil {
		server.writeError(response, http.StatusNotFound, "router not found")
		return
	}

	response.WriteHeader(http.StatusNoContent)
}

func (server *Server) handleEnableRouter(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid router id")
		return
	}

	var payload struct {
		Enabled bool `json:"enabled"`
	}
	if err := json.NewDecoder(request.Body).Decode(&payload); err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid JSON body")
		return
	}

	router, err := server.store.SetRouterEnabled(id, payload.Enabled)
	if err != nil {
		server.writeError(response, http.StatusNotFound, "router not found")
		return
	}

	server.writeJSON(response, http.StatusOK, router)
}

func (server *Server) handleRouterInterfaces(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid router id")
		return
	}

	server.writeJSON(response, http.StatusOK, map[string]any{"items": server.store.InterfacesByRouter(id)})
}

func (server *Server) handleAutoConfigRouterInterfaces(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid router id")
		return
	}

	router, err := server.store.Router(id)
	if err != nil {
		server.writeError(response, http.StatusNotFound, "router not found")
		return
	}

	if router.AuthMethod == "private_key_ref" && router.KeyTestStatus != "passed" {
		server.writeError(response, http.StatusConflict, "run and pass SSH key test before auto-configuring interfaces")
		return
	}

	items, err := server.store.AutoConfigInterfaces(id)
	if err != nil {
		server.writeError(response, http.StatusNotFound, "router not found")
		return
	}

	server.writeJSON(response, http.StatusOK, map[string]any{"items": items})
}

func (server *Server) handleUndoAutoConfigRouterInterfaces(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid router id")
		return
	}

	items, err := server.store.UndoAutoConfigInterfaces(id)
	if err != nil {
		if err == store.ErrNoAutoConfigSnapshot {
			server.writeError(response, http.StatusConflict, "no autoconfig snapshot available to undo")
			return
		}
		server.writeError(response, http.StatusNotFound, "router not found")
		return
	}

	server.writeJSON(response, http.StatusOK, map[string]any{"items": items})
}

func (server *Server) handleSetRouterPrivateKey(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid router id")
		return
	}

	var payload struct {
		PrivateKey string `json:"privateKey"`
	}
	if err := json.NewDecoder(request.Body).Decode(&payload); err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid JSON body")
		return
	}

	privateKey := strings.TrimSpace(payload.PrivateKey)
	if privateKey == "" {
		server.writeError(response, http.StatusBadRequest, "privateKey is required")
		return
	}

	router, err := server.store.SetRouterPrivateKey(id, privateKey)
	if err != nil {
		server.writeError(response, http.StatusNotFound, "router not found")
		return
	}

	server.writeJSON(response, http.StatusOK, router)
}

func (server *Server) handleDeleteRouterPrivateKey(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid router id")
		return
	}

	router, err := server.store.DeleteRouterPrivateKey(id)
	if err != nil {
		server.writeError(response, http.StatusNotFound, "router not found")
		return
	}

	server.writeJSON(response, http.StatusOK, router)
}

func (server *Server) handleTestRouterPrivateKey(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid router id")
		return
	}

	router, err := server.store.TestRouterPrivateKey(id)
	if err != nil {
		server.writeError(response, http.StatusNotFound, "router not found")
		return
	}

	server.writeJSON(response, http.StatusOK, router)
}

func (server *Server) handleListInterfaces(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, map[string]any{"items": server.store.Interfaces()})
}

func (server *Server) handleUpdateInterface(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid interface id")
		return
	}

	var payload struct {
		InterfaceName string `json:"interfaceName"`
		SourceAddress string `json:"sourceAddress"`
		SourceNetwork string `json:"sourceNetwork"`
		InterfaceType string `json:"interfaceType"`
		BandwidthMbps int    `json:"bandwidthMbps"`
		Description   string `json:"description"`
		Enabled       bool   `json:"enabled"`
	}
	if err := json.NewDecoder(request.Body).Decode(&payload); err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if strings.TrimSpace(payload.InterfaceName) == "" {
		server.writeError(response, http.StatusBadRequest, "interfaceName is required")
		return
	}
	if strings.TrimSpace(payload.SourceAddress) == "" {
		server.writeError(response, http.StatusBadRequest, "sourceAddress is required")
		return
	}
	if payload.InterfaceType != "peer" && payload.InterfaceType != "transit" {
		server.writeError(response, http.StatusBadRequest, "interfaceType must be peer or transit")
		return
	}
	if payload.BandwidthMbps < 0 {
		server.writeError(response, http.StatusBadRequest, "bandwidthMbps must be zero or greater")
		return
	}

	updated, err := server.store.UpdateInterface(id, &store.Interface{
		InterfaceName: payload.InterfaceName,
		SourceAddress: payload.SourceAddress,
		SourceNetwork: payload.SourceNetwork,
		InterfaceType: payload.InterfaceType,
		BandwidthMbps: payload.BandwidthMbps,
		Description:   payload.Description,
		Enabled:       payload.Enabled,
	})
	if err != nil {
		server.writeError(response, http.StatusNotFound, "interface not found")
		return
	}

	server.writeJSON(response, http.StatusOK, updated)
}

func (server *Server) handleCreateRouterInterface(response http.ResponseWriter, request *http.Request) {
	routerID, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid router id")
		return
	}

	iface, err := decodeInterfaceRequest(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, err.Error())
		return
	}

	created, err := server.store.CreateInterface(routerID, iface)
	if err != nil {
		server.writeError(response, http.StatusNotFound, "router not found")
		return
	}

	server.writeJSON(response, http.StatusCreated, created)
}

func (server *Server) handleDeleteInterface(response http.ResponseWriter, request *http.Request) {
	id, err := pathID(request)
	if err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid interface id")
		return
	}

	if err := server.store.DeleteInterface(id); err != nil {
		server.writeError(response, http.StatusNotFound, "interface not found")
		return
	}

	response.WriteHeader(http.StatusNoContent)
}

func decodeInterfaceRequest(request *http.Request) (*store.Interface, error) {
	var payload struct {
		InterfaceName string `json:"interfaceName"`
		SourceAddress string `json:"sourceAddress"`
		SourceNetwork string `json:"sourceNetwork"`
		InterfaceType string `json:"interfaceType"`
		BandwidthMbps int    `json:"bandwidthMbps"`
		Description   string `json:"description"`
		Enabled       bool   `json:"enabled"`
	}
	if err := json.NewDecoder(request.Body).Decode(&payload); err != nil {
		return nil, fmt.Errorf("invalid JSON body")
	}
	if strings.TrimSpace(payload.InterfaceName) == "" {
		return nil, fmt.Errorf("interfaceName is required")
	}
	if strings.TrimSpace(payload.SourceAddress) == "" {
		return nil, fmt.Errorf("sourceAddress is required")
	}
	if payload.InterfaceType != "peer" && payload.InterfaceType != "transit" {
		return nil, fmt.Errorf("interfaceType must be peer or transit")
	}
	if payload.BandwidthMbps < 0 {
		return nil, fmt.Errorf("bandwidthMbps must be zero or greater")
	}
	sourceNetwork := strings.TrimSpace(payload.SourceNetwork)
	if sourceNetwork == "" {
		sourceNetwork = strings.TrimSpace(payload.SourceAddress) + "/32"
	}

	return &store.Interface{
		InterfaceName: payload.InterfaceName,
		SourceAddress: strings.TrimSpace(payload.SourceAddress),
		SourceNetwork: sourceNetwork,
		InterfaceType: payload.InterfaceType,
		BandwidthMbps: payload.BandwidthMbps,
		Description:   payload.Description,
		Enabled:       payload.Enabled,
	}, nil
}

func (server *Server) handleListJobs(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, map[string]any{"items": server.store.Jobs()})
}

func (server *Server) handleListDiagnostics(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, map[string]any{"items": server.store.Diagnostics()})
}

func (server *Server) handleRunDiagnostic(response http.ResponseWriter, request *http.Request) {
	var payload struct {
		RouterName      string `json:"routerName"`
		SourceInterface string `json:"sourceInterface"`
		DiagnosticType  string `json:"diagnosticType"`
		Target          string `json:"target"`
	}
	if err := json.NewDecoder(request.Body).Decode(&payload); err != nil {
		server.writeError(response, http.StatusBadRequest, "invalid JSON body")
		return
	}

	if strings.TrimSpace(payload.Target) == "" {
		server.writeError(response, http.StatusBadRequest, "target is required")
		return
	}
	if payload.DiagnosticType != "ping" && payload.DiagnosticType != "traceroute" && payload.DiagnosticType != "bgp_lookup" {
		server.writeError(response, http.StatusBadRequest, "diagnosticType must be ping, traceroute, or bgp_lookup")
		return
	}

	output := mockDiagnosticOutput(payload.DiagnosticType, payload.Target, payload.SourceInterface)
	run := server.store.RunDiagnostic(payload.RouterName, payload.SourceInterface, payload.DiagnosticType, payload.Target, output)
	server.writeJSON(response, http.StatusCreated, run)
}

func (server *Server) handleListConfigSnapshots(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, map[string]any{"items": server.store.ConfigSnapshots()})
}

func (server *Server) handleListBackups(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, map[string]any{"items": server.store.DatabaseBackups()})
}

func (server *Server) handleCreateBackup(response http.ResponseWriter, request *http.Request) {
	backup := server.store.CreateDatabaseBackup()
	server.writeJSON(response, http.StatusCreated, backup)
}

func pathID(request *http.Request) (int64, error) {
	return strconv.ParseInt(request.PathValue("id"), 10, 64)
}

func privateKeyStatus(authMethod string, privateKey string) string {
	if authMethod != "private_key_ref" {
		return "not_applicable"
	}
	if strings.TrimSpace(privateKey) == "" {
		return "missing"
	}
	return "untested"
}

func mockDiagnosticOutput(diagnosticType, target, source string) string {
	switch diagnosticType {
	case "ping":
		return fmt.Sprintf("PING %s from %s: 3 packets\n64 bytes from %s: time=14.2 ms\n64 bytes from %s: time=15.0 ms\n64 bytes from %s: time=14.6 ms\nrtt min/avg/max = 14.2/14.6/15.0 ms, 0%% loss", target, source, target, target, target)
	case "traceroute":
		return fmt.Sprintf("traceroute to %s from %s\n 1  10.0.0.1  1.1 ms\n 2  203.0.113.1  4.3 ms\n 3  %s  14.5 ms", target, source, target)
	case "bgp_lookup":
		return fmt.Sprintf("BGP routing table entry for %s\n  Path: 64500 64510 i\n  Local preference 100, valid, external, best\n  Next hop via %s", target, source)
	default:
		return ""
	}
}
