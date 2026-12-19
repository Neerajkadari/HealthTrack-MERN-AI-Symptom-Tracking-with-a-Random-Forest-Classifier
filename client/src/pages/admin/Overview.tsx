import { ScrollText, Stethoscope, Users, UserCog } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { Card, ErrorBox, Spinner, Stat, fmtDateTime, useLoad } from "../../components/ui";

export default function Overview() {
  const { data, error, loading, reload } = useLoad(() => api<any>("/api/admin/overview"), []);
  if (loading && !data) return <Spinner />;
  if (error || !data) return <ErrorBox message={error || "Could not load overview."} onRetry={reload} />;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Patients" value={data.patients.total} sub={`${data.patients.active} active · ${data.patients.inactive} inactive`} icon={<Users className="h-5 w-5" />} />
        <Stat label="Doctors" value={data.doctors.total} sub={`${data.doctors.active} active`} icon={<Stethoscope className="h-5 w-5" />} tone="teal" />
        <Stat label="Administrators" value={data.admins.total} sub={`${data.admins.active} active`} icon={<UserCog className="h-5 w-5" />} />
        <Stat label="Audit events" value={data.audit_events} sub={`${data.symptom_entries} symptom entries stored`} icon={<ScrollText className="h-5 w-5" />} tone="teal" />
      </div>
      <Card title="Recent system activity" right={<Link to="/admin/audit" className="text-sm font-semibold text-teal-700 hover:underline">Open audit log</Link>}>
        <ul className="divide-y divide-slate-100">
          {data.recent_activity.map((a: any) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div><span className="font-mono text-xs text-navy-800">{a.action}</span> <span className="text-slate-600">by {a.actor_name || a.actor_role}</span> <span className="text-xs text-slate-400">({a.actor_role})</span></div>
              <span className="text-xs text-slate-500">{fmtDateTime(a.created_at)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
