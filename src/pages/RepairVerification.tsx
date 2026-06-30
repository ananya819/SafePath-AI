import { useState } from 'react';
import { Wrench, Upload, CheckCircle, ArrowRightLeft, ShieldCheck } from 'lucide-react';

export default function RepairVerification() {
  const [compared, setCompared] = useState(false);

  return (
    <div className="max-w-4xl mx-auto py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-100 flex items-center gap-3 mb-2">
          <Wrench className="w-8 h-8 text-blue-500" />
          Repair Verification
        </h1>
        <p className="text-slate-400">Verify fixed hazards to close reports and earn community points.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6 mb-8">
        {/* Before Image */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h3 className="font-bold text-slate-200 mb-4 flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-xs text-slate-400">1</div>
            Original Hazard
          </h3>
          <div className="aspect-video bg-slate-950 rounded-xl border border-slate-800 flex flex-col items-center justify-center relative overflow-hidden group cursor-pointer hover:border-blue-500 transition-colors">
             <div className="absolute inset-0 bg-slate-800 opacity-50"></div>
             <Upload className="w-8 h-8 text-slate-500 mb-2 z-10" />
             <span className="text-sm font-medium text-slate-400 z-10">Select 'Before' Image</span>
          </div>
        </div>

        {/* After Image */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h3 className="font-bold text-slate-200 mb-4 flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-xs text-slate-400">2</div>
            Fixed State
          </h3>
          <div className="aspect-video bg-slate-950 rounded-xl border border-slate-800 flex flex-col items-center justify-center relative overflow-hidden group cursor-pointer hover:blue-500 transition-colors">
             <div className="absolute inset-0 bg-slate-800 opacity-50"></div>
             <Upload className="w-8 h-8 text-slate-500 mb-2 z-10" />
             <span className="text-sm font-medium text-slate-400 z-10">Select 'After' Image</span>
          </div>
        </div>
      </div>

      <div className="text-center mb-8">
        <button 
          onClick={() => setCompared(true)}
          className="px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-500/20 inline-flex items-center gap-3"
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
                  <span className="text-emerald-400 font-bold text-xl">94%</span>
                </div>
                <div className="w-full bg-slate-900 rounded-full h-3">
                  <div className="bg-emerald-500 h-3 rounded-full w-[94%]"></div>
                </div>
                <p className="text-xs text-slate-500 mt-3 flex items-center gap-1">
                  <CheckCircle className="w-3 h-3 text-emerald-500" /> Hazard successfully resolved. +50 Community Points.
                </p>
              </div>
            </div>

            <div className="w-full md:w-1/3">
              <button className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-4 rounded-xl transition-colors border border-slate-700">
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
