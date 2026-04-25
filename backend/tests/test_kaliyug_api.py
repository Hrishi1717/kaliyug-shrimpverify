"""Backend API tests for Kaliyug ShrimpVerify (cookie auth)."""
import os
import base64
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://manifest-app-4.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN = {"email": "admin@kaliyug.com", "password": "admin123"}
AGENT = {"email": "agent@kaliyug.com", "password": "agent123"}

# 1x1 PNG
PNG_1x1 = base64.b64encode(
    bytes.fromhex(
        "89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C4"
        "890000000D49444154789C6300010000000500010D0A2DB40000000049454E44AE426082"
    )
).decode()


def _session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def manager_session():
    s = _session()
    r = s.post(f"{API}/auth/login", json=ADMIN, timeout=30)
    assert r.status_code == 200, f"manager login failed: {r.status_code} {r.text}"
    data = r.json()
    assert data["role"] == "manager"
    assert data["email"] == ADMIN["email"]
    # cookies set
    assert "access_token" in s.cookies
    assert "refresh_token" in s.cookies
    return s


@pytest.fixture(scope="module")
def agent_session():
    s = _session()
    r = s.post(f"{API}/auth/login", json=AGENT, timeout=30)
    assert r.status_code == 200, f"agent login failed: {r.status_code} {r.text}"
    data = r.json()
    assert data["role"] == "field_agent"
    return s


# ---------------- Auth ----------------
class TestAuth:
    def test_health(self):
        r = requests.get(f"{API}/", timeout=20)
        assert r.status_code == 200
        assert r.json().get("status") == "ok"

    def test_login_manager(self, manager_session):
        r = manager_session.get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 200
        assert r.json()["role"] == "manager"

    def test_login_agent(self, agent_session):
        r = agent_session.get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 200
        assert r.json()["role"] == "field_agent"

    def test_login_invalid(self):
        s = _session()
        r = s.post(f"{API}/auth/login", json={"email": "admin@kaliyug.com", "password": "wrong"}, timeout=20)
        assert r.status_code == 401

    def test_unauth_me(self):
        r = requests.get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 401

    def test_logout_clears(self):
        s = _session()
        r = s.post(f"{API}/auth/login", json=ADMIN, timeout=20)
        assert r.status_code == 200
        r = s.post(f"{API}/auth/logout", timeout=20)
        assert r.status_code == 200
        # after logout cookies are deleted; subsequent /me should be 401
        s.cookies.clear()
        r = s.get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 401


