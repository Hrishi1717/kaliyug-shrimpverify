import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, MapPin, Save, Trash2, Edit3, Loader2 } from "lucide-react";
import { api, formatApiErrorDetail } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function RecordDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const isManager = user?.role === "manager";
  const nav = useNavigate();
  const [rec, setRec] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ weight_kg: "", species: "", pond_id: "", notes: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/records/${id}`, { params: { include_photo: true } });
        // include_photo only honored on list endpoint; fetch detail separately to get photo
        // Backend always returns photo on detail get since we don't strip it there
        setRec(data);
        setForm({ weight_kg: String(data.weight_kg), species: data.species, pond_id: data.pond_id, notes: data.notes });
      } finally { setLoading(false); }
    })();
  }, [id]);

  const save = async () => {
    setError(""); setSaving(true);
    try {
      const { data } = await api.patch(`/records/${id}`, {
        weight_kg: parseFloat(form.weight_kg),
        species: form.species, pond_id: form.pond_id, notes: form.notes,
      });
      setRec((r) => ({ ...r, ...data }));
      setEditing(false);
    } catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
    finally { setSaving(false); }
  };

  const remove = async () => {
    if (!window.confirm("Delete this record permanently?")) return;
    try { await api.delete(`/records/${id}`); nav("/records"); } catch (e) { setError(formatApiErrorDetail(e.response?.data?.detail)); }
  };

  if (loading) return <div className="p-12 text-center"><Loader2 className="animate-spin inline" size={20} /></div>;
  if (!rec) return <div className="p-12 text-center" style={{ color: "var(--text-2)" }}>Record not found.</div>;

  const mapsUrl = `https://www.openstreetmap.org/?mlat=${rec.gps.latitude}&mlon=${rec.gps.longitude}#map=17/${rec.gps.latitude}/${rec.gps.longitude}`;

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <Link to="/records" className="btn btn-ghost px-2 py-1" data-testid="back-btn"><ArrowLeft size={14} /> Back</Link>
        {isManager && (
          <div className="flex gap-2">
            {!editing ? (
              <button onClick={() => setEditing(true)} className="btn btn-secondary" data-testid="edit-record"><Edit3 size={14} /> Edit</button>
            ) : (
              <button onClick={save} disabled={saving} className="btn btn-primary" data-testid="save-record">
                {saving ? <Loader2 className="animate-spin" size={14} /> : <Save size={14} />} Save
              </button>
            )}
            <button onClick={remove} className="btn btn-danger" data-testid="delete-record"><Trash2 size={14} /> Delete</button>
          </div>
        )}
      </div>

      <div className="overline">Record · {rec.id.slice(0, 8)}</div>
      <h1 className="font-display font-black text-4xl tracking-tight mt-1 mb-6">
        <span style={{ color: "var(--primary)" }}>{rec.weight_kg.toFixed(2)}</span> <span style={{ color: "var(--text-mute)" }} className="text-2xl">kg</span>
      </h1>

      {error && <div className="text-sm font-mono px-3 py-2 mb-4" style={{ color: "var(--error)", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }}>{error}</div>}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="surface p-4">
          <div className="overline mb-3">Audit Photo</div>
          <div className="aspect-[4/3] w-full overflow-hidden" style={{ background: "var(--bg)", border: "1px solid var(--border)" }}>
            {rec.photo_base64 ? (
              <img src={`data:image/jpeg;base64,${rec.photo_base64}`} alt="audit" className="w-full h-full object-cover" data-testid="audit-photo" />
            ) : (
              <div className="grid place-items-center h-full text-xs font-mono" style={{ color: "var(--text-mute)" }}>NO IMAGE</div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="surface p-5">
            <div className="overline mb-3">Verified Data</div>
            <Field label="Weight (kg)">
              {editing ? (
                <input type="number" step="0.01" className="input font-mono" value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: e.target.value })} data-testid="edit-weight" />
              ) : <span className="font-mono">{rec.weight_kg.toFixed(2)}</span>}
            </Field>
            <Field label="Species">
              {editing ? (
                <select className="input" value={form.species} onChange={(e) => setForm({ ...form, species: e.target.value })} data-testid="edit-species">
                  <option>Vannamei</option><option>Monodon</option><option>Indicus</option><option>Other</option>
                </select>
              ) : <span>{rec.species || "—"}</span>}
            </Field>
            <Field label="Pond ID">
              {editing ? (
                <input className="input font-mono" value={form.pond_id} onChange={(e) => setForm({ ...form, pond_id: e.target.value })} data-testid="edit-pond" />
              ) : <span className="font-mono">{rec.pond_id || "—"}</span>}
            </Field>
            <Field label="Notes">
              {editing ? (
                <textarea rows={3} className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} data-testid="edit-notes" />
              ) : <span style={{ color: "var(--text-2)" }}>{rec.notes || "—"}</span>}
            </Field>
          </div>

          <div className="surface p-5">
            <div className="overline mb-3">Geo &amp; Audit Trail</div>
            <Field label="Captured by"><span>{rec.agent_name} <span className="text-xs" style={{ color: "var(--text-mute)" }}>({rec.agent_email})</span></span></Field>
            <Field label="Captured at"><span className="font-mono text-sm">{new Date(rec.created_at).toLocaleString()}</span></Field>
            {rec.updated_at && <Field label="Last edited"><span className="font-mono text-sm">{new Date(rec.updated_at).toLocaleString()}</span></Field>}
            <Field label="GPS">
              <a href={mapsUrl} target="_blank" rel="noreferrer" className="font-mono text-sm inline-flex items-center gap-1" style={{ color: "var(--primary)" }} data-testid="gps-link">
                {rec.gps.latitude.toFixed(6)}, {rec.gps.longitude.toFixed(6)} <ExternalLink size={12} />
              </a>
              <div className="text-xs mt-1" style={{ color: "var(--text-mute)" }}>± {Math.round(rec.gps.accuracy || 0)} m</div>
            </Field>
          </div>

          {rec.raw_ocr_text && (
            <div className="surface p-5">
              <div className="overline mb-3">Raw OCR</div>
              <pre className="font-mono text-xs whitespace-pre-wrap" style={{ color: "var(--text-2)" }}>{rec.raw_ocr_text}</pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 py-2 border-b last:border-0" style={{ borderColor: "var(--border)" }}>
      <div className="overline pt-1" style={{ fontSize: "0.6rem" }}>{label}</div>
      <div>{children}</div>
    </div>
  );
}
