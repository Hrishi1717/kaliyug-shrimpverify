# Kaliyug — ShrimpVerify

Multi-tenant shrimp-farm weight verification system. Field graders photograph weighing scales; OCR extracts the weight; GPS + photo are stored as audit-grade records, scoped per-organization.

## Roles
- **Superadmin** — manages organizations, assigns admins to orgs.
- **Admin** — org-scoped; provisions PMs and graders.
- **Manager (PM)** — creates allocations (lots) for graders, manages farms/ponds.
- **Grader (Field Agent)** — sees assigned allocations; captures records; 24h record visibility.

## Key Features
- 4-tier RBAC with org-scoped data
- Allocations workflow: Upcoming → Ongoing (auto on first capture) → Completed
- 30-second polling on Tasks page
- Lot captures: records stamped with `allocation_id`, `farm_id`, `pond_id`
- Pond detail with lot gallery
- Multi-filter records (farm/pond/agent/date-range)
- Mobile-responsive (all tables scroll horizontally; burger nav)
- Google Cloud Vision OCR
- httpOnly JWT cookie auth, bcrypt
- CSV export

## Deploy to GCP VM (any Debian/Ubuntu)

```bash
git clone <repo> kaliyug && cd kaliyug
cp .env.example .env
# edit .env: set JWT_SECRET, REACT_APP_BACKEND_URL (your VM public IP), FRONTEND_URL
# (optional) place GCP service account JSON at backend/credentials/gcp-service-account.json
chmod +x deploy.sh
./deploy.sh
```

Open `http://<VM_IP>` — login with seeded credentials (printed at end of deploy).

## Open firewall on GCP
```bash
gcloud compute firewall-rules create allow-http --allow tcp:80 --target-tags=http-server
gcloud compute instances add-tags <VM_NAME> --tags=http-server --zone=<ZONE>
```

## Stack
- Backend: FastAPI + Motor (async MongoDB) + bcrypt + PyJWT + google-cloud-vision
- Frontend: React 19 + React Router 7 + Tailwind + lucide-react
- Infra: Docker Compose (mongo + backend + nginx-served frontend)

## Local dev
Backend is supervisor-managed at `:8001`; frontend at `:3000` via craco. See `/app/backend/.env` and `/app/frontend/.env`.