# ---------------- Stats ----------------
class TestStats:
    def test_stats_manager(self, manager_session):
        r = manager_session.get(f"{API}/stats", timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ["total_records", "records_today", "weight_today_kg", "weight_total_kg", "active_agents"]:
            assert k in d


# ---------------- Records CRUD ----------------
class TestRecords:
    def test_agent_create_record(self, agent_session):
        payload = {
            "weight_kg": 12.34,
            "raw_ocr_text": "TEST_OCR 12.34kg",
            "photo_base64": f"data:image/png;base64,{PNG_1x1}",
            "gps": {"latitude": 12.9, "longitude": 77.6, "accuracy": 5.0},
            "species": "Vannamei",
            "pond_id": f"TEST_POND_{uuid.uuid4().hex[:6]}",
            "notes": "TEST_record",
        }
        r = agent_session.post(f"{API}/records", json=payload, timeout=30)
        assert r.status_code == 200, r.text
        rec = r.json()
        assert rec["weight_kg"] == 12.34
        assert rec["pond_id"] == payload["pond_id"]
        assert rec["agent_email"] == AGENT["email"]
        assert "id" in rec
        pytest.shared_record_id = rec["id"]
        pytest.shared_pond_id = payload["pond_id"]

    def test_list_records_no_photo(self, manager_session):
        r = manager_session.get(f"{API}/records", timeout=20)
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        # photo_base64 should be empty when not requested
        if items:
            assert items[0]["photo_base64"] == ""

    def test_get_record_with_photo(self, manager_session):
        rid = getattr(pytest, "shared_record_id", None)
        assert rid, "no record id from create"
        r = manager_session.get(f"{API}/records/{rid}", timeout=20)
        assert r.status_code == 200
        rec = r.json()
        assert rec["id"] == rid
        assert rec["photo_base64"], "photo should be included on detail"

    def test_agent_only_sees_own(self, agent_session, manager_session):
        # manager creates a record under their own id
        payload = {
            "weight_kg": 5.0,
            "photo_base64": PNG_1x1,
            "gps": {"latitude": 1.0, "longitude": 1.0},
            "pond_id": f"TEST_MGR_{uuid.uuid4().hex[:6]}",
        }
        cr = manager_session.post(f"{API}/records", json=payload, timeout=20)
        assert cr.status_code == 200
        mgr_rid = cr.json()["id"]

        # agent list should not contain manager's record
        ar = agent_session.get(f"{API}/records", timeout=20)
        assert ar.status_code == 200
        ids = [r["id"] for r in ar.json()]
        assert mgr_rid not in ids

        # agent direct get should be 403
        gr = agent_session.get(f"{API}/records/{mgr_rid}", timeout=20)
        assert gr.status_code == 403
        pytest.shared_mgr_record_id = mgr_rid

    def test_patch_forbidden_for_agent(self, agent_session):
        rid = getattr(pytest, "shared_record_id", None)
        r = agent_session.patch(f"{API}/records/{rid}", json={"weight_kg": 99.9}, timeout=20)
        assert r.status_code == 403

    def test_patch_manager_updates(self, manager_session):
        rid = getattr(pytest, "shared_record_id", None)
        r = manager_session.patch(f"{API}/records/{rid}", json={"weight_kg": 22.22, "notes": "TEST_updated"}, timeout=20)
        assert r.status_code == 200
        assert r.json()["weight_kg"] == 22.22
        # verify persistence
        g = manager_session.get(f"{API}/records/{rid}", timeout=20)
        assert g.json()["weight_kg"] == 22.22
        assert g.json()["notes"] == "TEST_updated"

    def test_export_csv_manager(self, manager_session):
        r = manager_session.get(f"{API}/records/export.csv", timeout=30)
        assert r.status_code == 200
        ct = r.headers.get("content-type", "")
        assert "text/csv" in ct
        assert "attachment" in r.headers.get("content-disposition", "").lower()
        assert "id,created_at,agent_name" in r.text

    def test_export_csv_forbidden_agent(self, agent_session):
        r = agent_session.get(f"{API}/records/export.csv", timeout=20)
        assert r.status_code == 403

    def test_delete_forbidden_agent(self, agent_session):
        rid = getattr(pytest, "shared_record_id", None)
        r = agent_session.delete(f"{API}/records/{rid}", timeout=20)
        assert r.status_code == 403

    def test_delete_manager(self, manager_session):
        rid = getattr(pytest, "shared_record_id", None)
        r = manager_session.delete(f"{API}/records/{rid}", timeout=20)
        assert r.status_code == 200
        # verify gone
        g = manager_session.get(f"{API}/records/{rid}", timeout=20)
        assert g.status_code == 404
        # cleanup mgr record
        mrid = getattr(pytest, "shared_mgr_record_id", None)
        if mrid:
            manager_session.delete(f"{API}/records/{mrid}", timeout=20)


# ---------------- Users ----------------
class TestUsers:
    def test_list_users_manager(self, manager_session):
        r = manager_session.get(f"{API}/users", timeout=20)
        assert r.status_code == 200
        users = r.json()
        emails = [u["email"] for u in users]
        assert ADMIN["email"] in emails

    def test_list_users_agent_forbidden(self, agent_session):
        r = agent_session.get(f"{API}/users", timeout=20)
        assert r.status_code == 403

    def test_create_and_delete_user(self, manager_session):
        email = f"test_{uuid.uuid4().hex[:8]}@kaliyug.com"
        payload = {"email": email, "password": "test1234", "name": "TEST User", "role": "field_agent"}
        c = manager_session.post(f"{API}/users", json=payload, timeout=20)
        assert c.status_code == 200, c.text
        uid = c.json()["id"]
        # verify list
        l = manager_session.get(f"{API}/users", timeout=20)
        assert email in [u["email"] for u in l.json()]
        # delete
        d = manager_session.delete(f"{API}/users/{uid}", timeout=20)
        assert d.status_code == 200
        # gone
        l2 = manager_session.get(f"{API}/users", timeout=20)
        assert email not in [u["email"] for u in l2.json()]


# ---------------- OCR (Vision billing may be off) ----------------
class TestOCR:
    def test_ocr_endpoint_exists(self, agent_session):
        r = agent_session.post(f"{API}/ocr/extract", json={"image_base64": PNG_1x1}, timeout=30)
        # 200 if billing on; 502 BILLING_DISABLED is acceptable; 500 is a code bug
        assert r.status_code in (200, 502), f"unexpected status {r.status_code}: {r.text}"
        if r.status_code == 502:
            assert "billing" in r.text.lower() or "vision" in r.text.lower() or "ocr" in r.text.lower()
