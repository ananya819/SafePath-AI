import { LayoutDashboard, TrendingUp, AlertTriangle, CheckCircle, Clock } from 'lucide-react';
import { MOCK_STATS, MOCK_REPORTS } from '../lib/mock-data';

export default function Dashboard() {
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-slate-400 font-medium">Reports Submitted</h3>
            <div className="w-10 h-10 bg-blue-500/10 rounded-xl flex items-center justify-center text-blue-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black text-slate-100">{MOCK_STATS.reportsSubmitted}</div>
          <p className="text-sm text-emerald-400 mt-2 flex items-center gap-1">
            <TrendingUp className="w-4 h-4" /> +2 this week
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-slate-400 font-medium">Hazards Avoided</h3>
            <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-400">
              <CheckCircle className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black text-slate-100">{MOCK_STATS.hazardsAvoided}</div>
          <p className="text-sm text-slate-500 mt-2">Using Safe Route Planner</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-amber-500/10 rounded-full blur-2xl group-hover:bg-amber-500/20 transition-colors"></div>
          <div className="flex items-center justify-between mb-4 relative z-10">
            <h3 className="text-slate-400 font-medium">Community Points</h3>
            <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-500">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="text-4xl font-black text-amber-400 relative z-10">{MOCK_STATS.communityPoints}</div>
          <p className="text-sm text-slate-500 mt-2 relative z-10">Top 15% in your area</p>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        {/* Recent Reports */}
        <div className="md:col-span-2 space-y-4">
          <h2 className="text-xl font-bold text-slate-100">Your Recent Reports</h2>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="divide-y divide-slate-800">
              {MOCK_REPORTS.map(report => (
                <div key={report.id} className="p-4 hover:bg-slate-800/50 transition-colors flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-2 h-2 rounded-full ${report.status === 'Fixed' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    <div>
                      <h4 className="font-medium text-slate-200">{report.type}</h4>
                      <p className="text-sm text-slate-500">{report.location}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                      report.status === 'Fixed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
                    }`}>
                      {report.status}
                    </span>
                    <p className="text-xs text-slate-500 mt-1">{report.date}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Alerts Panel */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-slate-100">Area Alerts</h2>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-red-400">Major Accident</h4>
                <p className="text-xs text-slate-400 mt-1">Highway 101 Southbound. Expect 30m delays.</p>
              </div>
            </div>
            
            <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl flex gap-3">
              <Clock className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-blue-400">Scheduled Maintenance</h4>
                <p className="text-xs text-slate-400 mt-1">Downtown Main St. closed tonight 10PM - 4AM.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
