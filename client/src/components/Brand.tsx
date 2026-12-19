import { Activity } from "lucide-react";
export function Brand({ light = false, sub }: { light?: boolean; sub?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 ring-1 ring-teal-400/40"><Activity className="h-5 w-5 text-teal-300" /></div>
      <div className="leading-tight">
        <div className={`text-lg font-bold tracking-tight ${light ? "text-white" : "text-navy-900"}`}>HealthTrack</div>
        {sub && <div className={`text-[11px] font-medium uppercase tracking-wider ${light ? "text-teal-300" : "text-teal-700"}`}>{sub}</div>}
      </div>
    </div>
  );
}
