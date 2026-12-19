import { Activity, ClipboardList, Gauge, ListChecks, PlusCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { SeverityTrendChart } from "../../components/charts";
import { SymptomTable } from "../../components/shared";
import { Card, ErrorBox, Spinner, Stat, fmtDateTime, useLoad } from "../../components/ui";
import type { Summary, Symptom, TrendPoint } from "../../types";

export default function Dashboard() {
  const { user } = useAuth();
  const pid = user!.patient_id!;
  const { data, error, loading, reload } = useLoad(async () => {
    const [summary, trend, hist] = await Promise.all([
      api<Summary>(`/api/patients/${pid}/analytics/summary`),
      api<{ points: TrendPoint[] }>(`/api/patients/${pid}/analytics/severity-trend`),
      api<{ items: Symptom[] }>(`/api/patients/${pid}/symptoms?limit=5`),
    ]);
    return { summary, trend: trend.points, recent: hist.items };
  }, [pid]);

  if (loading) return <Spinner label="Loading your dashboard" />;
  if (error || !data) return <ErrorBox message={error || "Could not load your dashboard."} onRetry={reload} />;
  const { summary: s, trend, recent } = data;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Welcome back, {user!.full_name.split(" ")[0]}</h1>
          <p className="mt-1 text-slate-600">Here is how your recent symptoms look.</p>
        </div>
        <div className="rounded-xl border border-teal-200 bg-white px-5 py-3 shadow-card">
          <div className="text-xs font-semibold uppercase tracking-wide text-teal-800">Your Patient ID</div>
          <div data-testid="patient-id" className="font-mono text-xl font-bold text-navy-900">{pid}</div>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total entries" value={s.total_entries} icon={<ListChecks className="h-5 w-5" />} tone="navy" />
        <Stat label="Latest severity" value={s.latest_severity != null ? `${s.latest_severity}/10` : "—"} sub={s.latest_description ?? "No entries yet"} icon={<Gauge className="h-5 w-5" />} tone={s.latest_severity && s.latest_severity >= 7 ? "red" : "teal"} />
        <Stat label="Last 7 days" value={s.entries_last_7_days} sub={s.average_severity_last_7_days != null ? `average severity ${s.average_severity_last_7_days}` : "no entries"} icon={<Activity className="h-5 w-5" />} tone="teal" />
        <Stat label="Last entry" value={<span className="text-base">{s.latest_entry_at ? fmtDateTime(s.latest_entry_at) : "—"}</span>} icon={<ClipboardList className="h-5 w-5" />} tone="navy" />
      </div>
      {s.red_flag_entries > 0 && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">One or more of your entries mention a warning sign (for example chest pain or trouble breathing). If you are unwell right now, contact local emergency services or a clinician.</div>
      )}
      {s.total_entries === 0 && (
        <Card title="Start with one symptom" subtitle="Nothing is logged yet, so the numbers below are empty rather than zero">
          <p className="text-sm text-slate-600">Describe what you are feeling and set a severity from 1 to 10. Your history, patterns and the optional analysis all build from those entries.</p>
          <Link to="/patient/record" className="btn-primary mt-3"><PlusCircle className="h-4 w-4" />Record your first symptom</Link>
        </Card>
      )}
      <Card title="Severity trend" subtitle="Each point is one entry. Dashed line marks severity 7."
        right={<Link to="/patient/record" className="btn-primary"><PlusCircle className="h-4 w-4" />Record a symptom</Link>}>
        <SeverityTrendChart points={trend} />
      </Card>
      <Card title="Recent entries" right={<Link to="/patient/history" className="text-sm font-semibold text-teal-700 hover:underline">View all</Link>}>
        <SymptomTable rows={recent} />
      </Card>
    </div>
  );
}
