import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2, Loader2, Waves, Eye } from "lucide-react";
import { api, formatApiErrorDetail } from "@/lib/api";

export default function Farms() {
  const [farms, setFarms] = useState([]);
  const [pondsByFarm, setPondsByFarm] = useState({});
  const [loading, setLoading] = useState(true);
  const [farmName, setFarmName] = useState("");
  const [pondForm, setPondForm] = useState({ farm_id: "", name: "" });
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
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const addFarm = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await api.post("/farms", { name: farmName });
      setFarmName(""); load();
    } catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
  };

  const addPond = async (farm_id, name) => {
    setError("");
    try {
      await api.post("/ponds", { farm_id, name });
      load();
    } catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
  };

  const delFarm = async (id) => { if (!window.confirm("Delete farm and all its ponds?")) return; await api.delete(`/farms/${id}`); load(); };
  const delPond = async (id) => { if (!window.confirm("Delete pond?")) return; await api.delete(`/ponds/${id}`); load(); };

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
            <FarmCard key={f.id} farm={f} ponds={pondsByFarm[f.id] || []} onAddPond={addPond} onDelFarm={delFarm} onDelPond={delPond} />
          ))}
        </div>
      )}
    </div>
  );
}

function FarmCard({ farm, ponds, onAddPond, onDelFarm, onDelPond }) {
  const [name, setName] = useState("");
  return (
    <div className="surface p-5" data-testid={`farm-${farm.id}`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="overline" style={{ fontSize: "0.55rem" }}>FARM</div>
          <div className="font-display font-black text-xl mt-1">{farm.name}</div>
        </div>
        <button onClick={() => onDelFarm(farm.id)} className="btn btn-ghost px-2 py-1 text-xs" style={{ color: "var(--error)" }} data-testid={`del-farm-${farm.id}`}>
          <Trash2 size={14} />
        </button>
      </div>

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

      <form onSubmit={(e) => { e.preventDefault(); if (name) { onAddPond(farm.id, name); setName(""); } }} className="flex gap-2">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New pond name" data-testid={`pond-input-${farm.id}`} />
        <button type="submit" className="btn btn-secondary" data-testid={`add-pond-${farm.id}`}><Plus size={14} /></button>
      </form>
    </div>
  );
}
