import React, { useEffect, useRef, useState } from "react";
import { Camera, MapPin, Loader2, ScanLine, Save, RotateCcw, AlertTriangle, CheckCircle2 } from "lucide-react";
import { api, formatApiErrorDetail } from "@/lib/api";
import { useNavigate, useSearchParams } from "react-router-dom";

const SHRIMP = "https://images.pexels.com/photos/17091518/pexels-photo-17091518.jpeg";

function fileToBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

export default function Capture() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const fileRef = useRef(null);
  const [photo, setPhoto] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrText, setOcrText] = useState("");
  const [weight, setWeight] = useState("");
  const [pond, setPond] = useState("");
  const [species, setSpecies] = useState("Vannamei");
  const [notes, setNotes] = useState("");
  const [gps, setGps] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState("");

  const [allocations, setAllocations] = useState([]);
  const [allocId, setAllocId] = useState(params.get("allocation") || "");

  useEffect(() => { captureGps(); }, []);
  useEffect(() => {
    api.get("/allocations").then(({ data }) => {
      setAllocations(data.filter((a) => a.status !== "completed"));
    }).catch(() => {});
  }, []);

  const captureGps = () => {
    if (!navigator.geolocation) { setGpsError("Geolocation not supported by browser"); return; }
    setGpsLoading(true); setGpsError("");
    navigator.geolocation.getCurrentPosition(
      (p) => { setGps({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }); setGpsLoading(false); },
      (e) => { setGpsError(e.message || "GPS denied"); setGpsLoading(false); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const onPick = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(""); setSuccess("");
    const b64 = await fileToBase64(f);
    setPhoto(b64);
    runOcr(b64);
  };

  const runOcr = async (b64) => {
    setOcrLoading(true); setOcrText(""); setWeight(""); setError("");
    try {
      const { data } = await api.post("/ocr/extract", { image_base64: b64 });
      setOcrText(data.full_text || "");
      if (data.detected_weight !== null && data.detected_weight !== undefined) setWeight(String(data.detected_weight));
    } catch (err) {
      setError("OCR unavailable — enter weight manually. " + (formatApiErrorDetail(err.response?.data?.detail) || ""));
    } finally { setOcrLoading(false); }
  };

  const reset = () => {
    setPhoto(""); setOcrText(""); setWeight(""); setPond(""); setNotes(""); setError(""); setSuccess("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async () => {
    setError(""); setSuccess("");
    if (!photo) return setError("Capture a photo first");
    if (!weight || isNaN(parseFloat(weight))) return setError("Enter a valid weight");
    if (!gps) return setError("GPS coordinates not captured");
    setSaving(true);
    try {
      const payload = {
        weight_kg: parseFloat(weight), raw_ocr_text: ocrText, photo_base64: photo,
        gps, species, pond_id: pond, notes,
      };
      if (allocId) payload.allocation_id = allocId;
      await api.post("/records", payload);
      setSuccess("Record submitted and locked.");
      setTimeout(() => nav("/records"), 800);
    } catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
    finally { setSaving(false); }
  };

  const selectedAlloc = allocations.find((a) => a.id === allocId);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex items-end justify-between mb-6 sm:mb-8 gap-6 flex-wrap">
        <div>
          <div className="overline">Step · Capture &amp; Verify</div>
          <h1 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2">Scale Capture</h1>
          <p className="text-[color:var(--text-2)] mt-1 max-w-xl text-sm">Photograph the digital scale display. The system will OCR, geo-stamp, and lock the record to the selected allocation.</p>
        </div>
        <button onClick={reset} className="btn btn-secondary" data-testid="capture-reset"><RotateCcw size={16} /> Reset</button>
      </div>

      {allocations.length > 0 && (
        <div className="surface p-4 mb-5" data-testid="alloc-picker">
          <div className="overline mb-2">Allocation</div>
          <select className="input" value={allocId} onChange={(e) => setAllocId(e.target.value)} data-testid="alloc-select">
            <option value="">— None (free capture) —</option>
            {allocations.map((a) => (
              <option key={a.id} value={a.id}>
                [{a.status}] {a.lot_label || "LOT"} · {a.farm_name} / {a.pond_name}
              </option>
            ))}
          </select>
          {selectedAlloc && (
            <div className="text-xs font-mono mt-2" style={{ color: "var(--text-mute)" }}>
              Status: <span style={{ color: "var(--info)" }}>{selectedAlloc.status}</span> · Farm: {selectedAlloc.farm_name} · Pond: {selectedAlloc.pond_name}
            </div>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="surface p-4 sm:p-6">
          <div className="overline mb-3">01 · Photo</div>
          <div className="aspect-[4/3] w-full grid place-items-center relative overflow-hidden" style={{ background: "var(--bg)", border: "1px dashed var(--border)" }} data-testid="photo-preview">
            {photo ? (
              <img src={photo} alt="scale" className="absolute inset-0 w-full h-full object-cover" />
            ) : (
              <div className="text-center p-6 sm:p-8">
                <img src={SHRIMP} alt="" className="w-20 h-20 sm:w-24 sm:h-24 object-cover mx-auto mb-3 grayscale opacity-70" />
                <div className="overline mb-2">No photo yet</div>
                <p className="text-sm" style={{ color: "var(--text-2)" }}>Point camera squarely at the digital readout.</p>
              </div>
            )}
            {ocrLoading && (
              <div className="absolute inset-0 grid place-items-center" style={{ background: "rgba(2,11,20,0.7)" }}>
                <div className="surface px-4 py-2 flex items-center gap-2"><ScanLine size={16} className="animate-pulse" style={{ color: "var(--primary)" }} /><span className="font-mono text-xs">SCANNING SCALE…</span></div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
            <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={onPick} className="hidden" data-testid="photo-input" />
            <button onClick={() => fileRef.current?.click()} className="btn btn-primary justify-center" data-testid="photo-pick">
              <Camera size={16} /> Take / Choose Photo
            </button>
            <button onClick={() => photo && runOcr(photo)} disabled={!photo || ocrLoading} className="btn btn-secondary justify-center" data-testid="rerun-ocr">
              {ocrLoading ? <Loader2 size={16} className="animate-spin" /> : <ScanLine size={16} />} Re-run OCR
            </button>
          </div>

          <div className="mt-5 pt-5 border-t" style={{ borderColor: "var(--border)" }}>
            <div className="overline mb-2">OCR Output</div>
            <pre className="font-mono text-xs whitespace-pre-wrap break-words p-3" style={{ background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text-2)", minHeight: "60px" }} data-testid="ocr-text">{ocrText || "—"}</pre>
          </div>
        </div>

        <div className="surface p-4 sm:p-6 flex flex-col gap-5">
          <div>
            <div className="overline mb-3">02 · Weight (kg)</div>
            <input type="number" step="0.01" value={weight} onChange={(e) => setWeight(e.target.value)} className="input font-mono text-2xl" placeholder="0.00" data-testid="weight-input" />
            <p className="text-xs mt-2" style={{ color: "var(--text-mute)" }}>Auto-filled from OCR. Correct if mis-read.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="overline mb-2">Species</div>
              <select className="input" value={species} onChange={(e) => setSpecies(e.target.value)} data-testid="species-input">
                <option>Vannamei</option><option>Monodon</option><option>Indicus</option><option>Other</option>
              </select>
            </div>
            <div>
              <div className="overline mb-2">Pond Tag (legacy)</div>
              <input className="input font-mono" value={pond} onChange={(e) => setPond(e.target.value)} placeholder="P-12" data-testid="pond-input" />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="overline">03 · GPS</div>
              <button className="btn btn-ghost px-2 py-1 text-xs" onClick={captureGps} data-testid="gps-refresh"><MapPin size={12} /> Re-capture</button>
            </div>
            <div className="surface-2 p-3 font-mono text-xs flex items-center gap-3 flex-wrap" data-testid="gps-display">
              {gpsLoading ? (<><Loader2 size={14} className="animate-spin" /> Acquiring satellites…</>) :
                gps ? (<><CheckCircle2 size={14} style={{ color: "var(--success)" }} /><span>{gps.latitude.toFixed(6)}, {gps.longitude.toFixed(6)}</span><span style={{ color: "var(--text-mute)" }}>± {Math.round(gps.accuracy)} m</span></>) :
                (<><AlertTriangle size={14} style={{ color: "var(--warn)" }} /> {gpsError || "GPS unavailable"}</>)}
            </div>
          </div>
          <div>
            <div className="overline mb-2">Notes</div>
            <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes…" data-testid="notes-input" />
          </div>
          {error && <div className="text-sm font-mono px-3 py-2" style={{ color: "var(--error)", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }} data-testid="capture-error">{error}</div>}
          {success && <div className="text-sm font-mono px-3 py-2" style={{ color: "var(--success)", background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.3)" }} data-testid="capture-success">{success}</div>}
          <button onClick={submit} disabled={saving} className="btn btn-primary justify-center mt-auto" data-testid="capture-submit">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? "Locking record…" : "Lock & Submit Record"}
          </button>
        </div>
      </div>
    </div>
  );
}
