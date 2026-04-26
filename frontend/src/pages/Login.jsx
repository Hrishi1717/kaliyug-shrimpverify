import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Anchor, ArrowRight, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { formatApiErrorDetail } from "@/lib/api";

const BG = "https://images.pexels.com/photos/34155535/pexels-photo-34155535.jpeg";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState("superadmin@kaliyug.com");
  const [password, setPassword] = useState("superadmin123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const u = await login(email, password);
      let dest = loc.state?.from?.pathname;
      if (!dest) {
        if (u.role === "field_agent") dest = "/tasks";
        else if (u.role === "superadmin") dest = "/orgs";
        else dest = "/dashboard";
      }
      nav(dest, { replace: true });
    } catch (err) {
      setError(formatApiErrorDetail(err.response?.data?.detail) || err.message);
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* Visual side */}
      <div className="relative hidden lg:block overflow-hidden">
        <img src={BG} alt="" className="absolute inset-0 w-full h-full object-cover opacity-50" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(2,11,20,0.4), rgba(2,11,20,0.95))" }} />
        <div className="grain" />
        <div className="relative z-10 h-full flex flex-col justify-between p-12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 grid place-items-center" style={{ background: "var(--primary)", color: "var(--bg)" }}>
              <span className="font-display font-black text-xl">K</span>
            </div>
            <div>
              <div className="font-display font-black text-xl tracking-tight">KALIYUG</div>
              <div className="overline" style={{ fontSize: "0.6rem" }}>SHRIMP VERIFY SYSTEM</div>
            </div>
          </div>
          <div className="max-w-lg">
            <div className="overline mb-4">Field Operations · Verify · Audit</div>
            <h1 className="font-display font-black text-5xl xl:text-6xl leading-[0.95] tracking-tight glow-text">
              Tamper-proof <span style={{ color: "var(--primary)" }}>weight</span> capture from pond to ledger.
            </h1>
            <p className="mt-6 text-[color:var(--text-2)] text-base leading-relaxed">
              Photograph the scale. We read it, geo-stamp it, and lock it. Managers verify, export, and audit — without trusting the typist.
            </p>
            <div className="mt-10 flex items-center gap-6 text-sm">
              <Stat label="OCR" value="Cloud Vision" />
              <Stat label="GPS" value="Geo-locked" />
              <Stat label="Roles" value="2-tier RBAC" />
            </div>
          </div>
          <div className="text-xs font-mono" style={{ color: "var(--text-mute)" }}>
            <Anchor size={12} className="inline-block mr-2" />
            v1.0 · Built for the brackish coastline
          </div>
        </div>
      </div>

      {/* Form side */}
      <div className="flex items-center justify-center p-6 lg:p-12 relative">
        <form
          onSubmit={submit}
          className="w-full max-w-md surface p-8 fade-in"
          data-testid="login-form"
        >
          <div className="overline mb-3">Operative Sign-in</div>
          <h2 className="font-display font-black text-3xl tracking-tight">Authenticate</h2>
          <p className="text-sm mt-2" style={{ color: "var(--text-2)" }}>
            Enter your credentials to enter the field console.
          </p>

          <div className="mt-8 space-y-5">
            <div>
              <label className="label block mb-2">Email</label>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                data-testid="login-email"
                autoComplete="username"
              />
            </div>
            <div>
              <label className="label block mb-2">Password</label>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                data-testid="login-password"
                autoComplete="current-password"
              />
            </div>
            {error && (
              <div className="text-sm font-mono px-3 py-2" style={{ color: "var(--error)", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }} data-testid="login-error">
                {error}
              </div>
            )}
            <button type="submit" className="btn btn-primary w-full justify-center" disabled={loading} data-testid="login-submit">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
              {loading ? "Authenticating…" : "Sign in"}
            </button>
          </div>

          <div className="mt-6 pt-6 border-t" style={{ borderColor: "var(--border)" }}>
            <div className="text-xs font-mono" style={{ color: "var(--text-mute)" }}>
              <div>Superadmin · superadmin@kaliyug.com / superadmin123</div>
              <div>Org Admin · admin@kaliyug.com / admin123</div>
              <div>PM · pm@kaliyug.com / pm123</div>
              <div>Grader · agent@kaliyug.com / agent123</div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div>
      <div className="overline" style={{ fontSize: "0.55rem" }}>{label}</div>
      <div className="font-mono text-sm" style={{ color: "var(--text)" }}>{value}</div>
    </div>
  );
}
