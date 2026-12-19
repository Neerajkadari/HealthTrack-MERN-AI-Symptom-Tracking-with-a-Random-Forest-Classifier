import { ClipboardList, History, LayoutDashboard, LineChart, LogOut, User } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Brand } from "../components/Brand";
import { useAuth } from "../auth";

const nav = [
  { to: "/patient", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/patient/record", label: "Record symptom", icon: ClipboardList },
  { to: "/patient/history", label: "History", icon: History },
  { to: "/patient/insights", label: "Insights", icon: LineChart },
  { to: "/patient/profile", label: "Profile", icon: User },
];

export default function PatientLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-gradient-to-b from-teal-50/60 to-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Brand sub="Patient Portal" />
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-slate-600 sm:inline">{user?.full_name}</span>
            <button className="btn-ghost" onClick={async () => { await signOut(); navigate("/login"); }}><LogOut className="h-4 w-4" />Sign out</button>
          </div>
        </div>
        <nav aria-label="Patient navigation" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${isActive ? "border-teal-600 text-teal-700" : "border-transparent text-slate-600 hover:text-navy-900"}`}>
              <Icon className="h-4 w-4" />{label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8"><Outlet /></main>
      <footer className="mx-auto max-w-6xl px-4 pb-8 text-center text-xs text-slate-500">HealthTrack is a local assessment demo, not a certified medical product. Use synthetic data only.</footer>
    </div>
  );
}
