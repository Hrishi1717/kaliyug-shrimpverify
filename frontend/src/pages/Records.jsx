import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Download, Trash2, Eye, Loader2, FileText } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function Records() {
  const { user } = useAuth();
  const isManager = user?.role === "manager";
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [pond, setPond] = useState("");
  const [confirmId, setConfirmId] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/records", { params: { q: q || undefined, pond_id: pond || undefined, limit: 500 } });
      setItems(data);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); /* eslint-disable-line */ }, []);

  const handleSearch = (e) => { e.preventDefault(); load(); };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/records/${id}`);
      setItems((x) => x.filter((r) => r.id !== id));
    } finally { setConfirmId(null); }
  };

  const handleExport = async () => {
    const url = `${process.env.REACT_APP_BACKEND_URL}/api/records/export.csv`;
    // Use fetch with credentials and trigger blob download
    const resp = await fetch(url, { credentials: "include" });
    const blob = await resp.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "kaliyug_records.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-8">
      <div className="flex items-end justify-between gap-4 flex-wrap mb-6">
        <div>
          <div className="overline">Audit Ledger</div>
          <h1 className="font-display font-black text-4xl tracking-tight mt-2">{isManager ? "All Records" : "My Records"}</h1>
        </div>
        {isManager && (
          <button onClick={handleExport} className="btn btn-secondary" data-testid="export-csv-btn">
            <Download size={16} /> Export CSV
          </button>
        )}
      </div>

      <form onSubmit={handleSearch} className="surface p-4 mb-4 flex flex-wrap gap-3 items-end" data-testid="filters">
        <div className="flex-1 min-w-[240px]">
          <div className="overline mb-2">Search</div>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-mute)" }} />
            <input className="input pl-9" placeholder="Agent name, email, OCR text, notes…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="search-input" />
          </div>
        </div>
        <div className="w-48">
          <div className="overline mb-2">Pond ID</div>
          <input className="input font-mono" placeholder="P-12" value={pond} onChange={(e) => setPond(e.target.value)} data-testid="pond-filter" />
        </div>
        <button type="submit" className="btn btn-primary" data-testid="apply-filters">Apply</button>
        <button type="button" className="btn btn-ghost" onClick={() => { setQ(""); setPond(""); setTimeout(load, 0); }} data-testid="clear-filters">Clear</button>
      </form>

      <div className="surface overflow-hidden" data-testid="records-table">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: "var(--surface-2)" }} className="text-left">
              <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>When</th>
              <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Agent</th>
              <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Pond</th>
              <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Species</th>
              <th className="px-4 py-3 overline text-right" style={{ fontSize: "0.6rem" }}>Weight (kg)</th>
              <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>GPS</th>
              <th className="px-4 py-3 overline text-right" style={{ fontSize: "0.6rem" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={7} className="p-8 text-center"><Loader2 size={20} className="inline animate-spin" /></td></tr>
            )}
            {!loading && items.length === 0 && (
              <tr><td colSpan={7} className="p-12 text-center">
                <FileText size={28} className="mx-auto mb-3" style={{ color: "var(--text-mute)" }} />
                <div style={{ color: "var(--text-2)" }}>No records match these filters.</div>
              </td></tr>
            )}
            {items.map((r) => (
              <tr key={r.id} className="row-hover border-t" style={{ borderColor: "var(--border)" }} data-testid={`record-row-${r.id}`}>
                <td className="px-4 py-3 font-mono text-xs">{new Date(r.created_at).toLocaleString()}</td>
                <td className="px-4 py-3">
                  <div>{r.agent_name}</div>
                  <div className="text-xs" style={{ color: "var(--text-mute)" }}>{r.agent_email}</div>
                </td>
                <td className="px-4 py-3 font-mono">{r.pond_id || "—"}</td>
                <td className="px-4 py-3">{r.species || "—"}</td>
                <td className="px-4 py-3 text-right font-mono font-bold" style={{ color: "var(--primary)" }}>{r.weight_kg.toFixed(2)}</td>
                <td className="px-4 py-3 font-mono text-xs" style={{ color: "var(--text-2)" }}>{r.gps.latitude.toFixed(5)}, {r.gps.longitude.toFixed(5)}</td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex gap-1">
                    <Link to={`/records/${r.id}`} className="btn btn-ghost px-2 py-1 text-xs" data-testid={`view-${r.id}`}><Eye size={14} /></Link>
                    {isManager && (
                      <button onClick={() => setConfirmId(r.id)} className="btn btn-ghost px-2 py-1 text-xs" style={{ color: "var(--error)" }} data-testid={`delete-${r.id}`}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {confirmId && (
        <div className="fixed inset-0 z-50 grid place-items-center p-6" style={{ background: "rgba(2,11,20,0.8)", backdropFilter: "blur(8px)" }} data-testid="confirm-delete-modal">
          <div className="surface p-6 max-w-md w-full">
            <div className="overline mb-2" style={{ color: "var(--error)" }}>Confirm Deletion</div>
            <h3 className="font-display font-black text-xl tracking-tight">Delete this record?</h3>
            <p className="text-sm mt-2" style={{ color: "var(--text-2)" }}>This action cannot be undone. The audit photo will also be removed.</p>
            <div className="flex gap-2 justify-end mt-6">
              <button className="btn btn-secondary" onClick={() => setConfirmId(null)} data-testid="cancel-delete">Cancel</button>
              <button className="btn btn-danger" onClick={() => handleDelete(confirmId)} data-testid="confirm-delete">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
