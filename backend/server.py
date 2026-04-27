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

try:
    from google.cloud import vision
    HAS_VISION = True
except Exception:
    HAS_VISION = False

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
ACCESS_MIN = 60 * 12
REFRESH_DAYS = 7

ROLES = ("superadmin", "admin", "manager", "field_agent")

_vision_client = None
def get_vision_client():
    global _vision_client
    if not HAS_VISION:
        return None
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
    secure = os.environ.get("COOKIE_SECURE", "true").lower() != "false"
    samesite = os.environ.get("COOKIE_SAMESITE", "none" if secure else "lax")
    common = dict(httponly=True, secure=secure, samesite=samesite, path="/")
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

def require_roles(*allowed):
    async def dep(user: dict = Depends(get_current_user)) -> dict:
        if user.get("role") not in allowed:
            raise HTTPException(403, f"Requires role: {', '.join(allowed)}")
        return user
    return dep

require_super = require_roles("superadmin")
require_admin_plus = require_roles("superadmin", "admin")
require_pm_plus = require_roles("superadmin", "admin", "manager")
require_manager = require_roles("manager", "admin", "superadmin")  # back-compat for records ops

# ---------------- Models ----------------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1)
    role: Literal["field_agent", "manager", "admin", "superadmin"] = "field_agent"
    org_id: Optional[str] = None

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: str
    org_id: Optional[str] = None
    org_name: Optional[str] = None
    created_at: str

class OrgIn(BaseModel):
    name: str = Field(min_length=1)

class OrgOut(BaseModel):
    id: str
    name: str
    created_at: str

class FarmIn(BaseModel):
    name: str = Field(min_length=1)
    org_id: Optional[str] = None  # superadmin can specify

class FarmOut(BaseModel):
    id: str
    name: str
    org_id: str
    created_at: str

class PondIn(BaseModel):
    name: str = Field(min_length=1)
    farm_id: str

class PondOut(BaseModel):
    id: str
    name: str
    farm_id: str
    org_id: str
    created_at: str

class AllocationIn(BaseModel):
    grader_id: str
    farm_id: str
    pond_id: str
    lot_label: Optional[str] = ""
    scheduled_at: Optional[str] = None  # ISO
    expected_weight_kg: Optional[float] = None

class AllocationOut(BaseModel):
    id: str
    org_id: str
    pm_id: str
    pm_name: str
    grader_id: str
    grader_name: str
    farm_id: str
    farm_name: str
    pond_id: str
    pond_name: str
    lot_label: str
    status: str  # upcoming | ongoing | completed
    scheduled_at: Optional[str] = None
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    expected_weight_kg: Optional[float] = None
    created_at: str

class OCRIn(BaseModel):
    image_base64: str

class OCROut(BaseModel):
    full_text: str
    numeric_text: str
    detected_weight: Optional[float]
    candidates: List[str]

class GPS(BaseModel):
    latitude: float
    longitude: float
    accuracy: Optional[float] = None

class RecordIn(BaseModel):
    weight_kg: float
    raw_ocr_text: Optional[str] = ""
    photo_base64: str
    gps: GPS
    species: Optional[str] = "Vannamei"
    pond_id: Optional[str] = ""  # legacy free text
    notes: Optional[str] = ""
    allocation_id: Optional[str] = None
    farm_id: Optional[str] = None
    pond_id_real: Optional[str] = None  # the structured pond reference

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
    org_id: Optional[str] = None
    allocation_id: Optional[str] = None
    farm_id: Optional[str] = None
    pond_id_real: Optional[str] = None
    farm_name: Optional[str] = None
    pond_name: Optional[str] = None
    lot_label: Optional[str] = None
    created_at: str
    updated_at: Optional[str] = None

# ---------------- OCR helpers ----------------
NUM_RE = re.compile(r"-?\d+(?:[\.,]\d+)?")
NUMERIC_TOKEN_RE = re.compile(r"\d+(?:[\.,]\d+)?")

def strip_data_url(b64: str) -> str:
    if "," in b64 and b64.lstrip().startswith("data:"):
        return b64.split(",", 1)[1]
    return b64

