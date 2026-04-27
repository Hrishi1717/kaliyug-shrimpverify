import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2, Loader2, Waves, Eye, Download, ChevronDown, ChevronRight, Scale } from "lucide-react";
import { api, formatApiErrorDetail } from "@/lib/api";

export default function Farms() {
  const [farms, setFarms] = useState([]);
  const [pondsByFarm, setPondsByFarm] = useState({});
  const [summaryByFarm, setSummaryByFarm] = useState({});
  const [loading, setLoading] = useState(true);
  const [farmName, setFarmName] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/farms");
      setFarms(data);
      const pondsRes = await api.get("/ponds");
      const grouped = {};
      pondsRes.data.forEach((p) => { (grouped[p.farm_id] = grouped[p.farm_id] || []).push(p); });
      setPondsByFarm(grouped);
      // Pull each farm summary in parallel
      const sums = await Promise.all(
        data.map((f) => api.get(`/farms/${f.id}/summary`).then((r) => [f.id, r.data]).catch(() => [f.id, null]))
      );
      const map = {};
      sums.forEach(([id, s]) => { if (s) map[id] = s; });
      setSummaryByFarm(map);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const addFarm = async (e) => {
    e.preventDefault(); setError("");
    try { await api.post("/farms", { name: farmName }); setFarmName(""); load(); }
    catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
  };

  const addPond = async (farm_id, name) => {
    setError("");
    try { await api.post("/ponds", { farm_id, name }); load(); }
    catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
  };

  const delFarm = async (id) => { if (!window.confirm("Delete farm and all its ponds?")) return; await api.delete(`/farms/${id}`); load(); };
  const delPond = async (id) => { if (!window.confirm("Delete pond?")) return; await api.delete(`/ponds/${id}`); load(); };

  const exportFarmCsv = async (id, name) => {
    const url = `${process.env.REACT_APP_BACKEND_URL}/api/farms/${id}/export.csv`;
    const resp = await fetch(url, { credentials: "include" });
    if (!resp.ok) { alert("Export failed"); return; }
    const blob = await resp.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kaliyug_${(name || "farm").replace(/[^a-z0-9_-]/gi, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="mb-6">
        <div className="overline">Inventory</div>
        <h1 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2">Farms &amp; Ponds</h1>
      </div>

      <form onSubmit={addFarm} className="surface p-4 mb-5 flex flex-wrap gap-3 items-end" data-testid="add-farm-form">
        <div className="flex-1 min-w-[240px]">
          <div className="overline mb-2">New Farm</div>
          <input className="input" value={farmName} onChange={(e) => setFarmName(e.target.value)} placeholder="Farm name" required data-testid="farm-name-input" />
        </div>
        <button type="submit" className="btn btn-primary" data-testid="add-farm-btn"><Plus size={14} /> Add Farm</button>
      </form>

      {error && <div className="text-sm font-mono px-3 py-2 mb-4" style={{ color: "var(--error)", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }}>{error}</div>}

      {loading ? (
        <div className="surface p-8 text-center"><Loader2 className="animate-spin inline" size={20} /></div>
      ) : farms.length === 0 ? (
        <div className="surface p-10 text-center"><Waves size={24} className="mx-auto mb-2" style={{ color: "var(--text-mute)" }} /><div style={{ color: "var(--text-2)" }}>No farms yet.</div></div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4" data-testid="farms-grid">
          {farms.map((f) => (
            <FarmCard
              key={f.id}
              farm={f}
              ponds={pondsByFarm[f.id] || []}
              summary={summaryByFarm[f.id]}
              onAddPond={addPond}
              onDelFarm={delFarm}
              onDelPond={delPond}
              onExport={() => exportFarmCsv(f.id, f.name)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FarmCard({ farm, ponds, summary, onAddPond, onDelFarm, onDelPond, onExport }) {
  const [name, setName] = useState("");
  const [showRecords, setShowRecords] = useState(false);
  const records = summary?.records || [];

  return (
    <div className="surface p-5" data-testid={`farm-${farm.id}`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="overline" style={{ fontSize: "0.55rem" }}>FARM</div>
          <div className="font-display font-black text-xl mt-1">{farm.name}</div>
        </div>
        <div className="inline-flex gap-1">
          <button onClick={onExport} className="btn btn-ghost px-2 py-1 text-xs" title="Download CSV" data-testid={`export-farm-${farm.id}`}>
            <Download size={14} />
          </button>
          <button onClick={() => onDelFarm(farm.id)} className="btn btn-ghost px-2 py-1 text-xs" style={{ color: "var(--error)" }} data-testid={`del-farm-${farm.id}`}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-3 gap-2 mb-4" data-testid={`farm-stats-${farm.id}`}>
        <Stat label="Ponds" value={summary?.pond_count ?? "—"} />
        <Stat label="Lots" value={summary?.lots_count ?? "—"} />
        <Stat label="Total kg" value={summary?.weight_total_kg != null ? Number(summary.weight_total_kg).toFixed(3) : "—"} accent />
      </div>

      <div className="overline mb-2" style={{ fontSize: "0.55rem" }}>Ponds</div>
      <div className="space-y-1 mb-3">
        {ponds.length === 0 && <div className="text-xs font-mono" style={{ color: "var(--text-mute)" }}>No ponds yet.</div>}
        {ponds.map((p) => (
          <div key={p.id} className="flex items-center justify-between px-3 py-2" style={{ background: "var(--bg)", border: "1px solid var(--border)" }} data-testid={`pond-${p.id}`}>
            <span className="font-mono text-sm">{p.name}</span>
            <div className="inline-flex gap-1">
              <Link to={`/farms/ponds/${p.id}`} className="btn btn-ghost px-2 py-1 text-xs" data-testid={`view-pond-${p.id}`}><Eye size={14} /></Link>
              <button onClick={() => onDelPond(p.id)} className="btn btn-ghost px-2 py-1 text-xs" style={{ color: "var(--error)" }}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); if (name) { onAddPond(farm.id, name); setName(""); } }} className="flex gap-2 mb-3">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New pond name" data-testid={`pond-input-${farm.id}`} />
        <button type="submit" className="btn btn-secondary" data-testid={`add-pond-${farm.id}`}><Plus size={14} /></button>
      </form>

      {/* Captured records expandable */}
      {records.length > 0 && (
        <div className="border-t pt-3" style={{ borderColor: "var(--border)" }}>
          <button onClick={() => setShowRecords((v) => !v)} className="btn btn-ghost w-full justify-between text-xs" data-testid={`toggle-records-${farm.id}`}>
            <span><Scale size={12} className="inline mr-1" /> Captured records ({records.length})</span>
            {showRecords ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          {showRecords && (
            <div className="mt-3 max-h-72 overflow-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left" style={{ color: "var(--text-mute)" }}>
                    <th className="py-1 px-1 overline" style={{ fontSize: "0.55rem" }}>When</th>
                    <th className="py-1 px-1 overline" style={{ fontSize: "0.55rem" }}>Lot</th>
                    <th className="py-1 px-1 overline" style={{ fontSize: "0.55rem" }}>Pond</th>
                    <th className="py-1 px-1 overline" style={{ fontSize: "0.55rem" }}>Agent</th>
                    <th className="py-1 px-1 overline text-right" style={{ fontSize: "0.55rem" }}>kg</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => (
                    <tr key={r.id} className="border-t" style={{ borderColor: "var(--border)" }} data-testid={`farm-rec-${r.id}`}>
                      <td className="py-1 px-1 font-mono whitespace-nowrap">{new Date(r.created_at).toLocaleString()}</td>
                      <td className="py-1 px-1 font-mono">{r.lot_label || "—"}</td>
                      <td className="py-1 px-1 font-mono">{r.pond_name || "—"}</td>
                      <td className="py-1 px-1">{r.agent_name}</td>
                      <td className="py-1 px-1 text-right font-mono font-bold" style={{ color: "var(--primary)" }}>
                        <Link to={`/records/${r.id}`}>{Number(r.weight_kg).toFixed(3)}</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, accent }) {
  return (
    <div className="px-2 py-2 text-center" style={{ background: "var(--bg)", border: "1px solid var(--border)" }}>
      <div className="overline" style={{ fontSize: "0.5rem" }}>{label}</div>
      <div className="font-mono font-bold mt-1" style={{ color: accent ? "var(--primary)" : "var(--text)" }}>{value}</div>
    </div>
  );
}
