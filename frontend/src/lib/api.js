import axios from "axios";

// Tolerate misconfigured REACT_APP_BACKEND_URL:
//   "http://host"      → http://host/api
//   "http://host/"     → http://host/api
//   "http://host/api"  → http://host/api  (strip duplicate /api)
//   "http://host/api/" → http://host/api
const raw = process.env.REACT_APP_BACKEND_URL || "";
const stripped = raw.replace(/\/+$/, "").replace(/\/api$/, "");
export const API = `${stripped}/api`;

export const api = axios.create({
  baseURL: API,
  withCredentials: true,
});

export function formatApiErrorDetail(detail) {
  if (detail == null) return "Something went wrong. Please try again.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((e) => (e && typeof e.msg === "string" ? e.msg : JSON.stringify(e)))
      .filter(Boolean)
      .join(" ");
  }
  if (detail && typeof detail.msg === "string") return detail.msg;
  return String(detail);
}