def extract_weight(full_text: str):
    """Return (best_weight_rounded_to_3_decimals, list_of_numeric_string_tokens).
    Heuristic: prefer tokens with a decimal point (scales display fractional kg).
    Within that subset, pick the largest plausible value.
    Fall back to the largest plausible integer if no decimal token was found.
    """
    raw_tokens = NUMERIC_TOKEN_RE.findall(full_text or "")
    parsed = []
    cleaned = []
    has_dot = []
    for c in raw_tokens:
        c2 = c.replace(",", ".")
        try:
            v = float(c2)
        except ValueError:
            continue
        parsed.append(v)
        cleaned.append(c2)
        has_dot.append("." in c2)
    if not parsed:
        return None, []
    plausible = [(v, d) for v, d in zip(parsed, has_dot) if 0.01 <= abs(v) <= 5000]
    decimal_pool = [v for v, d in plausible if d]
    if decimal_pool:
        pick = max(decimal_pool, key=abs)
    elif plausible:
        pick = max([v for v, _ in plausible], key=abs)
    else:
        pick = parsed[0]
    return round(pick, 3), cleaned

# ---------------- Auth routes ----------------
@api.post("/auth/login", response_model=UserOut)
async def login(payload: LoginIn, response: Response):
    email = payload.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(401, "Invalid email or password")
    set_auth_cookies(response, create_access(user["id"], email, user["role"]), create_refresh(user["id"]))
    org_name = None
    if user.get("org_id"):
        o = await db.organizations.find_one({"id": user["org_id"]}, {"_id": 0, "name": 1})
        org_name = o["name"] if o else None
    return UserOut(id=user["id"], email=email, name=user["name"], role=user["role"],
                   org_id=user.get("org_id"), org_name=org_name, created_at=user["created_at"])

@api.post("/auth/logout")
async def logout(response: Response, _user: dict = Depends(get_current_user)):
    clear_auth_cookies(response)
    return {"success": True}

@api.get("/auth/me", response_model=UserOut)
async def me(user: dict = Depends(get_current_user)):
    org_name = None
    if user.get("org_id"):
        o = await db.organizations.find_one({"id": user["org_id"]}, {"_id": 0, "name": 1})
        org_name = o["name"] if o else None
    return UserOut(id=user["id"], email=user["email"], name=user["name"], role=user["role"],
                   org_id=user.get("org_id"), org_name=org_name, created_at=user["created_at"])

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
        secure = os.environ.get("COOKIE_SECURE", "true").lower() != "false"
        samesite = os.environ.get("COOKIE_SAMESITE", "none" if secure else "lax")
        response.set_cookie("access_token", access, httponly=True, secure=secure, samesite=samesite,
                            max_age=ACCESS_MIN * 60, path="/")
        return {"success": True}
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")

# ---------------- Organizations ----------------
@api.get("/orgs", response_model=List[OrgOut])
async def list_orgs(_user: dict = Depends(require_super)):
    out = []
    async for o in db.organizations.find({}, {"_id": 0}).sort("created_at", -1):
        out.append(OrgOut(**o))
    return out

@api.post("/orgs", response_model=OrgOut)
async def create_org(payload: OrgIn, _user: dict = Depends(require_super)):
    oid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    doc = {"id": oid, "name": payload.name, "created_at": now}
    await db.organizations.insert_one(doc)
    return OrgOut(id=oid, name=payload.name, created_at=now)

@api.delete("/orgs/{oid}")
async def delete_org(oid: str, _user: dict = Depends(require_super)):
    res = await db.organizations.delete_one({"id": oid})
    if res.deleted_count == 0:
        raise HTTPException(404, "Org not found")
    return {"success": True}

# ---------------- Farms ----------------
def scope_org(user: dict, override: Optional[str] = None) -> str:
    if user["role"] == "superadmin":
        if not override:
            raise HTTPException(400, "org_id required for superadmin")
        return override
    if not user.get("org_id"):
        raise HTTPException(400, "User has no org")
    return user["org_id"]

