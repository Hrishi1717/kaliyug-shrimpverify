# Deploying Kaliyug ShrimpVerify on a GCP VM

End-to-end guide. ~15 minutes from a clean GCP project to a running app.

---

## 1. Create the VM

In the GCP Console (or with `gcloud`), provision a small Compute Engine instance.

```bash
gcloud compute instances create kaliyug-vm \
  --zone=asia-south1-a \
  --machine-type=e2-small \
  --image-family=debian-12 \
  --image-project=debian-cloud \
  --boot-disk-size=20GB \
  --tags=http-server,https-server
```

Recommended specs:
- **Machine**: `e2-small` (2 vCPU, 2 GB) — enough for ~50 captures/min. Bump to `e2-medium` for heavier loads.
- **Disk**: 20 GB minimum (records hold base64 photos; budget ~50 KB per record after compression).
- **OS**: Debian 12 or Ubuntu 22.04.
- **Tags**: `http-server`, `https-server` so the default GCP firewall rules apply.

If your project does not have the default `default-allow-http` rule, create it:

```bash
gcloud compute firewall-rules create allow-http  --allow tcp:80  --target-tags=http-server
gcloud compute firewall-rules create allow-https --allow tcp:443 --target-tags=https-server
```

Note the **External IP** of the VM — you will need it (e.g. `34.93.xx.xx`).

---

## 2. (Optional but recommended) Set up a Cloud Vision service account

The OCR feature uses Google Cloud Vision. Skip this section to deploy without OCR — graders can still type weights manually.

1. **Enable the API** for your project:
   ```bash
   gcloud services enable vision.googleapis.com
   ```
2. **Make sure billing is enabled** on the project (Vision API is a paid API; it has a generous free tier of 1,000 units/month).
3. **Create a service account** with role `Cloud Vision API User`:
   ```bash
   gcloud iam service-accounts create kaliyug-vision \
     --display-name="Kaliyug Vision OCR"
   gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
     --member="serviceAccount:kaliyug-vision@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
     --role="roles/serviceusage.serviceUsageConsumer"
   gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
     --member="serviceAccount:kaliyug-vision@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
     --role="roles/aiplatform.user"
   ```
4. **Download the JSON key**:
   ```bash
   gcloud iam service-accounts keys create gcp-vision.json \
     --iam-account=kaliyug-vision@YOUR_PROJECT_ID.iam.gserviceaccount.com
   ```
   You will upload this file to the VM in the next step.

---

## 3. Connect to the VM and install dependencies

```bash
gcloud compute ssh kaliyug-vm --zone=asia-south1-a
```

Update and install Git (Docker is installed automatically by `deploy.sh`):

```bash
sudo apt-get update && sudo apt-get install -y git
```

---

## 4. Clone the repository

```bash
git clone https://github.com/Hrishi1717/kaliyug-shrimpverify.git
cd kaliyug-shrimpverify
```

If your repo is private, use a Personal Access Token in the URL or set up an SSH deploy key.

---

## 5. Configure `.env`

```bash
cp .env.example .env
nano .env
```

Edit at minimum these lines:

```ini
JWT_SECRET=<paste output of: openssl rand -hex 32>
REACT_APP_BACKEND_URL=http://<YOUR_VM_PUBLIC_IP>
FRONTEND_URL=http://<YOUR_VM_PUBLIC_IP>
ADMIN_PASSWORD=<choose a strong password>

# For first HTTP-only deploy, keep these as-is:
COOKIE_SECURE=false
COOKIE_SAMESITE=lax
```

Save and exit (`Ctrl+O`, `Enter`, `Ctrl+X` in nano).

> **Why `COOKIE_SECURE=false`?** Browsers refuse to set "Secure" cookies over plain HTTP, which would silently break login. Once you add HTTPS (Section 9), flip both `COOKIE_SECURE` and `COOKIE_SAMESITE` for stronger security.

---

## 6. Upload the Vision service account JSON (skip if you skipped OCR)

From your **local machine**, push the key file you generated in Section 2:

```bash
gcloud compute scp gcp-vision.json kaliyug-vm:~/kaliyug-shrimpverify/backend/credentials/gcp-service-account.json --zone=asia-south1-a
```

Or `cat` it into `nano backend/credentials/gcp-service-account.json` on the VM directly.

---

## 7. Deploy

From inside `~/kaliyug-shrimpverify` on the VM:

```bash
chmod +x deploy.sh
./deploy.sh
```

`deploy.sh` will:
- Install Docker + Docker Compose plugin if not already present
- Build the backend image (FastAPI + Mongo driver + Vision SDK)
- Build the frontend image (React → static files served by nginx)
- Start three containers: `mongo`, `backend`, `frontend`

