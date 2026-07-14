import { useEffect, useState } from 'react';
import { LayoutDashboard, TrendingUp, AlertTriangle, CheckCircle, Clock, Loader2, ShieldCheck } from 'lucide-react';
import { getHazards, getDashboardStats } from '../lib/api';

function formatType(type) {
  return type
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatStatus(status) {
  return status === 'repaired' ? 'Fixed' : 'Pending';
}

function formatDate(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleDateString();
}

function timeAgo(isoString) {
  if (!isoString) return '';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [allHazards, setAllHazards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const [dashboardStats, hazards] = await Promise.all([
          getDashboardStats(),
          getHazards(),
        ]);
        if (!cancelled) {
          setStats(dashboardStats);
          setAllHazards(hazards);
        }
      } catch (err) {
        if (!cancelled) setError('Could not load dashboard data. Is the backend running?');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto py-16 flex items-center justify-center gap-2 text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin" />
        Loading dashboard...
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-6xl mx-auto py-16 text-center">
        <p className="text-red-400">{error}</p>
      </div>
    );
  }

  const recentReports = allHazards.slice(0, 5);

  const highAlerts = allHazards.filter(h => h.severity === 'High' && h.status === 'active');
  const mediumAlerts = allHazards.filter(h => h.severity === 'Medium' && h.status === 'active');
  const alerts = [...highAlerts.slice(0, 3), ...mediumAlerts.slice(0, 2)];

  // Average repair quality across all repaired hazards that have a score
  const repairedWithScore = allHazards.filter(h => h.status === 'repaired' && h.repair_quality != null);
  const avgQuality = repairedWithScore.length
    ? Math.round(
        repairedWithScore.reduce((sum, h) => sum + h.repair_quality, 0) / repairedWithScore.length
      )
    : null;

  return (
    <div className="max-w-6xl mx-auto py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-100 flex items-center gap-3 mb-2">
          <LayoutDashboard className="w-8 h-8 text-blue-500" />
          Community Dashboard
        </h1>
        <p className="text-slate-400">Overview of local road safety and your contributions.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-slate-400 font-medium">Reports Submitted</h3>
            <div className="w-10 h-10 bg-blue-500/10 rounded-xl flex items-center justify-center text-blue-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black text-slate-100">{stats.total_hazards}</div>
          <p className="text-sm text-slate-500 mt-2">Community total</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-slate-400 font-medium">Hazards Repaired</h3>
            <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-400">
              <CheckCircle className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black text-slate-100">{stats.repaired_hazards}</div>
          <p className="text-sm text-slate-500 mt-2">{stats.active_hazards} still active</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-slate-400 font-medium">Avg Repair Quality</h3>
            <div className="w-10 h-10 bg-teal-500/10 rounded-xl flex items-center justify-center text-teal-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black text-teal-400">
            {avgQuality !== null ? `${avgQuality}%` : '—'}
          </div>
          <p className="text-sm text-slate-500 mt-2">
            {repairedWithScore.length ? `Across ${repairedWithScore.length} verified repairs` : 'No verified repairs yet'}
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-amber-500/10 rounded-full blur-2xl group-hover:bg-amber-500/20 transition-colors"></div>
          <div className="flex items-center justify-between mb-4 relative z-10">
            <h3 className="text-slate-400 font-medium">High Severity</h3>
            <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-500">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black text-amber-400 relative z-10">{stats.severity.high}</div>
          <p className="text-sm text-slate-500 mt-2 relative z-10">
            {stats.severity.medium} medium · {stats.severity.low} low
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        {/* Recent Reports */}
        <div className="md:col-span-2 space-y-4">
          <h2 className="text-xl font-bold text-slate-100">Recent Reports</h2>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            {recentReports.length === 0 ? (
              <p className="p-6 text-slate-500 text-sm">No reports yet. Be the first to report a hazard!</p>
            ) : (
              <div className="divide-y divide-slate-800">
                {recentReports.map(report => {
                  const isFixed = report.status === 'repaired';
                  return (
                    <div key={report.id} className="p-4 hover:bg-slate-800/50 transition-colors flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className={`w-2 h-2 rounded-full ${isFixed ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                        <div>
                          <h4 className="font-medium text-slate-200">{formatType(report.type)}</h4>
                          <p className="text-sm text-slate-500">
                            {report.latitude.toFixed(4)}, {report.longitude.toFixed(4)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          {isFixed && report.repair_quality != null && (
                            <span className="text-xs px-2 py-1 rounded-full font-medium bg-teal-500/10 text-teal-400">
                              {report.repair_quality}% quality
                            </span>
                          )}
                          <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                            isFixed ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
                          }`}>
                            {formatStatus(report.status)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{formatDate(report.created_at)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Alerts Panel */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-slate-100">Area Alerts</h2>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
            {alerts.length === 0 ? (
              <p className="text-slate-500 text-sm">No active alerts right now.</p>
            ) : (
              alerts.map(hazard => {
                const isHigh = hazard.severity === 'High';
                return (
                  <div
                    key={hazard.id}
                    className={`p-3 border rounded-xl flex gap-3 ${
                      isHigh
                        ? 'bg-red-500/10 border-red-500/20'
                        : 'bg-blue-500/10 border-blue-500/20'
                    }`}
                  >
                    {isHigh ? (
                      <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                    ) : (
                      <Clock className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <h4 className={`text-sm font-bold ${isHigh ? 'text-red-400' : 'text-blue-400'}`}>
                        {formatType(hazard.type)} {isHigh ? '— High Severity' : '— Advisory'}
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        {hazard.description || 'No additional details provided.'}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">{timeAgo(hazard.created_at)}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}