@api.get("/farms", response_model=List[FarmOut])
async def list_farms(user: dict = Depends(get_current_user), org_id: Optional[str] = None):
    q = {}
    if user["role"] == "superadmin":
        if org_id:
            q["org_id"] = org_id
    else:
        q["org_id"] = user.get("org_id") or "__none__"
    out = []
    async for f in db.farms.find(q, {"_id": 0}).sort("created_at", -1):
        out.append(FarmOut(**f))
    return out

@api.post("/farms", response_model=FarmOut)
async def create_farm(payload: FarmIn, user: dict = Depends(require_pm_plus)):
    org_id = scope_org(user, payload.org_id)
    fid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    doc = {"id": fid, "name": payload.name, "org_id": org_id, "created_at": now}
    await db.farms.insert_one(doc)
    return FarmOut(**doc)

@api.delete("/farms/{fid}")
async def delete_farm(fid: str, user: dict = Depends(require_pm_plus)):
    q = {"id": fid}
    if user["role"] != "superadmin":
        q["org_id"] = user.get("org_id")
    res = await db.farms.delete_one(q)
    if res.deleted_count == 0:
        raise HTTPException(404, "Farm not found")
    await db.ponds.delete_many({"farm_id": fid})
    return {"success": True}

@api.get("/farms/{fid}/summary")
async def farm_summary(fid: str, user: dict = Depends(get_current_user)):
    farm = await db.farms.find_one({"id": fid}, {"_id": 0})
    if not farm:
        raise HTTPException(404, "Farm not found")
    if user["role"] != "superadmin" and farm["org_id"] != user.get("org_id"):
        raise HTTPException(403, "Farm not in your org")
    pond_count = await db.ponds.count_documents({"farm_id": fid})
    rec_q = {"farm_id": fid}
    lots_count = await db.records.count_documents(rec_q)
    weight_total = 0.0
    async for d in db.records.aggregate([{"$match": rec_q}, {"$group": {"_id": None, "sum": {"$sum": "$weight_kg"}}}]):
        weight_total = float(d.get("sum", 0))
    alloc_count = await db.allocations.count_documents({"farm_id": fid})
    alloc_completed = await db.allocations.count_documents({"farm_id": fid, "status": "completed"})
    records = []
    cur = db.records.find(rec_q, {"_id": 0, "photo_base64": 0}).sort("created_at", -1).limit(500)
    async for r in cur:
        r["photo_base64"] = ""
        records.append(_record_to_out(r))
    return {
        "farm": {"id": farm["id"], "name": farm["name"]},
        "pond_count": pond_count,
        "lots_count": lots_count,
        "weight_total_kg": round(weight_total, 3),
        "alloc_count": alloc_count,
        "alloc_completed": alloc_completed,
        "records": records,
    }

@api.get("/farms/{fid}/export.csv")
async def farm_export_csv(fid: str, user: dict = Depends(get_current_user)):
    farm = await db.farms.find_one({"id": fid}, {"_id": 0})
    if not farm:
        raise HTTPException(404, "Farm not found")
    if user["role"] != "superadmin" and farm["org_id"] != user.get("org_id"):
        raise HTTPException(403, "Farm not in your org")
    if user["role"] == "field_agent":
        raise HTTPException(403, "Not allowed")
    cursor = db.records.find({"farm_id": fid}, {"_id": 0, "photo_base64": 0}).sort("created_at", -1)
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["id", "created_at", "agent_name", "agent_email", "farm_name", "pond_name",
                     "lot_label", "species", "weight_kg", "latitude", "longitude", "accuracy",
                     "raw_ocr_text", "notes"])
    async for r in cursor:
        gps = r.get("gps", {})
        writer.writerow([
            r.get("id", ""), r.get("created_at", ""), r.get("agent_name", ""), r.get("agent_email", ""),
            r.get("farm_name", "") or farm.get("name", ""), r.get("pond_name", "") or r.get("pond_id", ""),
            r.get("lot_label", ""), r.get("species", ""), r.get("weight_kg", ""),
            gps.get("latitude", ""), gps.get("longitude", ""), gps.get("accuracy", ""),
            (r.get("raw_ocr_text", "") or "").replace("\n", " "),
            (r.get("notes", "") or "").replace("\n", " "),
        ])
    output.seek(0)
    safe = re.sub(r"[^a-zA-Z0-9_-]+", "_", farm["name"]) or "farm"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=kaliyug_{safe}.csv"},
    )

