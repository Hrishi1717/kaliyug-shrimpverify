import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ListChecks, Loader2, CheckCircle2, Clock, Play, MapPin } from "lucide-react";
import { api } from "@/lib/api";

const TABS = [
  { key: "upcoming", label: "Upcoming", icon: Clock },
  { key: "ongoing", label: "Ongoing", icon: Play },
  { key: "completed", label: "Completed", icon: CheckCircle2 },
];

export default function Tasks() {
  const [tab, setTab] = useState("upcoming");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data } = await api.get("/allocations", { params: { status: tab } });
      setItems(data);
    } finally { setLoading(false); }
  };

  useEffect(() => {
    setLoading(true); load();
    const t = setInterval(load, 30000); // 30s polling
    return () => clearInterval(t);
    // eslint-disable-next-line
  }, [tab]);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="mb-6">
        <div className="overline">Field Operations</div>
        <h1 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2">My Tasks</h1>
        <p className="text-[color:var(--text-2)] mt-1 text-sm">Allocations assigned to you. Auto-refreshes every 30s.</p>
      </div>

      <div className="surface p-2 mb-5 inline-flex flex-wrap gap-1" data-testid="tasks-tabs">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              data-testid={`tab-${t.key}`}
              className="px-3 py-2 rounded text-sm flex items-center gap-2 transition-colors"
              style={{
                background: active ? "var(--primary)" : "transparent",
                color: active ? "var(--bg)" : "var(--text-2)",
              }}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {loading && (
        <div className="surface p-12 text-center"><Loader2 className="animate-spin inline" size={20} /></div>
      )}

      {!loading && items.length === 0 && (
        <div className="surface p-10 text-center" data-testid="tasks-empty">
          <ListChecks size={28} className="mx-auto mb-3" style={{ color: "var(--text-mute)" }} />
          <div style={{ color: "var(--text-2)" }}>No {tab} allocations.</div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="tasks-grid">
        {!loading && items.map((a) => (
          <div key={a.id} className="surface p-5 flex flex-col gap-3" data-testid={`task-${a.id}`}>
            <div className="flex items-start justify-between">
              <div>
                <div className="overline" style={{ fontSize: "0.55rem" }}>{a.lot_label || "LOT"}</div>
                <div className="font-display font-black text-xl mt-1">{a.farm_name}</div>
                <div className="text-sm font-mono" style={{ color: "var(--text-2)" }}>{a.pond_name}</div>
              </div>
              <span className="overline" style={{ fontSize: "0.55rem", color: a.status === "completed" ? "var(--success)" : a.status === "ongoing" ? "var(--info)" : "var(--primary)" }}>
                {a.status}
              </span>
            </div>
            <div className="text-xs font-mono" style={{ color: "var(--text-mute)" }}>
              <MapPin size={12} className="inline mr-1" /> Assigned by {a.pm_name}
            </div>
            <div className="text-xs font-mono" style={{ color: "var(--text-mute)" }}>
              {a.scheduled_at ? `Scheduled: ${new Date(a.scheduled_at).toLocaleString()}` : "No schedule"}
            </div>
            {a.expected_weight_kg != null && (
              <div className="px-3 py-2 flex items-center gap-2" style={{ background: "rgba(255,122,69,0.08)", border: "1px solid rgba(255,122,69,0.4)" }} data-testid={`task-expected-${a.id}`}>
                <span className="overline" style={{ fontSize: "0.55rem" }}>PM Approx</span>
                <span className="font-mono font-bold" style={{ color: "var(--primary)" }}>{Number(a.expected_weight_kg).toFixed(3)} kg</span>
              </div>
            )}
            {a.status !== "completed" && (
              <Link
                to={`/capture?allocation=${a.id}`}
                className="btn btn-primary justify-center mt-1"
                data-testid={`task-capture-${a.id}`}
              >
                Start Capture
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
