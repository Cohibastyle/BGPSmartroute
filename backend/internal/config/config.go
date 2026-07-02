package config

import (
	"fmt"
	"os"
)

type Config struct {
	AppEnv   string
	HTTPAddr string
	DatabaseDSN string
	MasterKey string
	FrontendOrigin string
}

func Load() (Config, error) {
	config := Config{
		AppEnv:         getEnv("APP_ENV", "development"),
		HTTPAddr:       getEnv("HTTP_ADDR", ":8080"),
		DatabaseDSN:    getEnv("DATABASE_DSN", "postgres://bgpsmartroute:bgpsmartroute@localhost:5432/bgpsmartroute?sslmode=disable"),
		MasterKey:      os.Getenv("APP_MASTER_KEY"),
		FrontendOrigin: getEnv("FRONTEND_ORIGIN", "http://localhost:5173"),
	}

	if config.MasterKey == "" && config.AppEnv != "development" {
		return Config{}, fmt.Errorf("APP_MASTER_KEY is required outside development")
	}

	return config, nil
}

func getEnv(name, fallback string) string {
	value := os.Getenv(name)
	if value == "" {
		return fallback
	}

	return value
}