# ---------------- Ponds ----------------
@api.get("/ponds", response_model=List[PondOut])
async def list_ponds(user: dict = Depends(get_current_user), farm_id: Optional[str] = None):
    q = {}
    if user["role"] != "superadmin":
        q["org_id"] = user.get("org_id") or "__none__"
    if farm_id:
        q["farm_id"] = farm_id
    out = []
    async for p in db.ponds.find(q, {"_id": 0}).sort("created_at", -1):
        out.append(PondOut(**p))
    return out

@api.post("/ponds", response_model=PondOut)
async def create_pond(payload: PondIn, user: dict = Depends(require_pm_plus)):
    farm = await db.farms.find_one({"id": payload.farm_id}, {"_id": 0})
    if not farm:
        raise HTTPException(404, "Farm not found")
    if user["role"] != "superadmin" and farm["org_id"] != user.get("org_id"):
        raise HTTPException(403, "Farm not in your org")
    pid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    doc = {"id": pid, "name": payload.name, "farm_id": payload.farm_id,
           "org_id": farm["org_id"], "created_at": now}
    await db.ponds.insert_one(doc)
    return PondOut(**doc)

@api.delete("/ponds/{pid}")
async def delete_pond(pid: str, user: dict = Depends(require_pm_plus)):
    q = {"id": pid}
    if user["role"] != "superadmin":
        q["org_id"] = user.get("org_id")
    res = await db.ponds.delete_one(q)
    if res.deleted_count == 0:
        raise HTTPException(404, "Pond not found")
    return {"success": True}

@api.get("/ponds/{pid}/captures", response_model=List[RecordOut])
async def pond_captures(pid: str, user: dict = Depends(get_current_user)):
    pond = await db.ponds.find_one({"id": pid}, {"_id": 0})
    if not pond:
        raise HTTPException(404, "Pond not found")
    if user["role"] != "superadmin" and pond["org_id"] != user.get("org_id"):
        raise HTTPException(403, "Pond not in your org")
    cur = db.records.find({"pond_id_real": pid}, {"_id": 0, "photo_base64": 0}).sort("created_at", -1).limit(500)
    out = []
    async for r in cur:
        r["photo_base64"] = ""
        out.append(_record_to_out(r))
    return out

# ---------------- Allocations ----------------
async def _fill_allocation(a: dict) -> AllocationOut:
    pm = await db.users.find_one({"id": a["pm_id"]}, {"_id": 0, "name": 1}) or {}
    grader = await db.users.find_one({"id": a["grader_id"]}, {"_id": 0, "name": 1}) or {}
    farm = await db.farms.find_one({"id": a["farm_id"]}, {"_id": 0, "name": 1}) or {}
    pond = await db.ponds.find_one({"id": a["pond_id"]}, {"_id": 0, "name": 1}) or {}
    return AllocationOut(
        id=a["id"], org_id=a["org_id"], pm_id=a["pm_id"], pm_name=pm.get("name", "—"),
        grader_id=a["grader_id"], grader_name=grader.get("name", "—"),
        farm_id=a["farm_id"], farm_name=farm.get("name", "—"),
        pond_id=a["pond_id"], pond_name=pond.get("name", "—"),
        lot_label=a.get("lot_label", ""), status=a.get("status", "upcoming"),
        scheduled_at=a.get("scheduled_at"), started_at=a.get("started_at"),
        completed_at=a.get("completed_at"),
        expected_weight_kg=a.get("expected_weight_kg"),
        created_at=a["created_at"],
    )

