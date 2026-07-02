SHELL := /bin/zsh

.PHONY: db-up db-down backend-dev frontend-install frontend-dev

db-up:
	docker compose up -d db

db-down:
	docker compose down

backend-dev:
	cd backend && go run ./cmd/api

frontend-install:
	cd frontend && npm install

frontend-dev:
	cd frontend && npm run dev