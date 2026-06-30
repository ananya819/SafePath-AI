import { ArrowRight, Map, Shield, Video, Bell } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Home() {
  return (
    <div className="space-y-16 py-8">
      {/* Hero */}
      <section className="text-center space-y-6 max-w-3xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 text-blue-400 text-sm font-medium mb-4">
          <Shield className="w-4 h-4" />
          <span>Next-Gen Road Safety</span>
        </div>
        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-white">
          Navigate with <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-400">Confidence</span>
        </h1>
        <p className="text-lg md:text-xl text-slate-400 leading-relaxed">
          AI-powered smart navigation, real-time hazard detection, and community-driven road safety reports in one unified platform.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
          <Link to="/map" className="w-full sm:w-auto px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2">
            Open Map <ArrowRight className="w-5 h-5" />
          </Link>
          <Link to="/report" className="w-full sm:w-auto px-8 py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2">
            Report Hazard
          </Link>
        </div>
      </section>

      {/* Features */}
      <section className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { icon: Map, title: 'Smart Routing', desc: 'AI-calculated paths avoiding known hazards and risky areas.' },
          { icon: Shield, title: 'Women Safety', desc: 'Specialized routing prioritizing well-lit, populated streets.' },
          { icon: Video, title: 'Driver Monitor', desc: 'Real-time drowsiness detection using device camera.' },
          { icon: Bell, title: 'Live Alerts', desc: 'Instant notifications for accidents and roadblocks ahead.' },
        ].map((feat, i) => (
          <div key={i} className="p-6 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-colors">
            <div className="w-12 h-12 bg-blue-500/10 rounded-xl flex items-center justify-center mb-4 text-blue-400">
              <feat.icon className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold mb-2 text-slate-100">{feat.title}</h3>
            <p className="text-slate-400 leading-relaxed">{feat.desc}</p>
          </div>
        ))}
      </section>

      {/* CTA */}
      <section className="bg-gradient-to-br from-blue-900/50 to-slate-900 rounded-3xl p-8 md:p-12 border border-blue-500/20 text-center space-y-6">
        <h2 className="text-3xl font-bold text-white">Help Make Roads Safer</h2>
        <p className="text-slate-300 max-w-2xl mx-auto">Join thousands of users reporting hazards and verifying repairs to improve infrastructure for everyone.</p>
        <Link to="/dashboard" className="inline-block px-8 py-3 bg-white text-blue-950 font-bold rounded-xl hover:bg-slate-100 transition-colors">
          View Community Impact
        </Link>
      </section>
    </div>
  );
}
