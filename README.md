# Kaliyug — ShrimpVerify

Multi-tenant shrimp-farm weight verification system. Field graders photograph weighing scales; OCR extracts the weight, GPS + photo are stored as audit-grade records, scoped per-organization.

> Tamper-proof weight capture from pond to ledger.

## What's inside

- **4-tier RBAC** — superadmin · admin · PM · grader
- **Org-scoped data** — every farm, pond, allocation and record belongs to exactly one organization
- **Allocations workflow** — Upcoming → Ongoing (auto on first capture) → Completed
- **Tasks page** with **30-second polling** for graders
- **Multi-filter records** (farm / pond / agent / date range)
- **Pond lot gallery** — every capture ever made for a pond
- **24-hour grader visibility** — graders can review/edit only their last day's work
- **Mobile-responsive** — burger nav, horizontally-scrolling tables, single-column capture flow on phones
- **Google Cloud Vision OCR** with graceful manual fallback
- **CSV export** of an org's full ledger
- **httpOnly JWT cookies + bcrypt** auth with org-scoped enforcement on every endpoint

## Stack

| Layer | Tech |
| --- | --- |
| Frontend | React 19 · React Router 7 · Tailwind · lucide-react · craco |
| Backend | FastAPI · motor (async MongoDB) · bcrypt · PyJWT · google-cloud-vision |
| Database | MongoDB 7 |
| Reverse proxy | nginx (serves built React + proxies `/api` to FastAPI) |
| Orchestration | Docker Compose |

## Repository layout

```
.
├── backend/              FastAPI app, server.py is the single source
├── frontend/             React app (craco)
├── Dockerfile.backend    Backend image
├── Dockerfile.frontend   Frontend (nginx static) image
├── docker-compose.yml    3 services: mongo + backend + frontend
├── nginx.conf            Static + /api proxy
├── deploy.sh             One-shot installer for a fresh GCP VM
├── .env.example          Copy to .env and fill in
├── DEPLOY_GCP.md         Step-by-step GCP deployment guide
└── USAGE_GUIDE.md        Walkthrough for every role
```

## Quick start (GCP VM, ~15 minutes)

Full guide: [DEPLOY_GCP.md](./DEPLOY_GCP.md)

```bash
git clone https://github.com/Hrishi1717/kaliyug-shrimpverify.git
cd kaliyug-shrimpverify
cp .env.example .env       # edit JWT_SECRET, REACT_APP_BACKEND_URL, FRONTEND_URL
chmod +x deploy.sh
./deploy.sh                # installs Docker if missing, builds, runs
```

Open `http://<VM_IP>` and log in with the seeded superadmin (credentials from your `.env`).

## Using the app

Full walkthrough per role: [USAGE_GUIDE.md](./USAGE_GUIDE.md)

In a nutshell:
1. **Superadmin** creates an Org and an Admin for it.
2. **Admin** adds PMs and graders, and registers the farms + ponds.
3. **PM** creates allocations (= one harvest = one pond × one grader × one lot label).
4. **Grader** opens the Tasks page on a phone, taps a task, photographs the scale, submits.
5. PM/Admin filter the **Records** page and **Export CSV** for accounting.

## Local development

The repo runs unchanged inside the Emergent dev environment:
- Backend at `http://localhost:8001` (supervisor-managed via `uvicorn`)
- Frontend at `http://localhost:3000` (craco)
- Env files: `backend/.env`, `frontend/.env`

For VM deploy, all configuration is consolidated into the root `.env` and consumed by `docker-compose.yml`.

## Default seeded account

On first backend boot the system seeds **only one** account from your `.env`:

| Role | Email | Password |
| --- | --- | --- |
| Superadmin | value of `ADMIN_EMAIL` | value of `ADMIN_PASSWORD` |

Log in with that account. From there:
1. Create your real **Org** (Orgs page).
2. Create an **Admin** user inside that org (Users page).
3. The admin then provisions PMs, graders, farms and ponds.

If MongoDB is empty and the superadmin row is missing for any reason, run the manual seeder:

```bash
sudo docker compose exec backend python -m backend.seed_superadmin
```

## License

Private / internal — no public license attached. Reach out before reusing.
