import React, { useEffect, useState } from "react";
import { UserPlus, Trash2, Loader2 } from "lucide-react";
import { api, formatApiErrorDetail } from "@/lib/api";

export default function Users() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", name: "", role: "field_agent" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => { setLoading(true); try { const { data } = await api.get("/users"); setItems(data); } finally { setLoading(false); } };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    setError(""); setSaving(true);
    try {
      await api.post("/users", form);
      setShowAdd(false); setForm({ email: "", password: "", name: "", role: "field_agent" });
      load();
    } catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
    finally { setSaving(false); }
  };

  const remove = async (id) => {
    if (!window.confirm("Remove this user?")) return;
    await api.delete(`/users/${id}`); load();
  };

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-8">
      <div className="flex items-end justify-between mb-6 gap-4 flex-wrap">
        <div>
          <div className="overline">Access Control</div>
          <h1 className="font-display font-black text-4xl tracking-tight mt-2">Users</h1>
          <p className="text-[color:var(--text-2)] mt-1 text-sm">Provision field agents and managers.</p>
        </div>
        <button onClick={() => setShowAdd((v) => !v)} className="btn btn-primary" data-testid="add-user-btn"><UserPlus size={16} /> {showAdd ? "Cancel" : "Add User"}</button>
      </div>

      {showAdd && (
        <form onSubmit={create} className="surface p-5 mb-5 grid sm:grid-cols-4 gap-3 items-end" data-testid="add-user-form">
          <div className="sm:col-span-1">
            <div className="overline mb-2">Name</div>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required data-testid="new-name" />
          </div>
          <div className="sm:col-span-1">
            <div className="overline mb-2">Email</div>
            <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required data-testid="new-email" />
          </div>
          <div className="sm:col-span-1">
            <div className="overline mb-2">Password</div>
            <input className="input" type="text" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required data-testid="new-password" />
          </div>
          <div className="sm:col-span-1">
            <div className="overline mb-2">Role</div>
            <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} data-testid="new-role">
              <option value="field_agent">Field Agent</option>
              <option value="manager">Manager</option>
            </select>
          </div>
          {error && <div className="sm:col-span-4 text-sm font-mono px-3 py-2" style={{ color: "var(--error)", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }}>{error}</div>}
          <div className="sm:col-span-4 flex justify-end">
            <button type="submit" disabled={saving} className="btn btn-primary" data-testid="submit-user">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />} Create
            </button>
          </div>
        </form>
      )}

      <div className="surface overflow-hidden" data-testid="users-table">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: "var(--surface-2)" }} className="text-left">
              <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Name</th>
              <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Email</th>
              <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Role</th>
              <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Created</th>
              <th className="px-4 py-3 overline text-right" style={{ fontSize: "0.6rem" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={5} className="p-8 text-center"><Loader2 size={18} className="animate-spin inline" /></td></tr>}
            {!loading && items.map((u) => (
              <tr key={u.id} className="row-hover border-t" style={{ borderColor: "var(--border)" }} data-testid={`user-row-${u.id}`}>
                <td className="px-4 py-3">{u.name}</td>
                <td className="px-4 py-3 font-mono text-xs">{u.email}</td>
                <td className="px-4 py-3"><span className="overline" style={{ fontSize: "0.6rem", color: u.role === "manager" ? "var(--primary)" : "var(--info)" }}>{u.role.replace("_", " ")}</span></td>
                <td className="px-4 py-3 font-mono text-xs">{new Date(u.created_at).toLocaleDateString()}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => remove(u.id)} className="btn btn-ghost px-2 py-1 text-xs" style={{ color: "var(--error)" }} data-testid={`delete-user-${u.id}`}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
