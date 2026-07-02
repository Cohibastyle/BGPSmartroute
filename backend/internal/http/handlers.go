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
	RouterName          string `json:"routerName"`
	ProviderName        string `json:"providerName"`
	Vendor              string `json:"vendor"`
	ManagementAddress   string `json:"managementAddress"`
	Username            string `json:"username"`
	AuthMethod          string `json:"authMethod"`
	Description         string `json:"description"`
	CapacityMbps        int    `json:"capacityMbps"`
	Enabled             bool   `json:"enabled"`
	ParallelPingStreams int    `json:"parallelPingStreams"`
	TimeBetweenPingsMs  int    `json:"timeBetweenPingsMs"`
	PingTimeoutMs       int    `json:"pingTimeoutMs"`
	BackupIntervalMin   int    `json:"backupIntervalMinutes"`
	RetentionCount      int    `json:"retentionCount"`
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
	return nil
}

func (payload routerRequest) withDefaults() routerRequest {
	if payload.ParallelPingStreams == 0 {
		payload.ParallelPingStreams = 250
	}
	if payload.PingTimeoutMs == 0 {
		payload.PingTimeoutMs = 1000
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
		ManagementAddress:   payload.ManagementAddress,
		Username:            payload.Username,
		AuthMethod:          payload.AuthMethod,
		Description:         payload.Description,
		CapacityMbps:        payload.CapacityMbps,
		Enabled:             payload.Enabled,
		ParallelPingStreams: payload.ParallelPingStreams,
		TimeBetweenPingsMs:  payload.TimeBetweenPingsMs,
		PingTimeoutMs:       payload.PingTimeoutMs,
		BackupIntervalMin:   payload.BackupIntervalMin,
		RetentionCount:      payload.RetentionCount,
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

func (server *Server) handleListInterfaces(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, map[string]any{"items": server.store.Interfaces()})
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
