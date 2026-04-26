import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Image as ImageIcon } from "lucide-react";
import { api } from "@/lib/api";

export default function PondDetail() {
  const { pid } = useParams();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/ponds/${pid}/captures`);
        setItems(data);
      } finally { setLoading(false); }
    })();
  }, [pid]);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex items-center justify-between mb-6">
        <Link to="/farms" className="btn btn-ghost px-2 py-1" data-testid="pond-back"><ArrowLeft size={14} /> Farms</Link>
      </div>
      <div className="overline">Pond Lot Gallery</div>
      <h1 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2 mb-6">Captures for this Pond</h1>
      {loading ? (
        <div className="surface p-8 text-center"><Loader2 className="animate-spin inline" size={20} /></div>
      ) : items.length === 0 ? (
        <div className="surface p-10 text-center"><ImageIcon size={28} className="mx-auto mb-2" style={{ color: "var(--text-mute)" }} /><div style={{ color: "var(--text-2)" }}>No captures yet.</div></div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="pond-gallery">
          {items.map((r) => (
            <Link to={`/records/${r.id}`} key={r.id} className="surface overflow-hidden hover:opacity-90 transition-opacity" data-testid={`gallery-${r.id}`}>
              <div className="aspect-[4/3] bg-[var(--bg)] grid place-items-center">
                <ImageIcon size={32} style={{ color: "var(--text-mute)" }} />
              </div>
              <div className="p-3">
                <div className="font-mono font-bold" style={{ color: "var(--primary)" }}>{r.weight_kg.toFixed(2)} kg</div>
                <div className="text-xs font-mono" style={{ color: "var(--text-2)" }}>{r.lot_label || "—"}</div>
                <div className="text-xs font-mono" style={{ color: "var(--text-mute)" }}>{new Date(r.created_at).toLocaleString()}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
