import React, { useEffect, useState } from "react";
import { Plus, Trash2, Loader2, CheckCircle2 } from "lucide-react";
import { api, formatApiErrorDetail } from "@/lib/api";

export default function Allocations() {
  const [items, setItems] = useState([]);
  const [graders, setGraders] = useState([]);
  const [farms, setFarms] = useState([]);
  const [ponds, setPonds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ grader_id: "", farm_id: "", pond_id: "", lot_label: "", scheduled_at: "", expected_weight_kg: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [a, u, f] = await Promise.all([
        api.get("/allocations"),
        api.get("/users"),
        api.get("/farms"),
      ]);
      setItems(a.data);
      setGraders(u.data.filter((x) => x.role === "field_agent"));
      setFarms(f.data);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!form.farm_id) { setPonds([]); return; }
    api.get("/ponds", { params: { farm_id: form.farm_id } }).then(({ data }) => setPonds(data));
  }, [form.farm_id]);

  const create = async (e) => {
    e.preventDefault();
    setError(""); setSaving(true);
    try {
      const payload = { ...form };
      if (!payload.scheduled_at) delete payload.scheduled_at;
      else payload.scheduled_at = new Date(payload.scheduled_at).toISOString();
      if (payload.expected_weight_kg === "" || payload.expected_weight_kg == null) delete payload.expected_weight_kg;
      else payload.expected_weight_kg = parseFloat(payload.expected_weight_kg);
      await api.post("/allocations", payload);
      setShowAdd(false);
      setForm({ grader_id: "", farm_id: "", pond_id: "", lot_label: "", scheduled_at: "", expected_weight_kg: "" });
      load();
    } catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
    finally { setSaving(false); }
  };

  const complete = async (id) => {
    await api.post(`/allocations/${id}/complete`);
    load();
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this allocation?")) return;
    await api.delete(`/allocations/${id}`);
    load();
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex items-end justify-between mb-6 gap-4 flex-wrap">
        <div>
          <div className="overline">Operations</div>
          <h1 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2">Allocations</h1>
        </div>
        <button onClick={() => setShowAdd((v) => !v)} className="btn btn-primary" data-testid="add-allocation-btn">
          <Plus size={16} /> {showAdd ? "Cancel" : "New Allocation"}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={create} className="surface p-5 mb-5 grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end" data-testid="add-allocation-form">
          <div>
            <div className="overline mb-2">Grader</div>
            <select className="input" value={form.grader_id} onChange={(e) => setForm({ ...form, grader_id: e.target.value })} required data-testid="alloc-grader">
              <option value="">Select…</option>
              {graders.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <div>
            <div className="overline mb-2">Farm</div>
            <select className="input" value={form.farm_id} onChange={(e) => setForm({ ...form, farm_id: e.target.value, pond_id: "" })} required data-testid="alloc-farm">
              <option value="">Select…</option>
              {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
          <div>
            <div className="overline mb-2">Pond</div>
            <select className="input" value={form.pond_id} onChange={(e) => setForm({ ...form, pond_id: e.target.value })} required data-testid="alloc-pond">
              <option value="">Select…</option>
              {ponds.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <div className="overline mb-2">Lot Label</div>
            <input className="input font-mono" value={form.lot_label} onChange={(e) => setForm({ ...form, lot_label: e.target.value })} placeholder="LOT-001" data-testid="alloc-lot" />
          </div>
          <div>
            <div className="overline mb-2">Scheduled</div>
            <input type="datetime-local" className="input" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} data-testid="alloc-sched" />
          </div>
          <div>
            <div className="overline mb-2">Approx Weight (kg)</div>
            <input type="number" step="0.001" className="input font-mono" value={form.expected_weight_kg} onChange={(e) => setForm({ ...form, expected_weight_kg: e.target.value })} placeholder="0.000" data-testid="alloc-expected" />
          </div>
          {error && <div className="lg:col-span-5 text-sm font-mono px-3 py-2" style={{ color: "var(--error)", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }}>{error}</div>}
          <div className="lg:col-span-5 flex justify-end">
            <button type="submit" disabled={saving} className="btn btn-primary" data-testid="submit-alloc">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Create
            </button>
          </div>
        </form>
      )}

      <div className="surface overflow-hidden" data-testid="allocations-table">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead>
              <tr style={{ background: "var(--surface-2)" }} className="text-left">
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Lot</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Grader</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Farm</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Pond</th>
                <th className="px-4 py-3 overline text-right" style={{ fontSize: "0.6rem" }}>Approx kg</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Status</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Scheduled</th>
                <th className="px-4 py-3 overline text-right" style={{ fontSize: "0.6rem" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={8} className="p-8 text-center"><Loader2 size={18} className="animate-spin inline" /></td></tr>}
              {!loading && items.length === 0 && <tr><td colSpan={8} className="p-10 text-center text-[color:var(--text-2)]">No allocations yet.</td></tr>}
              {!loading && items.map((a) => (
                <tr key={a.id} className="row-hover border-t" style={{ borderColor: "var(--border)" }} data-testid={`alloc-row-${a.id}`}>
                  <td className="px-4 py-3 font-mono">{a.lot_label || "—"}</td>
                  <td className="px-4 py-3">{a.grader_name}</td>
                  <td className="px-4 py-3">{a.farm_name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{a.pond_name}</td>
                  <td className="px-4 py-3 text-right font-mono" style={{ color: "var(--primary)" }}>{a.expected_weight_kg != null ? Number(a.expected_weight_kg).toFixed(3) : "—"}</td>
                  <td className="px-4 py-3">
                    <span className="overline" style={{ fontSize: "0.55rem", color: a.status === "completed" ? "var(--success)" : a.status === "ongoing" ? "var(--info)" : "var(--primary)" }}>{a.status}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{a.scheduled_at ? new Date(a.scheduled_at).toLocaleString() : "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      {a.status !== "completed" && (
                        <button onClick={() => complete(a.id)} className="btn btn-ghost px-2 py-1 text-xs" style={{ color: "var(--success)" }} data-testid={`complete-${a.id}`}>
                          <CheckCircle2 size={14} />
                        </button>
                      )}
                      <button onClick={() => remove(a.id)} className="btn btn-ghost px-2 py-1 text-xs" style={{ color: "var(--error)" }} data-testid={`del-alloc-${a.id}`}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