@api.get("/allocations", response_model=List[AllocationOut])
async def list_allocations(user: dict = Depends(get_current_user), status: Optional[str] = None,
                            grader_id: Optional[str] = None):
    q = {}
    if user["role"] == "field_agent":
        q["grader_id"] = user["id"]
    elif user["role"] != "superadmin":
        q["org_id"] = user.get("org_id") or "__none__"
    if grader_id and user["role"] in ("manager", "admin", "superadmin"):
        q["grader_id"] = grader_id
    if status:
        q["status"] = status
    out = []
    async for a in db.allocations.find(q, {"_id": 0}).sort("created_at", -1).limit(500):
        out.append(await _fill_allocation(a))
    return out

@api.post("/allocations", response_model=AllocationOut)
async def create_allocation(payload: AllocationIn, user: dict = Depends(require_pm_plus)):
    grader = await db.users.find_one({"id": payload.grader_id}, {"_id": 0})
    if not grader or grader.get("role") != "field_agent":
        raise HTTPException(404, "Grader not found")
    if user["role"] != "superadmin" and grader.get("org_id") != user.get("org_id"):
        raise HTTPException(403, "Grader not in your org")
    farm = await db.farms.find_one({"id": payload.farm_id}, {"_id": 0})
    pond = await db.ponds.find_one({"id": payload.pond_id}, {"_id": 0})
    if not farm or not pond:
        raise HTTPException(404, "Farm/Pond not found")
    org_id = grader.get("org_id") or farm.get("org_id")
    aid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "id": aid, "org_id": org_id, "pm_id": user["id"],
        "grader_id": payload.grader_id, "farm_id": payload.farm_id, "pond_id": payload.pond_id,
        "lot_label": payload.lot_label or "", "status": "upcoming",
        "scheduled_at": payload.scheduled_at, "started_at": None, "completed_at": None,
        "expected_weight_kg": payload.expected_weight_kg,
        "created_at": now,
    }
    await db.allocations.insert_one(doc)
    doc.pop("_id", None)
    return await _fill_allocation(doc)

@api.post("/allocations/{aid}/complete", response_model=AllocationOut)
async def complete_allocation(aid: str, user: dict = Depends(require_pm_plus)):
    q = {"id": aid}
    if user["role"] != "superadmin":
        q["org_id"] = user.get("org_id")
    now = datetime.now(timezone.utc).isoformat()
    res = await db.allocations.find_one_and_update(
        q, {"$set": {"status": "completed", "completed_at": now}}, return_document=True)
    if not res:
        raise HTTPException(404, "Allocation not found")
    res.pop("_id", None)
    return await _fill_allocation(res)

@api.delete("/allocations/{aid}")
async def delete_allocation(aid: str, user: dict = Depends(require_pm_plus)):
    q = {"id": aid}
    if user["role"] != "superadmin":
        q["org_id"] = user.get("org_id")
    res = await db.allocations.delete_one(q)
    if res.deleted_count == 0:
        raise HTTPException(404, "Allocation not found")
    return {"success": True}

# ---------------- OCR ----------------
@api.post("/ocr/extract", response_model=OCROut)
async def ocr_extract(payload: OCRIn, _user: dict = Depends(get_current_user)):
    import base64 as b64lib
    raw = strip_data_url(payload.image_base64)
    try:
        img_bytes = b64lib.b64decode(raw)
    except Exception:
        raise HTTPException(400, "Invalid base64 image")
    client = get_vision_client()
    if not client:
        raise HTTPException(503, "Vision client unavailable; enter weight manually")
    try:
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
    numeric_text = "\n".join(candidates) if candidates else ""
    return OCROut(full_text=full_text, numeric_text=numeric_text, detected_weight=weight, candidates=candidates)

# ---------------- Records ----------------
def _record_to_out(r: dict) -> RecordOut:
    return RecordOut(
        id=r["id"], weight_kg=r["weight_kg"], raw_ocr_text=r.get("raw_ocr_text", ""),
        photo_base64=r.get("photo_base64", ""), gps=GPS(**r["gps"]),
        species=r.get("species", ""), pond_id=r.get("pond_id", ""), notes=r.get("notes", ""),
        agent_id=r["agent_id"], agent_name=r.get("agent_name", ""), agent_email=r.get("agent_email", ""),
        org_id=r.get("org_id"), allocation_id=r.get("allocation_id"),
        farm_id=r.get("farm_id"), pond_id_real=r.get("pond_id_real"),
        farm_name=r.get("farm_name"), pond_name=r.get("pond_name"), lot_label=r.get("lot_label"),
        created_at=r["created_at"], updated_at=r.get("updated_at"),
    )

