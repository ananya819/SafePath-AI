import { useState, useRef } from 'react';
import { Camera, Upload, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { authHeaders } from '../lib/api';   // NEW

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

export default function Report() {
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [type, setType] = useState('');
  const [severity, setSeverity] = useState('');
  const [description, setDescription] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const getLocation = (): Promise<{ latitude: string; longitude: string }> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ latitude: '0', longitude: '0' });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({
          latitude: String(pos.coords.latitude),
          longitude: String(pos.coords.longitude),
        }),
        () => resolve({ latitude: '0', longitude: '0' })
      );
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { latitude, longitude } = await getLocation();

      const formData = new FormData();
      formData.append('type', type);
      formData.append('severity', severity);
      formData.append('latitude', latitude);
      formData.append('longitude', longitude);
      formData.append('description', description);
      if (imageFile) formData.append('image', imageFile);

      const res = await fetch(`${API_BASE}/report`, {
        method: 'POST',
        headers: authHeaders(),   // NEW
        body: formData,
      });

      if (!res.ok) throw new Error('Failed to submit report');

      setSubmitted(true);
      setType('');
      setSeverity('');
      setDescription('');
      setImageFile(null);
      setImagePreview(null);
      if (fileInputRef.current) fileInputRef.current.value = '';

      setTimeout(() => setSubmitted(false), 3000);
    } catch (err) {
      setError('Could not submit report. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-100 flex items-center gap-3">
          <AlertTriangle className="w-8 h-8 text-amber-500" />
          Report a Hazard
        </h1>
        <p className="text-slate-400 mt-2">Help the community by reporting road hazards, poor lighting, or accidents.</p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 md:p-8">
        {submitted ? (
          <div className="flex flex-col items-center justify-center py-12 text-center animate-in fade-in zoom-in duration-300">
            <CheckCircle2 className="w-16 h-16 text-green-500 mb-4" />
            <h2 className="text-2xl font-bold text-slate-100 mb-2">Report Submitted!</h2>
            <p className="text-slate-400">Thank you for keeping our roads safe. Your report is being verified.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="bg-red-950/50 border border-red-800 text-red-300 text-sm rounded-xl p-3">
                {error}
              </div>
            )}

            {/* Image Upload */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Photo Evidence</label>
              <label
                htmlFor="hazard-image"
                className="border-2 border-dashed border-slate-700 hover:border-blue-500 transition-colors rounded-xl p-8 flex flex-col items-center justify-center cursor-pointer bg-slate-950/50"
              >
                {imagePreview ? (
                  <img src={imagePreview} alt="Preview" className="max-h-40 rounded-lg mb-2" />
                ) : (
                  <div className="flex gap-4 mb-4">
                    <div className="p-3 bg-slate-800 rounded-full text-slate-400">
                      <Camera className="w-6 h-6" />
                    </div>
                    <div className="p-3 bg-slate-800 rounded-full text-slate-400">
                      <Upload className="w-6 h-6" />
                    </div>
                  </div>
                )}
                <p className="text-slate-300 font-medium">
                  {imagePreview ? 'Change photo' : 'Take a photo or upload'}
                </p>
                <p className="text-slate-500 text-sm mt-1">JPEG, PNG up to 10MB</p>
              </label>
              <input
                id="hazard-image"
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageSelect}
                className="hidden"
              />
            </div>

            {/* Hazard Type */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Hazard Type</label>
              <select
                required
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              >
                <option value="">Select type...</option>
                <option value="pothole">Pothole</option>
                <option value="lighting">Poor Lighting</option>
                <option value="accident">Accident / Collision</option>
                <option value="water">Water Logging</option>
                <option value="debris">Debris on Road</option>
                <option value="other">Other</option>
              </select>
            </div>

            {/* Severity */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Severity Level</label>
              <div className="grid grid-cols-3 gap-3">
                {['Low', 'Medium', 'High'].map((level) => (
                  <label
                    key={level}
                    className={`relative flex items-center justify-center p-3 border rounded-xl cursor-pointer hover:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500 bg-slate-950 ${
                      severity === level ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-800'
                    }`}
                  >
                    <input
                      type="radio"
                      name="severity"
                      value={level}
                      checked={severity === level}
                      onChange={(e) => setSeverity(e.target.value)}
                      className="sr-only"
                      required
                    />
                    <span className="text-slate-300 font-medium">{level}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Description (Optional)</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 placeholder:text-slate-600"
                placeholder="Add any additional details..."
              ></textarea>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-4 rounded-xl transition-colors shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-5 h-5 animate-spin" />}
              {loading ? 'Submitting...' : 'Submit Report'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}