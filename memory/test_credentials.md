# Test Credentials

This file is intentionally minimal — production deploys seed only one account from the `.env` file:

- **Superadmin** — email = `ADMIN_EMAIL`, password = `ADMIN_PASSWORD` (set in `/app/backend/.env` for local dev, or the root `.env` for VM deploy).

All other users (admins, PMs, graders) must be created through the UI by the superadmin.

If you wipe Mongo and need to re-seed the superadmin, run:

```bash
sudo docker compose exec backend python -m backend.seed_superadmin
```
