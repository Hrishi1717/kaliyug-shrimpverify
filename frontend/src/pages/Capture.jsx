import React, { useEffect, useRef, useState } from "react";
import { Camera, MapPin, Loader2, ScanLine, Save, RotateCcw, AlertTriangle, CheckCircle2, Eye, X, Target } from "lucide-react";
import { api, formatApiErrorDetail } from "@/lib/api";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

const SHRIMP = "https://images.pexels.com/photos/17091518/pexels-photo-17091518.jpeg";

function fileToBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

const fmt3 = (v) => {
  if (v === "" || v === null || v === undefined) return "";
  const n = parseFloat(v);
  if (Number.isNaN(n)) return "";
  return n.toFixed(3);
};

export default function Capture() {
  const nav = useNavigate();
  const { user } = useAuth();
  const isGrader = user?.role === "field_agent";
  const [params] = useSearchParams();
  const fileRef = useRef(null);
  const [photo, setPhoto] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [numericText, setNumericText] = useState("");
  const [ocrWeight, setOcrWeight] = useState("");      // read-only: what OCR read
  const [manualWeight, setManualWeight] = useState(""); // editable: what grader confirms
  const [pond, setPond] = useState("");
  const [species, setSpecies] = useState("Vannamei");
  const [notes, setNotes] = useState("");
  const [gps, setGps] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [completeAfter, setCompleteAfter] = useState(false);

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
    setOcrLoading(true); setNumericText(""); setOcrWeight(""); setManualWeight(""); setError("");
    try {
      const { data } = await api.post("/ocr/extract", { image_base64: b64 });
      setNumericText(data.numeric_text || (data.candidates || []).join("\n"));
      if (data.detected_weight !== null && data.detected_weight !== undefined) {
        const v = fmt3(data.detected_weight);
        setOcrWeight(v);
        setManualWeight(v);
      }
    } catch (err) {
      setError("OCR unavailable — enter weight manually. " + (formatApiErrorDetail(err.response?.data?.detail) || ""));
    } finally { setOcrLoading(false); }
  };

  const reset = () => {
    setPhoto(""); setNumericText(""); setOcrWeight(""); setManualWeight(""); setPond(""); setNotes(""); setError(""); setSuccess(""); setCompleteAfter(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const validateBeforePreview = () => {
    setError("");
    if (!photo) return setError("Capture a photo first") || false;
    if (!manualWeight || isNaN(parseFloat(manualWeight))) return setError("Enter / confirm a valid weight") || false;
    if (!gps) return setError("GPS coordinates not captured") || false;
    setShowPreview(true);
    return true;
  };

  const submit = async () => {
    setError(""); setSuccess(""); setSaving(true);
    try {
      const payload = {
        weight_kg: parseFloat(parseFloat(manualWeight).toFixed(3)),
        raw_ocr_text: numericText, photo_base64: photo,
        gps, species, pond_id: isGrader && allocId ? "" : pond, notes,
      };
      if (allocId) payload.allocation_id = allocId;
      await api.post("/records", payload);
      if (completeAfter && allocId) {
        try { await api.post(`/allocations/${allocId}/complete`); } catch {}
      }
      setSuccess("Record submitted and locked.");
      setShowPreview(false);
      setTimeout(() => nav(isGrader ? "/tasks" : "/records"), 700);
    } catch (err) { setError(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
    finally { setSaving(false); }
  };

  const selectedAlloc = allocations.find((a) => a.id === allocId);
  const allocLocked = isGrader && !!selectedAlloc;
  const expected = selectedAlloc?.expected_weight_kg;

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
                {a.expected_weight_kg ? ` · ~${a.expected_weight_kg}kg` : ""}
              </option>
            ))}
          </select>
          {selectedAlloc && (
            <div className="mt-3 grid sm:grid-cols-2 gap-2 text-xs font-mono" data-testid="alloc-info">
              <div style={{ color: "var(--text-2)" }}>
                <span className="overline" style={{ fontSize: "0.55rem" }}>Status</span>{" "}
                <span style={{ color: "var(--info)" }}>{selectedAlloc.status}</span>
              </div>
              <div style={{ color: "var(--text-2)" }}>
                <span className="overline" style={{ fontSize: "0.55rem" }}>Pond</span> {selectedAlloc.farm_name} / {selectedAlloc.pond_name}
              </div>
              {expected != null && (
                <div className="sm:col-span-2 px-3 py-2 flex items-center gap-2" style={{ background: "rgba(255,122,69,0.08)", border: "1px solid rgba(255,122,69,0.4)" }} data-testid="expected-weight">
                  <Target size={14} style={{ color: "var(--primary)" }} />
                  <span className="overline" style={{ fontSize: "0.55rem" }}>PM Approx Weight</span>
                  <span className="font-mono font-bold" style={{ color: "var(--primary)" }}>{Number(expected).toFixed(3)} kg</span>
                </div>
              )}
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
            <div className="overline mb-2">Numbers detected</div>
            <pre className="font-mono text-xs whitespace-pre-wrap break-words p-3" style={{ background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text-2)", minHeight: "60px" }} data-testid="ocr-text">
              {numericText || "—"}
            </pre>
          </div>
        </div>

        <div className="surface p-4 sm:p-6 flex flex-col gap-5">
          <div>
            <div className="overline mb-3">02 · Weight (kg, 3 decimals)</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="overline mb-2" style={{ fontSize: "0.55rem", color: "var(--text-mute)" }}>OCR Value</div>
                <input
                  type="text"
                  readOnly
                  value={ocrWeight ? fmt3(ocrWeight) : ""}
                  placeholder="—"
                  className="input font-mono text-xl"
                  style={{ background: "var(--bg)", color: "var(--text-2)", cursor: "not-allowed" }}
                  data-testid="ocr-weight-input"
                />
              </div>
              <div>
                <div className="overline mb-2" style={{ fontSize: "0.55rem" }}>Manual Value</div>
                <input
                  type="number"
                  step="0.001"
                  inputMode="decimal"
                  value={manualWeight}
                  onChange={(e) => setManualWeight(e.target.value)}
                  className="input font-mono text-xl"
                  placeholder="0.000"
                  data-testid="manual-weight-input"
                />
              </div>
            </div>
            <p className="text-xs mt-2" style={{ color: "var(--text-mute)" }}>OCR is locked. Verify against the scale and adjust the manual value if needed.</p>
          </div>

          <div>
            <div className="overline mb-2">Species (Type of prawn)</div>
            <select className="input" value={species} onChange={(e) => setSpecies(e.target.value)} data-testid="species-input">
              <option>Vannamei</option><option>Monodon</option><option>Indicus</option><option>Other</option>
            </select>
          </div>

          {!allocLocked && (
            <div>
              <div className="overline mb-2">Pond Tag (legacy — only if no allocation)</div>
              <input className="input font-mono" value={pond} onChange={(e) => setPond(e.target.value)} placeholder="P-12" data-testid="pond-input" />
            </div>
          )}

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
            <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes…" data-testid="notes-input" />
          </div>

          {allocId && (
            <label className="flex items-center gap-2 text-sm" style={{ color: "var(--text-2)" }}>
              <input type="checkbox" checked={completeAfter} onChange={(e) => setCompleteAfter(e.target.checked)} data-testid="complete-after-checkbox" />
              <span>Mark allocation as <b>completed</b> after submission</span>
            </label>
          )}

          {error && <div className="text-sm font-mono px-3 py-2" style={{ color: "var(--error)", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }} data-testid="capture-error">{error}</div>}
          {success && <div className="text-sm font-mono px-3 py-2" style={{ color: "var(--success)", background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.3)" }} data-testid="capture-success">{success}</div>}

          <button onClick={validateBeforePreview} className="btn btn-primary justify-center mt-auto" data-testid="capture-preview">
            <Eye size={16} /> Preview &amp; Confirm
          </button>
        </div>
      </div>

      {showPreview && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4 sm:p-6" style={{ background: "rgba(2,11,20,0.85)", backdropFilter: "blur(8px)" }} data-testid="preview-modal">
          <div className="surface w-full max-w-2xl max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between p-4 border-b" style={{ borderColor: "var(--border)" }}>
              <div>
                <div className="overline">Step · Confirm Submission</div>
                <h3 className="font-display font-black text-xl mt-1">Review &amp; Lock</h3>
              </div>
              <button onClick={() => setShowPreview(false)} className="btn btn-ghost px-2 py-1" data-testid="preview-close"><X size={18} /></button>
            </div>
            <div className="p-4 grid sm:grid-cols-2 gap-4">
              <div>
                <div className="overline mb-2">Photo</div>
                <div className="aspect-[4/3] overflow-hidden" style={{ background: "var(--bg)", border: "1px solid var(--border)" }}>
                  <img src={photo} alt="preview" className="w-full h-full object-cover" />
                </div>
              </div>
              <div className="space-y-2 text-sm">
                {selectedAlloc && (
                  <Row k="Allocation" v={`${selectedAlloc.lot_label || "—"} · ${selectedAlloc.farm_name} / ${selectedAlloc.pond_name}`} />
                )}
                {expected != null && <Row k="PM Approx" v={`${Number(expected).toFixed(3)} kg`} accent />}
                <Row k="OCR Weight" v={ocrWeight ? `${fmt3(ocrWeight)} kg` : "—"} />
                <Row k="Manual Weight" v={`${fmt3(manualWeight)} kg`} accent />
                <Row k="Species" v={species} />
                {!allocLocked && <Row k="Pond Tag" v={pond || "—"} />}
                <Row k="GPS" v={gps ? `${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)} (±${Math.round(gps.accuracy)} m)` : "—"} />
                <Row k="Notes" v={notes || "—"} />
                {allocId && completeAfter && <Row k="Will mark allocation" v="COMPLETED" accent />}
              </div>
            </div>
            <div className="p-4 border-t flex flex-col sm:flex-row gap-2 justify-end" style={{ borderColor: "var(--border)" }}>
              <button onClick={() => setShowPreview(false)} className="btn btn-secondary" data-testid="preview-back">← Back / Edit</button>
              <button onClick={submit} disabled={saving} className="btn btn-primary" data-testid="confirm-submit">
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                {saving ? "Locking record…" : (completeAfter && allocId ? "Confirm, Submit & Complete" : "Confirm & Submit")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ k, v, accent }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-2 py-1 border-b last:border-0" style={{ borderColor: "var(--border)" }}>
      <div className="overline pt-1" style={{ fontSize: "0.55rem" }}>{k}</div>
      <div className={accent ? "font-mono font-bold" : "font-mono"} style={{ color: accent ? "var(--primary)" : "var(--text)" }}>{v}</div>
    </div>
  );
}
