package httpserver

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/yenchoi/bgpsmartroute/backend/internal/config"
	"github.com/yenchoi/bgpsmartroute/backend/internal/store"
)

type Server struct {
	config config.Config
	mux    *http.ServeMux
	store  *store.Store

	startedAt time.Time
}

func New(cfg config.Config) *Server {
	server := &Server{
		config:    cfg,
		mux:       http.NewServeMux(),
		store:     store.New(),
		startedAt: time.Now().UTC(),
	}

	server.routes()

	return server
}

func (server *Server) Handler() http.Handler {
	return server.withCORS(server.mux)
}

func (server *Server) routes() {
	server.mux.HandleFunc("GET /healthz", server.handleHealth)
	server.mux.HandleFunc("GET /api/v1/meta", server.handleMeta)

	server.mux.HandleFunc("GET /api/v1/dashboard/summary", server.handleSummary)
	server.mux.HandleFunc("GET /api/v1/sunburst", server.handleSunburst)

	server.mux.HandleFunc("GET /api/v1/routers", server.handleListRouters)
	server.mux.HandleFunc("POST /api/v1/routers", server.handleCreateRouter)
	server.mux.HandleFunc("PUT /api/v1/routers/{id}", server.handleUpdateRouter)
	server.mux.HandleFunc("DELETE /api/v1/routers/{id}", server.handleDeleteRouter)
	server.mux.HandleFunc("POST /api/v1/routers/{id}/enable", server.handleEnableRouter)
	server.mux.HandleFunc("POST /api/v1/routers/{id}/private-key", server.handleSetRouterPrivateKey)
	server.mux.HandleFunc("DELETE /api/v1/routers/{id}/private-key", server.handleDeleteRouterPrivateKey)
	server.mux.HandleFunc("POST /api/v1/routers/{id}/private-key/test", server.handleTestRouterPrivateKey)
	server.mux.HandleFunc("GET /api/v1/routers/{id}/interfaces", server.handleRouterInterfaces)
	server.mux.HandleFunc("POST /api/v1/routers/{id}/interfaces", server.handleCreateRouterInterface)
	server.mux.HandleFunc("POST /api/v1/routers/{id}/interfaces/autoconfig", server.handleAutoConfigRouterInterfaces)
	server.mux.HandleFunc("POST /api/v1/routers/{id}/interfaces/autoconfig/undo", server.handleUndoAutoConfigRouterInterfaces)

	server.mux.HandleFunc("GET /api/v1/interfaces", server.handleListInterfaces)
	server.mux.HandleFunc("PUT /api/v1/interfaces/{id}", server.handleUpdateInterface)
	server.mux.HandleFunc("DELETE /api/v1/interfaces/{id}", server.handleDeleteInterface)
	server.mux.HandleFunc("GET /api/v1/jobs", server.handleListJobs)

	server.mux.HandleFunc("GET /api/v1/diagnostics", server.handleListDiagnostics)
	server.mux.HandleFunc("POST /api/v1/diagnostics", server.handleRunDiagnostic)

	server.mux.HandleFunc("GET /api/v1/config-snapshots", server.handleListConfigSnapshots)
	server.mux.HandleFunc("GET /api/v1/backups", server.handleListBackups)
	server.mux.HandleFunc("POST /api/v1/backups", server.handleCreateBackup)
}

func (server *Server) handleHealth(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, map[string]any{
		"status":      "ok",
		"environment": server.config.AppEnv,
	})
}

func (server *Server) handleMeta(response http.ResponseWriter, request *http.Request) {
	server.writeJSON(response, http.StatusOK, map[string]any{
		"service":           "bgpsmartroute-api",
		"environment":       server.config.AppEnv,
		"startedAt":         server.startedAt.Format(time.RFC3339),
		"supportedRouters":  []string{"cisco-ios-xe", "frr"},
		"timescaleDeferred": true,
		"frontendOrigin":    server.config.FrontendOrigin,
		"phase":             5,
	})
}

func (server *Server) writeJSON(response http.ResponseWriter, statusCode int, payload any) {
	response.Header().Set("Content-Type", "application/json")
	response.WriteHeader(statusCode)

	_ = json.NewEncoder(response).Encode(payload)
}

func (server *Server) writeError(response http.ResponseWriter, statusCode int, message string) {
	server.writeJSON(response, statusCode, map[string]string{"error": message})
}

func (server *Server) withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(response http.ResponseWriter, request *http.Request) {
		response.Header().Set("Access-Control-Allow-Origin", "*")
		response.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		response.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		if request.Method == http.MethodOptions {
			response.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(response, request)
	})
}
