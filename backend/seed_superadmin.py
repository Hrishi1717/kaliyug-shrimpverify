"""
Manual seed/reset script for the superadmin account.

Use this if Mongo is empty for any reason and you want to (re)create the superadmin
without restarting the backend. Reads MONGO_URL, DB_NAME, ADMIN_EMAIL,
ADMIN_PASSWORD from environment (or backend/.env if run from repo root).

Usage (from inside the backend container or with the venv active):
    python -m backend.seed_superadmin
or
    docker compose exec backend python -m backend.seed_superadmin
"""
from __future__ import annotations

import asyncio
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
import bcrypt
from motor.motor_asyncio import AsyncIOMotorClient

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")


def _hash(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


async def main() -> int:
    mongo_url = os.environ.get("MONGO_URL")
    db_name = os.environ.get("DB_NAME")
    if not mongo_url or not db_name:
        print("ERROR: MONGO_URL and DB_NAME must be set in env or backend/.env", file=sys.stderr)
        return 1

    email = (os.environ.get("ADMIN_EMAIL") or "superadmin@kaliyug.com").lower()
    pw = os.environ.get("ADMIN_PASSWORD") or "ChangeMe123!"

    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]
    existing = await db.users.find_one({"email": email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": email,
            "name": "Super Admin",
            "role": "superadmin",
            "org_id": None,
            "password_hash": _hash(pw),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        print(f"Created superadmin {email}")
    else:
        await db.users.update_one(
            {"email": email},
            {"$set": {"role": "superadmin", "password_hash": _hash(pw)}},
        )
        print(f"Reset superadmin {email} (password updated)")
    client.close()
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
