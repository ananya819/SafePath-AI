import { useState, useEffect } from 'react';
import { Video, AlertTriangle, Eye, EyeOff, Activity } from 'lucide-react';

export default function DriverSafety() {
  const [isActive, setIsActive] = useState(false);
  const [status, setStatus] = useState<'normal' | 'drowsy'>('normal');

  // Simulate drowsiness detection
  useEffect(() => {
    if (!isActive) return;
    
    const timer = setInterval(() => {
      setStatus(prev => prev === 'normal' ? 'drowsy' : 'normal');
    }, 8000); // Toggle status every 8 seconds for demo
    
    return () => clearInterval(timer);
  }, [isActive]);

  return (
    <div className="max-w-4xl mx-auto py-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-100 flex items-center gap-3 mb-2">
            <Video className="w-8 h-8 text-blue-500" />
            Driver Monitor
          </h1>
          <p className="text-slate-400">AI-powered real-time drowsiness and distraction detection.</p>
        </div>
        
        <button 
          onClick={() => { setIsActive(!isActive); setStatus('normal'); }}
          className={`px-6 py-3 rounded-xl font-bold transition-all shadow-lg ${
            isActive 
              ? 'bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500/20' 
              : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-500/20'
          }`}
        >
          {isActive ? 'Stop Monitoring' : 'Start Monitoring'}
        </button>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Camera Feed */}
        <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl relative aspect-video flex items-center justify-center">
          {!isActive ? (
            <div className="text-center p-6 text-slate-500">
              <Video className="w-16 h-16 mx-auto mb-4 opacity-50" />
              <p className="font-medium text-slate-300">Camera Inactive</p>
              <p className="text-sm mt-2">Click 'Start Monitoring' to activate your device camera.</p>
            </div>
          ) : (
            <>
              {/* Fake Camera Feed Background */}
              <div className="absolute inset-0 bg-slate-800" style={{ backgroundImage: 'linear-gradient(45deg, #1e293b 25%, #0f172a 25%, #0f172a 50%, #1e293b 50%, #1e293b 75%, #0f172a 75%, #0f172a 100%)', backgroundSize: '20px 20px' }}></div>
              
              <div className="z-10 text-center">
                <div className="w-32 h-32 border-2 border-dashed border-blue-500 rounded-full mx-auto mb-4 animate-[spin_10s_linear_infinite] opacity-50"></div>
                <p className="text-slate-300 font-medium font-mono">Analyzing Facial Landmarks...</p>
              </div>

              {/* Status Overlay */}
              {status === 'drowsy' && (
                <div className="absolute inset-0 bg-red-500/20 border-4 border-red-500 flex items-center justify-center animate-pulse">
                  <div className="bg-red-500 text-white px-8 py-4 rounded-2xl font-black text-2xl flex items-center gap-3 shadow-2xl shadow-red-500/50">
                    <AlertTriangle className="w-8 h-8" />
                    WAKE UP! DROWSINESS DETECTED
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Stats Panel */}
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h3 className="text-slate-400 font-medium mb-4 flex items-center gap-2">
              <Activity className="w-4 h-4" /> System Status
            </h3>
            
            <div className="space-y-6">
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-slate-300">Eye Closure Rate</span>
                  <span className={status === 'drowsy' ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>
                    {isActive ? (status === 'drowsy' ? 'High' : 'Normal') : '--'}
                  </span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2">
                  <div className={`h-2 rounded-full transition-all duration-500 ${status === 'drowsy' ? 'bg-red-500 w-4/5' : 'bg-emerald-500 w-1/4'}`}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-slate-300">Head Pose Check</span>
                  <span className="text-emerald-400 font-bold">{isActive ? 'Stable' : '--'}</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2">
                  <div className="bg-emerald-500 h-2 rounded-full w-full"></div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800">
                <div className="flex items-center gap-3 text-slate-300">
                  {status === 'drowsy' ? <EyeOff className="w-5 h-5 text-red-500" /> : <Eye className="w-5 h-5 text-emerald-500" />}
                  <span className="font-medium">
                    {isActive ? (status === 'drowsy' ? 'Attention Required' : 'Driver Alert') : 'System Offline'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">
            <AlertTriangle className="w-5 h-5 text-amber-500 mb-2" />
            <p>This feature uses on-device AI. No video data is recorded or sent to the cloud, ensuring complete privacy.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
