package main

import (
	"log"
	"net/http"
	"time"

	"github.com/yenchoi/bgpsmartroute/backend/internal/config"
	httpserver "github.com/yenchoi/bgpsmartroute/backend/internal/http"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("load config: %v", err)
	}

	server := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           httpserver.New(cfg).Handler(),
		ReadHeaderTimeout: 5 * time.Second,
	}

	log.Printf("bgpsmartroute api listening on %s (%s)", cfg.HTTPAddr, cfg.AppEnv)
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("serve: %v", err)
	}
}