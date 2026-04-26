import React, { useEffect, useState } from "react";
import { UserPlus, Trash2, Loader2 } from "lucide-react";
import { api, formatApiErrorDetail } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function Users() {
  const { user } = useAuth();
  const isSuper = user?.role === "superadmin";
  const [items, setItems] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [filterOrg, setFilterOrg] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", name: "", role: "field_agent", org_id: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const params = filterOrg ? { org_id: filterOrg } : undefined;
      const { data } = await api.get("/users", { params });
      setItems(data);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-line */ }, [filterOrg]);
  useEffect(() => {
    if (isSuper) api.get("/orgs").then(({ data }) => setOrgs(data));
  }, [isSuper]);

  const create = async (e) => {
    e.preventDefault();
    setError(""); setSaving(true);
    try {
      const payload = { ...form };
      if (!isSuper) delete payload.org_id;
      await api.post("/users", payload);
      setShowAdd(false);
      setForm({ email: "", password: "", name: "", role: "field_agent", org_id: "" });
      load();
    } catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
    finally { setSaving(false); }
  };

  const remove = async (id) => {
    if (!window.confirm("Remove this user?")) return;
    await api.delete(`/users/${id}`); load();
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex items-end justify-between mb-6 gap-4 flex-wrap">
        <div>
          <div className="overline">Access Control</div>
          <h1 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2">Users</h1>
          <p className="text-[color:var(--text-2)] mt-1 text-sm">{isSuper ? "Provision admins, PMs, and graders across all orgs." : "Provision PMs and graders in your org."}</p>
        </div>
        <div className="flex gap-3 items-end flex-wrap">
          {isSuper && (
            <div>
              <div className="overline mb-2">Filter Org</div>
              <select className="input" value={filterOrg} onChange={(e) => setFilterOrg(e.target.value)} data-testid="filter-org">
                <option value="">All</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
          )}
          <button onClick={() => setShowAdd((v) => !v)} className="btn btn-primary" data-testid="add-user-btn">
            <UserPlus size={16} /> {showAdd ? "Cancel" : "Add User"}
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={create} className="surface p-5 mb-5 grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end" data-testid="add-user-form">
          <div>
            <div className="overline mb-2">Name</div>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required data-testid="new-name" />
          </div>
          <div>
            <div className="overline mb-2">Email</div>
            <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required data-testid="new-email" />
          </div>
          <div>
            <div className="overline mb-2">Password</div>
            <input className="input" type="text" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required data-testid="new-password" />
          </div>
          <div>
            <div className="overline mb-2">Role</div>
            <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} data-testid="new-role">
              <option value="field_agent">Grader</option>
              <option value="manager">Project Manager</option>
              {isSuper && <option value="admin">Org Admin</option>}
            </select>
          </div>
          {isSuper && (
            <div>
              <div className="overline mb-2">Org</div>
              <select className="input" value={form.org_id} onChange={(e) => setForm({ ...form, org_id: e.target.value })} required data-testid="new-org">
                <option value="">Select…</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
          )}
          {error && <div className="lg:col-span-5 text-sm font-mono px-3 py-2" style={{ color: "var(--error)", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }}>{error}</div>}
          <div className="lg:col-span-5 flex justify-end">
            <button type="submit" disabled={saving} className="btn btn-primary" data-testid="submit-user">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />} Create
            </button>
          </div>
        </form>
      )}

      <div className="surface overflow-hidden" data-testid="users-table">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead>
              <tr style={{ background: "var(--surface-2)" }} className="text-left">
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Name</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Email</th>
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Role</th>
                {isSuper && <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Org</th>}
                <th className="px-4 py-3 overline" style={{ fontSize: "0.6rem" }}>Created</th>
                <th className="px-4 py-3 overline text-right" style={{ fontSize: "0.6rem" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={isSuper ? 6 : 5} className="p-8 text-center"><Loader2 size={18} className="animate-spin inline" /></td></tr>}
              {!loading && items.map((u) => (
                <tr key={u.id} className="row-hover border-t" style={{ borderColor: "var(--border)" }} data-testid={`user-row-${u.id}`}>
                  <td className="px-4 py-3">{u.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{u.email}</td>
                  <td className="px-4 py-3"><span className="overline" style={{ fontSize: "0.6rem", color: u.role === "superadmin" ? "var(--warn)" : u.role === "admin" ? "var(--primary)" : u.role === "manager" ? "var(--info)" : "var(--text-2)" }}>{u.role.replace("_", " ")}</span></td>
                  {isSuper && <td className="px-4 py-3 text-xs">{u.org_name || "—"}</td>}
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
    </div>
  );
}