@api.post("/records", response_model=RecordOut)
async def create_record(payload: RecordIn, user: dict = Depends(get_current_user)):
    rid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    raw_photo = strip_data_url(payload.photo_base64)
    org_id = user.get("org_id")
    farm_id = payload.farm_id
    pond_id_real = payload.pond_id_real
    farm_name = pond_name = lot_label = None
    allocation_id = payload.allocation_id

    if allocation_id:
        alloc = await db.allocations.find_one({"id": allocation_id}, {"_id": 0})
        if not alloc:
            raise HTTPException(404, "Allocation not found")
        if user["role"] == "field_agent" and alloc["grader_id"] != user["id"]:
            raise HTTPException(403, "Allocation not assigned to you")
        org_id = alloc["org_id"]
        farm_id = alloc["farm_id"]
        pond_id_real = alloc["pond_id"]
        lot_label = alloc.get("lot_label", "")
        # auto bump status
        update = {"status": "ongoing"} if alloc.get("status") == "upcoming" else {}
        if not alloc.get("started_at"):
            update["started_at"] = now
        if update:
            await db.allocations.update_one({"id": allocation_id}, {"$set": update})

    if farm_id:
        f = await db.farms.find_one({"id": farm_id}, {"_id": 0, "name": 1})
        farm_name = f.get("name") if f else None
    if pond_id_real:
        p = await db.ponds.find_one({"id": pond_id_real}, {"_id": 0, "name": 1})
        pond_name = p.get("name") if p else None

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
        "org_id": org_id,
        "allocation_id": allocation_id,
        "farm_id": farm_id,
        "pond_id_real": pond_id_real,
        "farm_name": farm_name,
        "pond_name": pond_name,
        "lot_label": lot_label,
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
    farm_id: Optional[str] = None,
    pond_id_real: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    limit: int = 200,
    include_photo: bool = False,
):
    query: dict = {}
    if user["role"] == "field_agent":
        # 24h visibility limit
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
        query["agent_id"] = user["id"]
        query["created_at"] = {"$gte": cutoff}
    elif user["role"] != "superadmin":
        query["org_id"] = user.get("org_id") or "__none__"
    if agent_id and user["role"] in ("manager", "admin", "superadmin"):
        query["agent_id"] = agent_id
    if pond_id:
        query["pond_id"] = {"$regex": re.escape(pond_id), "$options": "i"}
    if farm_id:
        query["farm_id"] = farm_id
    if pond_id_real:
        query["pond_id_real"] = pond_id_real
    if from_date or to_date:
        cr = query.get("created_at", {})
        if isinstance(cr, str):
            cr = {}
        if from_date:
            cr["$gte"] = from_date
        if to_date:
            cr["$lte"] = to_date
        query["created_at"] = cr
    if q:
        query["$or"] = [
            {"agent_name": {"$regex": re.escape(q), "$options": "i"}},
            {"agent_email": {"$regex": re.escape(q), "$options": "i"}},
            {"pond_id": {"$regex": re.escape(q), "$options": "i"}},
            {"notes": {"$regex": re.escape(q), "$options": "i"}},
            {"raw_ocr_text": {"$regex": re.escape(q), "$options": "i"}},
            {"farm_name": {"$regex": re.escape(q), "$options": "i"}},
            {"pond_name": {"$regex": re.escape(q), "$options": "i"}},
            {"lot_label": {"$regex": re.escape(q), "$options": "i"}},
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
async def export_csv(user: dict = Depends(require_manager)):
    q = {}
    if user["role"] != "superadmin":
        q["org_id"] = user.get("org_id") or "__none__"
    cursor = db.records.find(q, {"_id": 0, "photo_base64": 0}).sort("created_at", -1)
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["id", "created_at", "agent_name", "agent_email", "farm_name", "pond_name",
                     "lot_label", "species", "weight_kg", "latitude", "longitude", "accuracy",
                     "raw_ocr_text", "notes"])
    async for r in cursor:
        gps = r.get("gps", {})
        writer.writerow([
            r.get("id", ""), r.get("created_at", ""), r.get("agent_name", ""), r.get("agent_email", ""),
            r.get("farm_name", "") or r.get("pond_id", ""), r.get("pond_name", "") or r.get("pond_id", ""),
            r.get("lot_label", ""), r.get("species", ""), r.get("weight_kg", ""),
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
    if user["role"] in ("admin", "manager") and r.get("org_id") and r["org_id"] != user.get("org_id"):
        raise HTTPException(403, "Not in your org")
    return _record_to_out(r)

@api.patch("/records/{rid}", response_model=RecordOut)
async def update_record(rid: str, payload: RecordUpdate, user: dict = Depends(require_manager)):
    update = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    if not update:
        raise HTTPException(400, "Nothing to update")
    update["updated_at"] = datetime.now(timezone.utc).isoformat()
    q = {"id": rid}
    if user["role"] not in ("superadmin",):
        q["org_id"] = user.get("org_id")
    res = await db.records.find_one_and_update(q, {"$set": update}, return_document=True)
    if not res:
        raise HTTPException(404, "Record not found")
    res.pop("_id", None)
    return _record_to_out(res)

@api.delete("/records/{rid}")
async def delete_record(rid: str, user: dict = Depends(require_manager)):
    q = {"id": rid}
    if user["role"] != "superadmin":
        q["org_id"] = user.get("org_id")
    res = await db.records.delete_one(q)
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
    elif user["role"] != "superadmin":
        base_q["org_id"] = user.get("org_id") or "__none__"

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
    if user["role"] in ("manager", "admin", "superadmin"):
        agent_q = dict(base_q)
        active_agents = len(await db.records.distinct("agent_id", agent_q))

    alloc_q = dict(base_q)
    alloc_q.pop("agent_id", None)
    if user["role"] == "field_agent":
        alloc_q["grader_id"] = user["id"]
    upcoming = await db.allocations.count_documents({**alloc_q, "status": "upcoming"})
    ongoing = await db.allocations.count_documents({**alloc_q, "status": "ongoing"})
    completed = await db.allocations.count_documents({**alloc_q, "status": "completed"})

    return {
        "total_records": total,
        "records_today": today_count,
        "weight_today_kg": round(weight_today, 3),
        "weight_total_kg": round(weight_total, 3),
        "active_agents": active_agents,
        "alloc_upcoming": upcoming,
        "alloc_ongoing": ongoing,
        "alloc_completed": completed,
    }

# ---------------- Users ----------------
@api.get("/users", response_model=List[UserOut])
async def list_users(user: dict = Depends(require_pm_plus), org_id: Optional[str] = None):
    q = {}
    if user["role"] == "superadmin":
        if org_id:
            q["org_id"] = org_id
    else:
        q["org_id"] = user.get("org_id") or "__none__"
    cursor = db.users.find(q, {"_id": 0, "password_hash": 0}).sort("created_at", -1)
    out = []
    org_cache = {}
    async for u in cursor:
        oid = u.get("org_id")
        if oid and oid not in org_cache:
            o = await db.organizations.find_one({"id": oid}, {"_id": 0, "name": 1})
            org_cache[oid] = o["name"] if o else None
        u["org_name"] = org_cache.get(oid)
        out.append(UserOut(**u))
    return out

@api.post("/users", response_model=UserOut)
async def create_user(payload: RegisterIn, user: dict = Depends(require_admin_plus)):
    email = payload.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already registered")

    target_role = payload.role
    if user["role"] == "admin":
        if target_role not in ("manager", "field_agent"):
            raise HTTPException(403, "Admin can only create manager or field_agent")
    elif user["role"] == "superadmin":
        if target_role == "superadmin":
            raise HTTPException(403, "Cannot create another superadmin via this endpoint")

    if target_role == "superadmin":
        org_id = None
    elif user["role"] == "superadmin":
        if not payload.org_id:
            raise HTTPException(400, "org_id required when creating users as superadmin")
        org_id = payload.org_id
    else:
        org_id = user.get("org_id")

    uid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    await db.users.insert_one({
        "id": uid, "email": email, "name": payload.name, "role": target_role,
        "org_id": org_id,
        "password_hash": hash_password(payload.password), "created_at": now,
    })
    org_name = None
    if org_id:
        o = await db.organizations.find_one({"id": org_id}, {"_id": 0, "name": 1})
        org_name = o["name"] if o else None
    return UserOut(id=uid, email=email, name=payload.name, role=target_role,
                   org_id=org_id, org_name=org_name, created_at=now)

@api.delete("/users/{uid}")
async def delete_user(uid: str, user: dict = Depends(require_admin_plus)):
    if uid == user["id"]:
        raise HTTPException(400, "Cannot delete yourself")
    target = await db.users.find_one({"id": uid})
    if not target:
        raise HTTPException(404, "User not found")
    if user["role"] == "admin" and target.get("org_id") != user.get("org_id"):
        raise HTTPException(403, "User not in your org")
    if target.get("role") == "superadmin":
        raise HTTPException(403, "Cannot delete a superadmin")
    await db.users.delete_one({"id": uid})
    return {"success": True}

# ---------------- Health ----------------
@api.get("/")
async def root():
    return {"app": "Kaliyug ShrimpVerify", "status": "ok"}

# ---------------- Startup seed ----------------
@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.users.create_index("org_id")
    await db.records.create_index("id", unique=True)
    await db.records.create_index("agent_id")
    await db.records.create_index("created_at")
    await db.records.create_index("org_id")
    await db.records.create_index("allocation_id")
    await db.allocations.create_index("id", unique=True)
    await db.allocations.create_index("grader_id")
    await db.allocations.create_index("org_id")
    await db.organizations.create_index("id", unique=True)
    await db.farms.create_index("id", unique=True)
    await db.farms.create_index("org_id")
    await db.ponds.create_index("id", unique=True)
    await db.ponds.create_index("farm_id")

    # Seed superadmin
    sa_email = os.environ.get("ADMIN_EMAIL", "superadmin@kaliyug.com").lower()
    sa_pw = os.environ.get("ADMIN_PASSWORD", "superadmin123")
    sa = await db.users.find_one({"email": sa_email})
    if not sa:
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "email": sa_email, "name": "Super Admin",
            "role": "superadmin", "org_id": None,
            "password_hash": hash_password(sa_pw),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded superadmin: {sa_email}")
    elif not verify_password(sa_pw, sa["password_hash"]):
        await db.users.update_one({"email": sa_email},
                                  {"$set": {"password_hash": hash_password(sa_pw), "role": "superadmin"}})
        logger.info(f"Updated superadmin password: {sa_email}")

    # Seed demo org + admin + PM + grader (idempotent)
    demo = await db.organizations.find_one({"name": "Coastal Aqua Co."})
    if not demo:
        oid = str(uuid.uuid4())
        await db.organizations.insert_one({"id": oid, "name": "Coastal Aqua Co.",
                                           "created_at": datetime.now(timezone.utc).isoformat()})
        demo = {"id": oid}
    org_id = demo["id"]

    async def seed_user(email, name, role, pw):
        if not await db.users.find_one({"email": email}):
            await db.users.insert_one({
                "id": str(uuid.uuid4()), "email": email, "name": name, "role": role,
                "org_id": org_id, "password_hash": hash_password(pw),
                "created_at": datetime.now(timezone.utc).isoformat(),
            })
            logger.info(f"Seeded {role}: {email}")

    await seed_user("admin@kaliyug.com", "Org Admin", "admin", "admin123")
    await seed_user("pm@kaliyug.com", "Project Manager", "manager", "pm123")
    await seed_user("agent@kaliyug.com", "Demo Grader", "field_agent", "agent123")

@app.on_event("shutdown")
async def on_shutdown():
    mongo_client.close()

# ---------------- App wiring ----------------
app.include_router(api)
_origins_env = os.environ.get("CORS_ORIGINS", "*")
_origins = [o.strip() for o in _origins_env.split(",")] if _origins_env != "*" else ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
