import React, { useEffect, useState } from "react";
import { Plus, Trash2, Loader2, Building2 } from "lucide-react";
import { api, formatApiErrorDetail } from "@/lib/api";

export default function Orgs() {
  const [items, setItems] = useState([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => { setLoading(true); try { const { data } = await api.get("/orgs"); setItems(data); } finally { setLoading(false); } };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault(); setError("");
    try { await api.post("/orgs", { name }); setName(""); load(); }
    catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
  };
  const remove = async (id) => { if (!window.confirm("Delete org?")) return; await api.delete(`/orgs/${id}`); load(); };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="mb-6">
        <div className="overline">Tenancy</div>
        <h1 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2">Organizations</h1>
        <p className="text-[color:var(--text-2)] mt-1 text-sm">Provision orgs and assign admins to them via the Users page.</p>
      </div>

      <form onSubmit={create} className="surface p-4 mb-5 flex flex-wrap gap-3 items-end" data-testid="add-org-form">
        <div className="flex-1 min-w-[240px]">
          <div className="overline mb-2">New Org</div>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Organization name" required data-testid="org-name-input" />
        </div>
        <button type="submit" className="btn btn-primary" data-testid="add-org-btn"><Plus size={14} /> Add Org</button>
      </form>

      {error && <div className="text-sm font-mono px-3 py-2 mb-4" style={{ color: "var(--error)", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }}>{error}</div>}

      <div className="surface overflow-hidden" data-testid="orgs-table">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[500px]">
            <thead>
              <tr style={{ background: "var(--surface-2)" }} className="text-left">
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Name</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Created</th>
                <th className="px-4 py-3 overline text-right" style={{ fontSize: "0.6rem" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={3} className="p-8 text-center"><Loader2 size={18} className="animate-spin inline" /></td></tr>}
              {!loading && items.length === 0 && <tr><td colSpan={3} className="p-10 text-center"><Building2 size={24} className="mx-auto mb-2" style={{ color: "var(--text-mute)" }} /><div style={{ color: "var(--text-2)" }}>No orgs yet.</div></td></tr>}
              {!loading && items.map((o) => (
                <tr key={o.id} className="row-hover border-t" style={{ borderColor: "var(--border)" }} data-testid={`org-row-${o.id}`}>
                  <td className="px-4 py-3">{o.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{new Date(o.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => remove(o.id)} className="btn btn-ghost px-2 py-1 text-xs" style={{ color: "var(--error)" }}><Trash2 size={14} /></button>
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
