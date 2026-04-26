#!/usr/bin/env bash
# Kaliyug — one-shot deploy script for a fresh GCP Compute Engine VM (Debian/Ubuntu)
set -euo pipefail

if [ ! -f .env ]; then
  echo "Copy .env.example to .env and edit values first."; exit 1
fi

# Install Docker + compose plugin if missing
if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
  sudo apt-get update
  sudo apt-get install -y ca-certificates curl gnupg
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/$(. /etc/os-release; echo "$ID")/gpg \
    | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  sudo chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/$(. /etc/os-release; echo "$ID") $(. /etc/os-release; echo "$VERSION_CODENAME") stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo usermod -aG docker "$USER" || true
fi

if [ ! -f backend/credentials/gcp-service-account.json ]; then
  echo "WARNING: backend/credentials/gcp-service-account.json missing — OCR will be unavailable."
fi

echo "Building and launching containers..."
sudo docker compose --env-file .env up -d --build

echo
echo "---"
echo "Deployed. Open http://<VM_IP> in browser."
echo "First-boot seeded users:"
echo "  superadmin@kaliyug.com / \$ADMIN_PASSWORD"
echo "  admin@kaliyug.com / admin123"
echo "  pm@kaliyug.com / pm123"
echo "  agent@kaliyug.com / agent123"
echo "---"
sudo docker compose ps
