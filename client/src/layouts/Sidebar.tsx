import type { LucideIcon } from "lucide-react";
import { LogOut } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Brand } from "../components/Brand";
import { useAuth } from "../auth";

export interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean }

export default function SidebarLayout({ items, sub, theme, title }: { items: NavItem[]; sub: string; theme: "doctor" | "admin"; title: string }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const dark = theme === "doctor";
  const side = dark ? "bg-navy-900 text-navy-100" : "bg-white text-slate-700 border-r border-slate-200";
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className={`${side} flex shrink-0 flex-col md:w-60`}>
        <div className="p-4"><Brand light={dark} sub={sub} /></div>
        <nav aria-label={`${sub} navigation`} className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              isActive ? (dark ? "bg-teal-600/20 text-teal-200 ring-1 ring-teal-400/30" : "bg-navy-50 text-navy-800") : dark ? "hover:bg-white/5" : "hover:bg-slate-100"}`}>
              <Icon className="h-4 w-4" />{label}
            </NavLink>
          ))}
        </nav>
        <div className={`hidden border-t p-4 text-sm md:block ${dark ? "border-white/10" : "border-slate-200"}`}>
          <div className="truncate font-semibold">{user?.full_name}</div>
          <div className={`truncate text-xs ${dark ? "text-navy-300" : "text-slate-500"}`}>{user?.email}</div>
          <button className={`mt-3 flex items-center gap-2 text-xs font-semibold ${dark ? "text-teal-300 hover:text-white" : "text-navy-700 hover:underline"}`} onClick={async () => { await signOut(); navigate("/login"); }}>
            <LogOut className="h-4 w-4" />Sign out
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col bg-slate-50">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
          <h1 className="text-lg font-semibold text-navy-900">{title}</h1>
          <button className="btn-ghost md:hidden" onClick={async () => { await signOut(); navigate("/login"); }}><LogOut className="h-4 w-4" />Sign out</button>
          <span className="hidden text-xs text-slate-500 md:inline">Local assessment demo · synthetic data only</span>
        </header>
        <main className="flex-1 p-6"><Outlet /></main>
      </div>
    </div>
  );
}
