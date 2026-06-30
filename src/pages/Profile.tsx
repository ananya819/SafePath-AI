import { User, Settings, LogOut, Award, Shield } from 'lucide-react';
import { MOCK_USER, MOCK_STATS } from '../lib/mock-data';

export default function Profile() {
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
          <div className="w-24 h-24 rounded-full border-4 border-slate-800 overflow-hidden shrink-0">
            <img src={MOCK_USER.avatar} alt={MOCK_USER.name} className="w-full h-full object-cover" />
          </div>
          
          <div className="text-center md:text-left flex-1">
            <h2 className="text-2xl font-bold text-slate-100">{MOCK_USER.name}</h2>
            <p className="text-slate-400">{MOCK_USER.email}</p>
            <p className="text-sm text-slate-500 mt-1">Member since {MOCK_USER.joined}</p>
          </div>

          <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex items-center gap-4">
            <div className="w-12 h-12 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-500 shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-slate-400 font-medium">Community Rank</p>
              <p className="text-xl font-bold text-amber-400">Gold Contributor</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6 mb-8">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h3 className="font-bold text-slate-200 mb-4 flex items-center gap-2">
            <Shield className="w-5 h-5 text-blue-500" /> Account Settings
          </h3>
          <div className="space-y-2">
            {['Personal Information', 'Privacy & Security', 'Notification Preferences', 'Connected Devices'].map(item => (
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
               <span className="font-bold text-slate-200">{MOCK_STATS.reportsSubmitted}</span>
             </div>
             <div className="flex justify-between items-center pb-4 border-b border-slate-800">
               <span className="text-slate-400">Reports Verified</span>
               <span className="font-bold text-emerald-400">8</span>
             </div>
             <div className="flex justify-between items-center">
               <span className="text-slate-400">Points Earned</span>
               <span className="font-bold text-amber-400">{MOCK_STATS.communityPoints}</span>
             </div>
          </div>
        </div>
      </div>

      <button className="w-full py-4 text-red-400 hover:text-red-300 hover:bg-red-400/10 rounded-xl font-medium transition-colors flex items-center justify-center gap-2">
        <LogOut className="w-5 h-5" /> Sign Out
      </button>
    </div>
  );
}
