# Kaliyug — ShrimpVerify System

## Original Problem Statement
Build a PWA per the ShrimpVerify Technical Documentation: shrimp-farm operatives photograph weighing scales; OCR extracts the weight, GPS is captured, photo + extracted text are stored as an audit-grade record. Two roles: Field Agent (capture only) and Manager (view/edit/delete/export, manage users). Theme: dark mode with shrimp imagery. App name: Kaliyug.

## Tech Stack
- **Frontend**: React 19, React Router v7, Tailwind, lucide-react, custom dark "Oceanic Industrial" theme (Chivo / IBM Plex Sans / JetBrains Mono)
- **Backend**: FastAPI, motor (async MongoDB), bcrypt, PyJWT, google-cloud-vision SDK
- **DB**: MongoDB
- **OCR**: Google Cloud Vision API (`text_detection`) via service-account JSON
- **Auth**: JWT with httpOnly cookies (access 12h + refresh 7d), bcrypt, role-based (`field_agent`, `manager`)

## Architecture
- Backend served at `/api/*` (port 8001)
- Frontend uses `REACT_APP_BACKEND_URL` and `withCredentials: true`
- Photos stored as base64 inside the record document
- Vision API credentials at `/app/backend/credentials/gcp-service-account.json`
- Admin + demo agent seeded on startup (idempotent)

## What's Implemented (2026-04-25)
- Auth: register, login, logout, me, refresh (httpOnly cookies)
- Roles enforced backend + frontend (ProtectedRoute with optional role)
- Records: create / list (filter+search) / get / patch / delete / export.csv
- OCR endpoint `/api/ocr/extract` (returns full_text, detected_weight, candidates)
- Stats endpoint
- Users management (manager-only)
- Field Agent flow: photo capture (file/camera), OCR auto-fill, GPS auto-capture, manual override, submit
- Manager dashboard: hero + stat cards + recent captures table
- Records page with filters and CSV export
- Record detail with audit photo, edit, delete, GPS link to OpenStreetMap
- Login screen with shrimp/ocean imagery, dark Oceanic theme
- Comprehensive `data-testid` coverage

## Test Status
- Backend: 19/21 pytest cases passing on first run; export.csv route ordering bug fixed → both blocked tests now pass (verified via curl: 200 for manager, 403 for agent).
- Frontend: smoke flows (login/dashboard/records/users/capture/logout/role redirect) all green.
- OCR endpoint: structurally correct; contingent on user enabling billing on GCP project `kaliyug-494413`. App degrades gracefully — agent can still enter weight manually.

## Backlog / Next
- P1: Re-test once GCP billing is enabled (real Vision OCR)
- P1: PWA manifest + service worker for offline capture caching
- P2: Brute-force lockout on /auth/login
- P2: Map preview (Leaflet) inside record detail instead of OSM link
- P2: Anti-replay check (reject photos with timestamp/EXIF older than X minutes)
- P2: Charts on Manager dashboard (weight by day/agent)

## Test Credentials
See `/app/memory/test_credentials.md`.
