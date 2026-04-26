# Kaliyug — ShrimpVerify (Multi-tenant)

## Original Problem Statement
Continuation from prior partial build. Plan: mobile responsiveness, superadmin assigns admins to specific orgs, Block B grader UX (/tasks page with Upcoming/Ongoing/Completed allocations + auto-status + 24h record visibility for graders), Block C lot captures (capture flow picks allocation; pond detail with lot gallery), Block D filters (date range + farm/pond/agent multi-filter on records), Block E realtime via 30s polling. Backend additions: /api/allocations/{id}/complete, /api/records accepts allocation_id, /api/ponds/{id}/captures, superadmin scoped /api/users with org_id. Then ship as a deployable bundle for a GCP VM.

## Roles
- **superadmin** — global; manages orgs and assigns admins
- **admin** — org-scoped; manages PMs and graders within their org
- **manager (PM)** — org-scoped; creates allocations for graders
- **field_agent (grader)** — sees own assigned allocations, captures records, 24h visibility on records

## Architecture
- Backend: FastAPI + Motor (async MongoDB) + bcrypt + PyJWT + google-cloud-vision; mounted at `/api/*`
- Frontend: React 19 + React Router 7 + Tailwind + lucide-react; uses `REACT_APP_BACKEND_URL` with `withCredentials`
- Cookie auth (httpOnly): 12h access + 7d refresh; `COOKIE_SECURE` and `COOKIE_SAMESITE` configurable for HTTP/HTTPS deploys
- Org-scoped data on `users`, `farms`, `ponds`, `allocations`, `records` collections
- Photos stored as base64 inside the record document
- Indexes on id, email, org_id, agent_id, created_at, allocation_id, farm_id

## What's Implemented (2026-04-26)
- Backend: 4 roles, org-scoped CRUD for organizations / farms / ponds / allocations / users; allocation auto-bump on first record; 24h grader visibility; multi-filter on /records (farm_id, pond_id_real, agent_id, from_date, to_date); /ponds/{id}/captures; superadmin scoped /users with org_id; stats endpoint with allocation counts; CSV export; OCR via Vision SDK (lazy + graceful when unavailable); seed superadmin + demo org + admin/pm/grader idempotently
- Frontend: Login (updated demo creds banner), home redirect by role; AppShell with mobile burger nav; Tasks (30s polling, tabs, start-capture deeplink); Allocations CRUD + complete; Farms (with inline ponds); PondDetail (lot gallery); Orgs (superadmin); Users (org column + filter for superadmin); Records (multi-filter + 24h note); Capture (allocation picker pre-fills from `?allocation=` query param); RecordDetail unchanged but compatible; all tables wrapped in `overflow-x-auto`; data-testid coverage
- Deployment: Dockerfile.backend, Dockerfile.frontend (multi-stage with build-arg for REACT_APP_BACKEND_URL), nginx.conf (SPA fallback + /api proxy), docker-compose.yml (mongo + backend + frontend), deploy.sh (auto-install Docker), .env.example, DEPLOY_GCP.md (full step-by-step), USAGE_GUIDE.md (per-role walkthrough), README rewritten
- Repo: pushed to https://github.com/Hrishi1717/kaliyug-shrimpverify (history scrubbed of GCP service-account JSON)

## Test Status
- Manual API smoke tests passed: superadmin login, PM login, PM users list (3 in own org), farm+pond+allocation create chain, grader sees only own upcoming allocations
- Lint clean (ruff + eslint)
- Backend testing agent **deferred** at user's request after credit refresh — main agent recommends running it next iteration

## Backlog / Next
- P1: Run backend testing agent across the 17-feature matrix (see test_credentials.md)
- P1: Add unit tests covering 24h cutoff and allocation auto-bump (existing `test_kaliyug_api.py` is MVP-era)
- P2: WebSocket replacement for 30s polling once user count grows
- P2: Brute-force lockout on /auth/login
- P2: Anti-replay check on photo EXIF
- P2: Charts on Manager dashboard
- P2: Map preview (Leaflet) inside RecordDetail
- P3: PWA manifest + service worker for offline capture caching

## Test Credentials
See `/app/memory/test_credentials.md`.

## Deployment
See `/app/DEPLOY_GCP.md` and `/app/USAGE_GUIDE.md`.
