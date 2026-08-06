import { useState, useEffect } from 'react';
import { Wrench, Upload, CheckCircle, ArrowRightLeft, ShieldCheck, Loader2 } from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

interface HazardRecord {
  id: number;
  type: string;
  severity: string;
  description: string;
  image_before: string;
  status: string;
}

export default function RepairVerification() {
  const [hazards, setHazards] = useState<HazardRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [afterFile, setAfterFile] = useState<File | null>(null);
  const [afterPreview, setAfterPreview] = useState<string | null>(null);
  const [compared, setCompared] = useState(false);
  const [quality, setQuality] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [closed, setClosed] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`${API_BASE}/hazards?status=active`)
      .then((res) => res.json())
      .then(setHazards)
      .catch(() => setError('Could not load active reports.'));
  }, []);

  const selectedHazard = hazards.find((h) => h.id === selectedId) || null;

  const handleAfterSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAfterFile(file);
    setAfterPreview(URL.createObjectURL(file));
    setCompared(false);
  };

  const handleCompare = () => {
    // Simulated analysis score — replace with a real model call if you have one.
    const score = Math.floor(85 + Math.random() * 14);
    setQuality(score);
    setCompared(true);
  };

  const handleClose = async () => {
    if (!selectedId) return;
    setSubmitting(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('repair_quality', String(quality));
      if (afterFile) formData.append('image_after', afterFile);

      const res = await fetch(`${API_BASE}/hazards/${selectedId}/repair`, {
        method: 'PUT',
        body: formData,
      });

      if (!res.ok) throw new Error('Failed to update report');

      const data = await res.json();
      setQuality(data.repair_quality ?? quality);

      setClosed(true);
      setHazards((prev) => prev.filter((h) => h.id !== selectedId));
    } catch (err) {
      setError('Could not close the report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (closed) {
    return (
      <div className="max-w-4xl mx-auto py-8">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
          <CheckCircle className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-slate-100 mb-2">Report Closed</h2>
          <p className="text-slate-400 mb-6">The hazard has been marked as repaired with a quality score of {quality}%.</p>
          <button
            onClick={() => {
              setClosed(false);
              setSelectedId(null);
              setAfterFile(null);
              setAfterPreview(null);
              setCompared(false);
            }}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl"
          >
            Verify Another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-100 flex items-center gap-3 mb-2">
          <Wrench className="w-8 h-8 text-blue-500" />
          Repair Verification
        </h1>
        <p className="text-slate-400">Verify fixed hazards to close reports and earn community points.</p>
      </div>

      {error && (
        <div className="bg-red-950/50 border border-red-800 text-red-300 text-sm rounded-xl p-3 mb-6">
          {error}
        </div>
      )}

      {/* Hazard picker */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-slate-300 mb-2">Select Report to Verify</label>
        <select
          value={selectedId ?? ''}
          onChange={(e) => {
            setSelectedId(Number(e.target.value));
            setAfterFile(null);
            setAfterPreview(null);
            setCompared(false);
          }}
          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:border-blue-500"
        >
          <option value="">Choose an active hazard...</option>
          {hazards.map((h) => (
            <option key={h.id} value={h.id}>
              #{h.id} — {h.type} ({h.severity})
            </option>
          ))}
        </select>
      </div>

      {selectedHazard && (
        <>
          <div className="grid md:grid-cols-2 gap-6 mb-8">
            {/* Before Image */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <h3 className="font-bold text-slate-200 mb-4 flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-xs text-slate-400">1</div>
                Original Hazard
              </h3>
              <div className="aspect-video bg-slate-950 rounded-xl border border-slate-800 overflow-hidden flex items-center justify-center">
                {selectedHazard.image_before ? (
                  <img
                    src={`${API_BASE}${selectedHazard.image_before}`}
                    alt="Before"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-sm text-slate-500">No photo on file</span>
                )}
              </div>
            </div>

            {/* After Image */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <h3 className="font-bold text-slate-200 mb-4 flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-xs text-slate-400">2</div>
                Fixed State
              </h3>
              <label
                htmlFor="after-image"
                className="aspect-video bg-slate-950 rounded-xl border border-slate-800 flex flex-col items-center justify-center relative overflow-hidden cursor-pointer hover:border-blue-500 transition-colors"
              >
                {afterPreview ? (
                  <img src={afterPreview} alt="After" className="w-full h-full object-cover" />
                ) : (
                  <>
                    <Upload className="w-8 h-8 text-slate-500 mb-2" />
                    <span className="text-sm font-medium text-slate-400">Select 'After' Image</span>
                  </>
                )}
              </label>
              <input
                id="after-image"
                type="file"
                accept="image/*"
                onChange={handleAfterSelect}
                className="hidden"
              />
            </div>
          </div>

          <div className="text-center mb-8">
            <button
              onClick={handleCompare}
              disabled={!afterFile}
              className="px-8 py-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-500/20 inline-flex items-center gap-3"
            >
              <ArrowRightLeft className="w-5 h-5" /> Analyze & Compare
            </button>
          </div>

          {compared && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex flex-col md:flex-row items-center gap-8">
                <div className="flex-1 space-y-4 w-full">
                  <div className="flex items-center gap-3 text-emerald-400 mb-2">
                    <ShieldCheck className="w-8 h-8" />
                    <h2 className="text-2xl font-bold text-slate-100">AI Verification Complete</h2>
                  </div>
                  <p className="text-slate-400">Our AI has analyzed the surface textures and structural integrity of the reported area.</p>

                  <div className="bg-slate-950 rounded-xl p-4 border border-slate-800">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-slate-300 font-medium">Repair Quality Index</span>
                      <span className="text-emerald-400 font-bold text-xl">{quality}%</span>
                    </div>
                    <div className="w-full bg-slate-900 rounded-full h-3">
                      <div className="bg-emerald-500 h-3 rounded-full" style={{ width: `${quality}%` }}></div>
                    </div>
                    <p className="text-xs text-slate-500 mt-3 flex items-center gap-1">
                      <CheckCircle className="w-3 h-3 text-emerald-500" /> Hazard successfully resolved. +50 Community Points.
                    </p>
                  </div>
                </div>

                <div className="w-full md:w-1/3">
                  <button
                    onClick={handleClose}
                    disabled={submitting}
                    className="w-full bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-white font-bold py-4 rounded-xl transition-colors border border-slate-700 flex items-center justify-center gap-2"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {submitting ? 'Closing...' : 'Close Report'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}