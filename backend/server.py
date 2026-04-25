from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import re
import io
import csv
import uuid
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Literal

import bcrypt
import jwt
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, Body
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field

from google.cloud import vision

# ---------------- Logging ----------------
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("kaliyug")

# ---------------- DB ----------------
mongo_url = os.environ["MONGO_URL"]
mongo_client = AsyncIOMotorClient(mongo_url)
db = mongo_client[os.environ["DB_NAME"]]

# ---------------- App ----------------
app = FastAPI(title="Kaliyug - ShrimpVerify API")
api = APIRouter(prefix="/api")

JWT_ALGORITHM = "HS256"
ACCESS_MIN = 60 * 12  # 12 hours (field convenience)
REFRESH_DAYS = 7

# ---------------- Vision client (lazy) ----------------
_vision_client: Optional[vision.ImageAnnotatorClient] = None
def get_vision_client() -> vision.ImageAnnotatorClient:
    global _vision_client
    if _vision_client is None:
        _vision_client = vision.ImageAnnotatorClient()
    return _vision_client

# ---------------- Auth helpers ----------------
def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()

def verify_password(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False

def jwt_secret() -> str:
    return os.environ["JWT_SECRET"]

def create_access(uid: str, email: str, role: str) -> str:
    return jwt.encode(
        {"sub": uid, "email": email, "role": role,
         "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_MIN), "type": "access"},
        jwt_secret(), algorithm=JWT_ALGORITHM)

def create_refresh(uid: str) -> str:
    return jwt.encode(
        {"sub": uid, "exp": datetime.now(timezone.utc) + timedelta(days=REFRESH_DAYS), "type": "refresh"},
        jwt_secret(), algorithm=JWT_ALGORITHM)

def set_auth_cookies(response: Response, access: str, refresh: str):
    common = dict(httponly=True, secure=True, samesite="none", path="/")
    response.set_cookie("access_token", access, max_age=ACCESS_MIN * 60, **common)
    response.set_cookie("refresh_token", refresh, max_age=REFRESH_DAYS * 86400, **common)

def clear_auth_cookies(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        h = request.headers.get("Authorization", "")
        if h.startswith("Bearer "):
            token = h[7:]
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(token, jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(401, "Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(401, "User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")

async def require_manager(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "manager":
        raise HTTPException(403, "Manager role required")
    return user

# ---------------- Models ----------------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1)
    role: Literal["field_agent", "manager"] = "field_agent"

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: str
    created_at: str

class OCRIn(BaseModel):
    image_base64: str  # data URL or raw base64

class OCROut(BaseModel):
    full_text: str
    detected_weight: Optional[float]
    candidates: List[str]

class GPS(BaseModel):
    latitude: float
    longitude: float
    accuracy: Optional[float] = None

class RecordIn(BaseModel):
    weight_kg: float
    raw_ocr_text: Optional[str] = ""
    photo_base64: str  # data URL or raw base64
    gps: GPS
    species: Optional[str] = "Vannamei"
    pond_id: Optional[str] = ""
    notes: Optional[str] = ""

class RecordUpdate(BaseModel):
    weight_kg: Optional[float] = None
    species: Optional[str] = None
    pond_id: Optional[str] = None
    notes: Optional[str] = None

class RecordOut(BaseModel):
    id: str
    weight_kg: float
    raw_ocr_text: str
    photo_base64: str
    gps: GPS
    species: str
    pond_id: str
    notes: str
    agent_id: str
    agent_name: str
    agent_email: str
    created_at: str
    updated_at: Optional[str] = None

# ---------------- OCR helpers ----------------
NUM_RE = re.compile(r"-?\d+(?:[\.,]\d+)?")

def strip_data_url(b64: str) -> str:
    if "," in b64 and b64.lstrip().startswith("data:"):
        return b64.split(",", 1)[1]
    return b64

def extract_weight(full_text: str) -> tuple[Optional[float], List[str]]:
    """Pick the most plausible weight from OCR text. Strategy: largest numeric value within plausible range.
    Falls back to first number if none in range."""
    candidates = NUM_RE.findall(full_text or "")
    parsed: List[float] = []
    for c in candidates:
        c2 = c.replace(",", ".")
        try:
            parsed.append(float(c2))
        except ValueError:
            continue
    if not parsed:
        return None, candidates
    plausible = [v for v in parsed if 0.01 <= abs(v) <= 5000]
    pick = max(plausible, key=abs) if plausible else parsed[0]
    return pick, candidates

# ---------------- Auth routes ----------------
@api.post("/auth/register", response_model=UserOut)
async def register(payload: RegisterIn, response: Response):
    email = payload.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already registered")
    uid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    user_doc = {
        "id": uid,
        "email": email,
        "name": payload.name,
        "role": payload.role,
        "password_hash": hash_password(payload.password),
        "created_at": now,
    }
    await db.users.insert_one(user_doc)
    set_auth_cookies(response, create_access(uid, email, payload.role), create_refresh(uid))
    return UserOut(id=uid, email=email, name=payload.name, role=payload.role, created_at=now)

@api.post("/auth/login", response_model=UserOut)
async def login(payload: LoginIn, response: Response):
    email = payload.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(401, "Invalid email or password")
    set_auth_cookies(response, create_access(user["id"], email, user["role"]), create_refresh(user["id"]))
    return UserOut(id=user["id"], email=email, name=user["name"], role=user["role"], created_at=user["created_at"])

@api.post("/auth/logout")
async def logout(response: Response, _user: dict = Depends(get_current_user)):
    clear_auth_cookies(response)
    return {"success": True}

@api.get("/auth/me", response_model=UserOut)
async def me(user: dict = Depends(get_current_user)):
    return UserOut(**user)

@api.post("/auth/refresh")
async def refresh(request: Request, response: Response):
    token = request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(401, "No refresh token")
    try:
        payload = jwt.decode(token, jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "refresh":
            raise HTTPException(401, "Invalid token")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
        if not user:
            raise HTTPException(401, "User not found")
        access = create_access(user["id"], user["email"], user["role"])
        response.set_cookie("access_token", access, httponly=True, secure=True, samesite="none",
                            max_age=ACCESS_MIN * 60, path="/")
        return {"success": True}
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")

# ---------------- OCR ----------------
@api.post("/ocr/extract", response_model=OCROut)
async def ocr_extract(payload: OCRIn, _user: dict = Depends(get_current_user)):
    import base64 as b64lib
    raw = strip_data_url(payload.image_base64)
    try:
        img_bytes = b64lib.b64decode(raw)
    except Exception:
        raise HTTPException(400, "Invalid base64 image")
    try:
        client = get_vision_client()
        image = vision.Image(content=img_bytes)
        resp = client.text_detection(image=image)
        if resp.error.message:
            raise HTTPException(502, f"Vision API error: {resp.error.message}")
        annotations = resp.text_annotations
        full_text = annotations[0].description if annotations else ""
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Vision API failed")
        raise HTTPException(502, f"OCR failed: {e}")
    weight, candidates = extract_weight(full_text)
    return OCROut(full_text=full_text, detected_weight=weight, candidates=candidates)

# ---------------- Records ----------------
def _record_to_out(r: dict) -> RecordOut:
    return RecordOut(
        id=r["id"], weight_kg=r["weight_kg"], raw_ocr_text=r.get("raw_ocr_text", ""),
        photo_base64=r.get("photo_base64", ""), gps=GPS(**r["gps"]),
        species=r.get("species", ""), pond_id=r.get("pond_id", ""), notes=r.get("notes", ""),
        agent_id=r["agent_id"], agent_name=r.get("agent_name", ""), agent_email=r.get("agent_email", ""),
        created_at=r["created_at"], updated_at=r.get("updated_at"),
    )

@api.post("/records", response_model=RecordOut)
async def create_record(payload: RecordIn, user: dict = Depends(get_current_user)):
    rid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    raw_photo = strip_data_url(payload.photo_base64)
    doc = {
        "id": rid,
        "weight_kg": float(payload.weight_kg),
        "raw_ocr_text": payload.raw_ocr_text or "",
        "photo_base64": raw_photo,
        "gps": payload.gps.model_dump(),
        "species": payload.species or "",
        "pond_id": payload.pond_id or "",
        "notes": payload.notes or "",
        "agent_id": user["id"],
        "agent_name": user["name"],
        "agent_email": user["email"],
        "created_at": now,
    }
    await db.records.insert_one(doc)
    doc.pop("_id", None)
    return _record_to_out(doc)

@api.get("/records", response_model=List[RecordOut])
async def list_records(
    user: dict = Depends(get_current_user),
    q: Optional[str] = None,
    agent_id: Optional[str] = None,
    pond_id: Optional[str] = None,
    limit: int = 200,
    include_photo: bool = False,
):
    query: dict = {}
    # Field agents only see their own
    if user["role"] == "field_agent":
        query["agent_id"] = user["id"]
    if agent_id and user["role"] == "manager":
        query["agent_id"] = agent_id
    if pond_id:
        query["pond_id"] = {"$regex": re.escape(pond_id), "$options": "i"}
    if q:
        query["$or"] = [
            {"agent_name": {"$regex": re.escape(q), "$options": "i"}},
            {"agent_email": {"$regex": re.escape(q), "$options": "i"}},
            {"pond_id": {"$regex": re.escape(q), "$options": "i"}},
            {"notes": {"$regex": re.escape(q), "$options": "i"}},
            {"raw_ocr_text": {"$regex": re.escape(q), "$options": "i"}},
        ]
    projection = {"_id": 0}
    if not include_photo:
        projection["photo_base64"] = 0
    cursor = db.records.find(query, projection).sort("created_at", -1).limit(min(int(limit), 1000))
    items = []
    async for r in cursor:
        if not include_photo:
            r["photo_base64"] = ""
        items.append(_record_to_out(r))
    return items

@api.get("/records/export.csv")
async def export_csv(_user: dict = Depends(require_manager)):
    cursor = db.records.find({}, {"_id": 0, "photo_base64": 0}).sort("created_at", -1)
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["id", "created_at", "agent_name", "agent_email", "pond_id", "species",
                     "weight_kg", "latitude", "longitude", "accuracy", "raw_ocr_text", "notes"])
    async for r in cursor:
        gps = r.get("gps", {})
        writer.writerow([
            r.get("id", ""), r.get("created_at", ""), r.get("agent_name", ""), r.get("agent_email", ""),
            r.get("pond_id", ""), r.get("species", ""), r.get("weight_kg", ""),
            gps.get("latitude", ""), gps.get("longitude", ""), gps.get("accuracy", ""),
            (r.get("raw_ocr_text", "") or "").replace("\n", " "),
            (r.get("notes", "") or "").replace("\n", " "),
        ])
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=kaliyug_records.csv"},
    )

@api.get("/records/{rid}", response_model=RecordOut)
async def get_record(rid: str, user: dict = Depends(get_current_user)):
    r = await db.records.find_one({"id": rid}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Record not found")
    if user["role"] == "field_agent" and r["agent_id"] != user["id"]:
        raise HTTPException(403, "Not allowed")
    return _record_to_out(r)

@api.patch("/records/{rid}", response_model=RecordOut)
async def update_record(rid: str, payload: RecordUpdate, _user: dict = Depends(require_manager)):
    update = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    if not update:
        raise HTTPException(400, "Nothing to update")
    update["updated_at"] = datetime.now(timezone.utc).isoformat()
    res = await db.records.find_one_and_update({"id": rid}, {"$set": update}, return_document=True)
    if not res:
        raise HTTPException(404, "Record not found")
    res.pop("_id", None)
    return _record_to_out(res)

@api.delete("/records/{rid}")
async def delete_record(rid: str, _user: dict = Depends(require_manager)):
    res = await db.records.delete_one({"id": rid})
    if res.deleted_count == 0:
        raise HTTPException(404, "Record not found")
    return {"success": True}

# ---------------- Stats ----------------
@api.get("/stats")
async def stats(user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    base_q: dict = {}
    if user["role"] == "field_agent":
        base_q["agent_id"] = user["id"]

    total = await db.records.count_documents(base_q)
    today_q = {**base_q, "created_at": {"$regex": f"^{today}"}}
    today_count = await db.records.count_documents(today_q)
    pipeline = [{"$match": today_q}, {"$group": {"_id": None, "sum": {"$sum": "$weight_kg"}}}]
    weight_today = 0.0
    async for d in db.records.aggregate(pipeline):
        weight_today = float(d.get("sum", 0))
    pipeline_total = [{"$match": base_q}, {"$group": {"_id": None, "sum": {"$sum": "$weight_kg"}}}]
    weight_total = 0.0
    async for d in db.records.aggregate(pipeline_total):
        weight_total = float(d.get("sum", 0))

    active_agents = 0
    if user["role"] == "manager":
        active_agents = len(await db.records.distinct("agent_id"))

    return {
        "total_records": total,
        "records_today": today_count,
        "weight_today_kg": round(weight_today, 3),
        "weight_total_kg": round(weight_total, 3),
        "active_agents": active_agents,
    }

# ---------------- Users (manager) ----------------
@api.get("/users", response_model=List[UserOut])
async def list_users(_user: dict = Depends(require_manager)):
    cursor = db.users.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", -1)
    out = []
    async for u in cursor:
        out.append(UserOut(**u))
    return out

@api.post("/users", response_model=UserOut)
async def create_user(payload: RegisterIn, _user: dict = Depends(require_manager)):
    email = payload.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already registered")
    uid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    await db.users.insert_one({
        "id": uid, "email": email, "name": payload.name, "role": payload.role,
        "password_hash": hash_password(payload.password), "created_at": now,
    })
    return UserOut(id=uid, email=email, name=payload.name, role=payload.role, created_at=now)

@api.delete("/users/{uid}")
async def delete_user(uid: str, manager: dict = Depends(require_manager)):
    if uid == manager["id"]:
        raise HTTPException(400, "Cannot delete yourself")
    res = await db.users.delete_one({"id": uid})
    if res.deleted_count == 0:
        raise HTTPException(404, "User not found")
    return {"success": True}

# ---------------- Health ----------------
@api.get("/")
async def root():
    return {"app": "Kaliyug ShrimpVerify", "status": "ok"}

# ---------------- Startup ----------------
@app.on_event("startup")
async def on_startup():
    # Indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.records.create_index("id", unique=True)
    await db.records.create_index("agent_id")
    await db.records.create_index("created_at")
    # Seed admin (manager)
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@kaliyug.com").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "email": admin_email, "name": "Admin",
            "role": "manager", "password_hash": hash_password(admin_password),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded admin: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email},
                                  {"$set": {"password_hash": hash_password(admin_password)}})
        logger.info(f"Updated admin password: {admin_email}")
    # Seed a demo field agent (idempotent)
    fa_email = "agent@kaliyug.com"
    if not await db.users.find_one({"email": fa_email}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "email": fa_email, "name": "Demo Field Agent",
            "role": "field_agent", "password_hash": hash_password("agent123"),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded field agent: {fa_email}")

@app.on_event("shutdown")
async def on_shutdown():
    mongo_client.close()

# ---------------- App wiring ----------------
app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=[os.environ.get("FRONTEND_URL", "http://localhost:3000")],
    allow_methods=["*"],
    allow_headers=["*"],
)
