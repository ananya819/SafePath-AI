import { NavLink, Outlet } from 'react-router-dom';
import { Shield, Map, AlertTriangle, Route, Video, Wrench, LayoutDashboard, User } from 'lucide-react';

const navItems = [
  { to: '/', icon: Shield, label: 'Home' },
  { to: '/map', icon: Map, label: 'Map' },
  { to: '/report', icon: AlertTriangle, label: 'Report' },
  { to: '/route', icon: Route, label: 'Route' },
  { to: '/driver-safety', icon: Video, label: 'Driver Safety' },
  { to: '/repair', icon: Wrench, label: 'Repair' },
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/profile', icon: User, label: 'Profile' },
];

export default function Layout() {
  return (
    <div className="flex h-screen bg-slate-950 text-slate-50 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 flex-col bg-slate-900 border-r border-slate-800">
        <div className="p-6 flex items-center gap-3">
          <div className="bg-blue-500 p-2 rounded-lg">
            <Shield className="w-6 h-6 text-white" />
          </div>
          <span className="text-xl font-bold tracking-tight">SafePath AI</span>
        </div>
        <nav className="flex-1 px-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-3 rounded-xl transition-colors ${
                  isActive
                    ? 'bg-blue-600/10 text-blue-400'
                    : 'text-slate-400 hover:text-slate-50 hover:bg-slate-800'
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              <span className="font-medium">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto pb-20 md:pb-0">
        <div className="md:hidden p-4 bg-slate-900 border-b border-slate-800 flex items-center gap-2 sticky top-0 z-10">
          <Shield className="w-6 h-6 text-blue-500" />
          <span className="text-lg font-bold">SafePath AI</span>
        </div>
        <div className="p-4 md:p-8 max-w-7xl mx-auto h-full">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 w-full bg-slate-900 border-t border-slate-800 flex justify-around p-2 z-50 overflow-x-auto hide-scrollbar">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex flex-col items-center p-2 min-w-[4rem] ${
                isActive ? 'text-blue-400' : 'text-slate-400'
              }`
            }
          >
            <item.icon className="w-5 h-5 mb-1" />
            <span className="text-[10px] whitespace-nowrap">{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
