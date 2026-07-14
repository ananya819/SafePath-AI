import { useEffect, useRef, useState } from 'react';
import { User, Settings, LogOut, Award, Shield, Loader2, Camera } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getMyStats } from '../lib/api';

interface Stats {
  total_reports: number;
  reports_verified: number;
  points: number;
}

const RANK_TIERS = [
  { threshold: 0, label: 'New Contributor' },
  { threshold: 50, label: 'Bronze Contributor' },
  { threshold: 200, label: 'Silver Contributor' },
  { threshold: 500, label: 'Gold Contributor' },
];

function rankFromPoints(points: number) {
  if (points >= 500) return 'Gold Contributor';
  if (points >= 200) return 'Silver Contributor';
  if (points >= 50) return 'Bronze Contributor';
  return 'New Contributor';
}

function rankProgress(points: number) {
  const currentIndex = RANK_TIERS.reduce(
    (acc, tier, i) => (points >= tier.threshold ? i : acc),
    0
  );
  const current = RANK_TIERS[currentIndex];
  const next = RANK_TIERS[currentIndex + 1];

  if (!next) {
    return { percent: 100, current: current.label, next: null, pointsToNext: 0 };
  }

  const span = next.threshold - current.threshold;
  const progressed = points - current.threshold;
  const percent = Math.min(100, Math.round((progressed / span) * 100));

  return { percent, current: current.label, next: next.label, pointsToNext: next.threshold - points };
}

export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getMyStats()
      .then(setStats)
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, []);

  const handleSignOut = () => {
    logout();
    navigate('/login');
  };

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAvatarError(null);

    if (!file.type.startsWith('image/')) {
      setAvatarError('Please select an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Image must be under 5MB.');
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setAvatarUrl(previewUrl);

    // TODO: wire this up to your backend, e.g.:
    // const formData = new FormData();
    // formData.append('avatar', file);
    // await updateProfilePicture(formData);
    // For now this only updates the preview locally in this session.
  };

  if (!user) return null;

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto py-16 flex items-center justify-center gap-2 text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin" />
        Loading profile...
      </div>
    );
  }

  const progress = rankProgress(stats?.points ?? 0);
  const circumference = 2 * Math.PI * 42;
  const dashOffset = circumference - (progress.percent / 100) * circumference;

  return (
    <div className="max-w-3xl mx-auto py-8">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-3xl font-bold text-slate-100 flex items-center gap-3">
          <User className="w-8 h-8 text-blue-500" />
          Profile
        </h1>
        <button className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition-colors">
          <Settings className="w-6 h-6" />
        </button>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 mb-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 rounded-full blur-3xl"></div>

        <div className="flex flex-col md:flex-row items-center gap-6 relative z-10">
          <div className="relative shrink-0 group">
            <button
              onClick={handleAvatarClick}
              className="w-24 h-24 rounded-full border-4 border-slate-800 overflow-hidden bg-slate-800 flex items-center justify-center text-3xl font-bold text-slate-400 relative"
              title="Change profile picture"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                user.name?.[0]?.toUpperCase() || '?'
              )}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-6 h-6 text-white" />
              </div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarChange}
              className="hidden"
            />
          </div>

          <div className="text-center md:text-left flex-1">
            <h2 className="text-2xl font-bold text-slate-100">{user.name}</h2>
            <p className="text-slate-400">{user.email}</p>
            <p className="text-sm text-slate-500 mt-1">
              Member since {user.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}
            </p>
            {avatarError && (
              <p className="text-sm text-red-400 mt-1">{avatarError}</p>
            )}
          </div>

          <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex items-center gap-4">
            <div className="w-12 h-12 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-500 shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-slate-400 font-medium">Community Rank</p>
              <p className="text-xl font-bold text-amber-400">{rankFromPoints(stats?.points ?? 0)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Rank Progress Visual */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 mb-8 flex items-center gap-6">
        <div className="relative w-28 h-28 shrink-0">
          <svg className="w-28 h-28 -rotate-90" viewBox="0 0 96 96">
            <circle
              cx="48"
              cy="48"
              r="42"
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              className="text-slate-800"
            />
            <circle
              cx="48"
              cy="48"
              r="42"
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="text-amber-400 transition-all duration-700 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-xl font-bold text-slate-100">{progress.percent}%</span>
          </div>
        </div>
        <div>
          <p className="text-sm text-slate-400 font-medium">Rank Progress</p>
          <p className="text-lg font-bold text-slate-100">{progress.current}</p>
          {progress.next ? (
            <p className="text-sm text-slate-500 mt-1">
              {progress.pointsToNext} points to reach {progress.next}
            </p>
          ) : (
            <p className="text-sm text-slate-500 mt-1">Highest rank achieved 🎉</p>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6 mb-8">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h3 className="font-bold text-slate-200 mb-4 flex items-center gap-2">
            <Shield className="w-5 h-5 text-blue-500" /> Account Settings
          </h3>
          <div className="space-y-2">
            {['Privacy & Security', 'Notification Preferences', 'Connected Devices'].map(item => (
              <button key={item} className="w-full text-left p-3 text-slate-300 hover:bg-slate-800 rounded-xl transition-colors">
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h3 className="font-bold text-slate-200 mb-4">Impact Summary</h3>
          <div className="space-y-4">
             <div className="flex justify-between items-center pb-4 border-b border-slate-800">
               <span className="text-slate-400">Total Reports</span>
               <span className="font-bold text-slate-200">{stats?.total_reports ?? 0}</span>
             </div>
             <div className="flex justify-between items-center pb-4 border-b border-slate-800">
               <span className="text-slate-400">Reports Verified</span>
               <span className="font-bold text-emerald-400">{stats?.reports_verified ?? 0}</span>
             </div>
             <div className="flex justify-between items-center">
               <span className="text-slate-400">Points Earned</span>
               <span className="font-bold text-amber-400">{stats?.points ?? 0}</span>
             </div>
          </div>
        </div>
      </div>

      <button
        onClick={handleSignOut}
        className="w-full py-4 text-red-400 hover:text-red-300 hover:bg-red-400/10 rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
      >
        <LogOut className="w-5 h-5" /> Sign Out
      </button>
    </div>
  );
}