When it finishes you'll see:

```
NAME                 STATUS         PORTS
kaliyug-backend-1    Up (healthy)   8001/tcp
kaliyug-frontend-1   Up (healthy)   0.0.0.0:80->80/tcp
kaliyug-mongo-1      Up (healthy)   127.0.0.1:27017->27017/tcp
```

---

## 8. Verify

In a browser, open `http://<YOUR_VM_PUBLIC_IP>`. You should see the Kaliyug login screen.

Log in with the seeded **superadmin** account (Email = `ADMIN_EMAIL`, Password = `ADMIN_PASSWORD` from your `.env`).

> **No data visible / login fails on a fresh DB?** That happens if backend failed on first boot before seeding. Run the manual seeder:
> ```bash
> sudo docker compose exec backend python -m backend.seed_superadmin
> ```
> It is idempotent and safe to re-run.

Quick health checks from the VM shell:

```bash
curl http://localhost/api/                # {"app":"Kaliyug ShrimpVerify","status":"ok"}
sudo docker compose logs -f backend       # follow backend logs
sudo docker compose logs -f frontend      # follow nginx logs
```

---

## 9. (Recommended) Add HTTPS with a free certificate

HTTPS unlocks `Secure` cookies, geolocation in some mobile browsers, and avoids "Not Secure" warnings.

### Option A — Caddy (simplest)

1. Point a domain (e.g. `kaliyug.example.com`) to the VM's external IP via an A record.
2. On the VM, replace the `frontend` block in `docker-compose.yml` with a Caddy reverse proxy or run Caddy on the host. Minimal `Caddyfile`:
   ```
   kaliyug.example.com {
       reverse_proxy localhost:80
   }
   ```
3. Update `.env`:
   ```ini
   REACT_APP_BACKEND_URL=https://kaliyug.example.com
   FRONTEND_URL=https://kaliyug.example.com
   COOKIE_SECURE=true
   COOKIE_SAMESITE=lax
   ```
4. Rebuild: `sudo docker compose up -d --build`.

### Option B — nginx + certbot

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d kaliyug.example.com
```
Then update `.env` (same three variables as above) and rebuild.

---

## 10. Operations

### Update to a newer version

```bash
cd ~/kaliyug-shrimpverify
git pull
sudo docker compose up -d --build
```

### Backup MongoDB

```bash
sudo docker compose exec mongo mongodump --archive --gzip > kaliyug-$(date +%F).gz
```

### Restore

```bash
gunzip -c kaliyug-2026-04-26.gz | sudo docker compose exec -T mongo mongorestore --archive --gzip
```

### View logs

```bash
sudo docker compose logs -f backend
sudo docker compose logs -f frontend
sudo docker compose logs -f mongo
```

### Restart all services

```bash
sudo docker compose restart
```

### Tear down (keeps Mongo data volume)

```bash
sudo docker compose down
```

### Tear down and wipe data

```bash
sudo docker compose down -v
```

---

## Troubleshooting

| Page shows but `/api/...` returns 404 with a doubled `/api/api/...` in the URL | `REACT_APP_BACKEND_URL` was set to `http://VM_IP/api` instead of `http://VM_IP` | Edit `.env`: drop the trailing `/api`, then `sudo docker compose up -d --build frontend`. (The frontend tolerates both now, but on older builds you must rebuild.) |
| Login returns "Invalid email or password" on a fresh deploy | Mongo volume is empty and the superadmin was never seeded (often because backend crashed on first boot) | Verify `JWT_SECRET` is set in `.env`, then run `sudo docker compose exec backend python -m backend.seed_superadmin`. |
| Page shows but `/api/...` returns 502 | Backend crash on boot | `sudo docker compose logs backend` — most common: missing `JWT_SECRET` |
| Login submit spins, then "Network Error" | `REACT_APP_BACKEND_URL` mismatch with the URL in your browser bar | Edit `.env`, rebuild `docker compose up -d --build frontend` |
| Login succeeds but auth dies on next request | `COOKIE_SECURE=true` on plain HTTP | Set `COOKIE_SECURE=false`, restart backend |
| OCR returns 503 | Vision JSON missing or billing not enabled on the GCP project | Verify file at `backend/credentials/gcp-service-account.json`, enable billing |
| Photo upload returns 413 | nginx body-size cap | Already raised to 25 MB in `nginx.conf`. Increase if needed. |
| GPS not captured on mobile | Browser blocks geolocation on HTTP | Move to HTTPS (Section 9) |

---

## Cost note

A typical setup (e2-small + 20 GB disk + low egress) runs about **$13–18/month** in `asia-south1`. The Vision API stays in the free tier for the first 1,000 OCRs each month.
