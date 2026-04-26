import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Scale, Database, MapPin, Users, ArrowRight, Activity } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

const HERO = "https://images.unsplash.com/photo-1756364084889-9a8d9ece6112";

function StatCard({ icon: Icon, label, value, unit, testid }) {
  return (
    <div className="surface p-5 relative overflow-hidden" data-testid={testid}>
      <div className="flex items-start justify-between">
        <div>
          <div className="overline">{label}</div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono font-bold text-3xl">{value}</span>
            {unit && <span className="text-sm" style={{ color: "var(--text-mute)" }}>{unit}</span>}
          </div>
        </div>
        <div className="w-9 h-9 grid place-items-center" style={{ border: "1px solid var(--border)", color: "var(--primary)" }}>
          <Icon size={16} />
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [s, r] = await Promise.all([
          api.get("/stats"),
          api.get("/records", { params: { limit: 6 } }),
        ]);
        setStats(s.data); setRecent(r.data);
      } finally { setLoading(false); }
    })();
  }, []);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Hero */}
      <div className="surface relative overflow-hidden mb-8" data-testid="dashboard-hero">
        <div className="grid md:grid-cols-[1.4fr_1fr]">
          <div className="p-8 md:p-10">
            <div className="overline">Welcome back, {user?.name}</div>
            <h1 className="font-display font-black text-4xl md:text-5xl tracking-tight mt-3 leading-[1]">
              The pond <span style={{ color: "var(--primary)" }}>doesn&apos;t lie.</span><br />
              Now neither does the <span style={{ color: "var(--primary)" }}>scale.</span>
            </h1>
            <p className="mt-4 text-[color:var(--text-2)] max-w-lg">
              Every weight is captured by camera, OCR&rsquo;d, geo-stamped, and timestamped. You verify what was harvested, not what was typed.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/capture" className="btn btn-primary" data-testid="hero-capture-btn"><Scale size={16} /> New Capture</Link>
              <Link to="/records" className="btn btn-secondary" data-testid="hero-records-btn">View Records <ArrowRight size={16} /></Link>
            </div>
          </div>
          <div className="relative min-h-[220px]">
            <img src={HERO} alt="" className="absolute inset-0 w-full h-full object-cover opacity-60" />
            <div className="absolute inset-0" style={{ background: "linear-gradient(270deg, transparent, var(--surface) 90%)" }} />
            <div className="grain" />
          </div>
        </div>
      </div>

      <div className="overline mb-3">Today&apos;s Operations</div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" data-testid="stats-grid">
        <StatCard icon={Database} label="Total Records" value={stats?.total_records ?? "—"} testid="stat-total" />
        <StatCard icon={Activity} label="Records Today" value={stats?.records_today ?? "—"} testid="stat-today" />
        <StatCard icon={Scale} label="Weight Today" value={stats?.weight_today_kg?.toFixed?.(2) ?? "—"} unit="kg" testid="stat-weight-today" />
        <StatCard icon={Users} label="Active Agents" value={stats?.active_agents ?? "—"} testid="stat-agents" />
      </div>

      <div className="mt-10">
        <div className="flex items-end justify-between mb-3">
          <div className="overline">Latest Captures</div>
          <Link to="/records" className="text-xs font-mono" style={{ color: "var(--primary)" }} data-testid="see-all-records">SEE ALL →</Link>
        </div>
        <div className="surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[600px]" data-testid="recent-table">
            <thead>
              <tr style={{ background: "var(--surface-2)", color: "var(--text-2)" }} className="text-left">
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>When</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Agent</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Pond</th>
                <th className="px-4 py-3 overline text-right" style={{ fontSize: "0.6rem" }}>Weight</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>GPS</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={5} className="p-6 text-center text-[color:var(--text-mute)] font-mono text-xs">Loading…</td></tr>
              )}
              {!loading && recent.length === 0 && (
                <tr><td colSpan={5} className="p-10 text-center">
                  <MapPin size={24} className="mx-auto mb-2" style={{ color: "var(--text-mute)" }} />
                  <div className="text-sm" style={{ color: "var(--text-2)" }}>No captures yet — head to <Link to="/capture" style={{ color: "var(--primary)" }}>Capture</Link>.</div>
                </td></tr>
              )}
              {recent.map((r) => (
                <tr key={r.id} className="row-hover border-t" style={{ borderColor: "var(--border)" }}>
                  <td className="px-4 py-3 font-mono text-xs">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="px-4 py-3">{r.agent_name}</td>
                  <td className="px-4 py-3 font-mono">{r.pond_id || "—"}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold" style={{ color: "var(--primary)" }}>{r.weight_kg.toFixed(2)} <span style={{ color: "var(--text-mute)" }}>kg</span></td>
                  <td className="px-4 py-3 font-mono text-xs" style={{ color: "var(--text-2)" }}>{r.gps.latitude.toFixed(4)}, {r.gps.longitude.toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
      </div>
    </div>
  );
}
