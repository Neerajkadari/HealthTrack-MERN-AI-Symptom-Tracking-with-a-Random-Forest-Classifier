import { AlertTriangle, ClipboardCheck, Users, UserPlus, Activity } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { DailyTrendChart, DistributionChart, FrequencyChart } from "../../components/charts";
import { Card, Empty, ErrorBox, RuleBadge, SeverityBadge, Spinner, Stat, fmtDateTime, useLoad } from "../../components/ui";
import type { Distribution, Entry, FreqItem } from "../../types";

interface Dash {
  metrics: { total_patients: number; total_symptom_entries: number; new_patients_7_days: number; new_patients_30_days: number; patients_with_high_severity: number; high_severity_entries: number; rule_alert_entries: number; entries_last_14_days: number; window_days: number; high_severity_threshold: number };
  severity_distribution: Distribution; symptom_frequency: FreqItem[];
  daily_trend: { date: string; entries: number; average_severity: number | null }[];
  recent_activity: Entry[]; review_queue: Entry[]; rule_alerts: Entry[]; notes: { review_queue: string; rule_alerts: string };
}

function EntryList({ rows, empty }: { rows: Entry[]; empty: string }) {
  if (!rows.length) return <Empty title={empty} />;
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((e) => (
        <li key={e.id} className="flex items-center justify-between gap-3 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <Link to={`/doctor/patients/${e.patient_id}`} className="font-semibold text-navy-800 hover:underline">{e.patient_name}</Link>
              <span className="font-mono text-xs text-slate-500">{e.patient_id}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-sm text-slate-600">{e.description}{e.red_flags.map((f) => <RuleBadge key={f} label={f} />)}</div>
          </div>
          <div className="shrink-0 text-right"><SeverityBadge value={e.severity} /><div className="mt-1 text-xs text-slate-500">{fmtDateTime(e.created_at)}</div></div>
        </li>
      ))}
    </ul>
  );
}

export default function Overview() {
  const { data, error, loading, reload } = useLoad(() => api<Dash>("/api/doctor/dashboard"), []);
  if (loading && !data) return <Spinner label="Loading dashboard" />;
  if (error || !data) return <ErrorBox message={error || "Could not load dashboard."} onRetry={reload} />;
  const m = data.metrics;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Registered patients" value={m.total_patients} icon={<Users className="h-5 w-5" />} />
        <Stat label="Symptom entries" value={m.total_symptom_entries} sub={`${m.entries_last_14_days} in last ${m.window_days} days`} icon={<Activity className="h-5 w-5" />} tone="teal" />
        <Stat label="New patients" value={m.new_patients_7_days} sub={`${m.new_patients_30_days} in last 30 days`} icon={<UserPlus className="h-5 w-5" />} tone="teal" />
        <Stat label="High severity" value={m.patients_with_high_severity} sub={`patients · ${m.high_severity_entries} entries (≥${m.high_severity_threshold}/10)`} icon={<ClipboardCheck className="h-5 w-5" />} tone="amber" />
        <Stat label="Rule alerts" value={m.rule_alert_entries} sub="explicit red-flag matches" icon={<AlertTriangle className="h-5 w-5" />} tone="red" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Daily activity" subtitle={`Entries per day and average severity, last ${m.window_days} days (UTC days)`} className="xl:col-span-2"><DailyTrendChart data={data.daily_trend} /></Card>
        <Card title="Severity distribution" subtitle="All entries"><DistributionChart dist={data.severity_distribution} /></Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Most reported symptoms" subtitle="All patients"><FrequencyChart items={data.symptom_frequency} /></Card>
        <Card title="Needs review: high severity" subtitle={data.notes.review_queue}><EntryList rows={data.review_queue} empty="No high-severity entries in this period" /></Card>
        <Card title="Rule-based safety alerts" subtitle={data.notes.rule_alerts}><EntryList rows={data.rule_alerts} empty="No rule alerts in this period" /></Card>
      </div>
      <Card title="Recent patient activity"><EntryList rows={data.recent_activity} empty="No recent entries" /></Card>
    </div>
  );
}
