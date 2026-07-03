---
name: start-server
description: 'Start the BGPSmartroute local development servers. Use for launching the Go backend API, the Vite frontend, or both when setting up the app locally.'
user-invocable: true
---

# Start Server

Use this skill when you want to bring up the local BGPSmartroute app for development or verification.

## What it does

- Starts the backend API from `backend/cmd/api` on `:8080`.
- Starts the frontend Vite dev server from `frontend/` on `http://127.0.0.1:4173/`.
- Uses the repo's documented local startup flow.

## When to Use

- You need the API running for browser testing or curl checks.
- You need the React frontend running against the local API.
- You want both services available for end-to-end manual verification.

## Procedure

1. Start the backend:
   - `cd backend && go run ./cmd/api`
2. Start the frontend in a second terminal:
   - `cd frontend && npm run dev -- --host 127.0.0.1 --port 4173`
3. Verify the services are reachable:
   - Backend: `http://localhost:8080`
   - Frontend: `http://127.0.0.1:4173/`

## After Success

When startup succeeds, report the reachable IP addresses or URLs clearly:

- Backend: `http://127.0.0.1:8080` and `http://localhost:8080`
- Frontend: `http://127.0.0.1:4173/`
- If the frontend is bound to `0.0.0.0`, also include the machine's LAN IP so it can be opened from another device on the same network.

Then give brief next steps:

1. Open the frontend URL in a browser.
2. Check the backend health or API endpoint if needed.
3. If something is not loading, confirm the terminal is still running and the ports are not blocked.

## Notes

- The backend can run without the database for the current prototype flow.
- If a port bind fails in a restricted environment, rerun the process with the appropriate local execution permissions.