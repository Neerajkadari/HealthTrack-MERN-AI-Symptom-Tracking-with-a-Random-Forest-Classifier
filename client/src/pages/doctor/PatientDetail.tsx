import { ArrowLeft, Brain } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, errMsg } from "../../api";
import { DistributionChart, FrequencyChart, SeverityTrendChart } from "../../components/charts";
import { AssessmentCard, FlagList, InsightList, PatternList, SymptomTable } from "../../components/shared";
import { Card, Disclaimer, Empty, ErrorBox, SavedNote, Spinner, Stat, fmtDate, fmtDateTime, useLoad, useToast } from "../../components/ui";
import type { Assessment, Distribution, FreqItem, Insight, Pattern, Profile, Summary, Symptom, TrendPoint } from "../../types";

interface Detail {
  profile: Profile; summary: Summary; history: Symptom[]; severity_trend: TrendPoint[]; frequency: FreqItem[]; severity_distribution: Distribution;
  patterns: Pattern[]; insights: Insight[]; assessments: Assessment[]; safety_flags: { symptom_id: string; description: string; created_at: string; flags: any[] }[]; disclaimer: string;
}

export default function PatientDetail() {
  const { patientId } = useParams();
  const { data, error, loading, reload } = useLoad(() => api<Detail>(`/api/doctor/patients/${patientId}`), [patientId]);
  const [running, setRunning] = useState(false);
  // The time of the last run, shown as a confirmation under the button.
  const [ranAt, setRanAt] = useState<string | null>(null);
  const { toast, node } = useToast();

  async function run() {
    setRunning(true); setRanAt(null);
    try {
      await api(`/api/patients/${patientId}/assessments`, { method: "POST", body: {} });
      setRanAt(new Date().toISOString());
      toast("Analysis saved.");
      reload();
    } catch (e) { toast(errMsg(e), "error"); }
    finally { setRunning(false); }
  }

  if (loading && !data) return <Spinner label="Loading patient" />;
  if (error || !data) return <div className="space-y-4"><Link to="/doctor/patients" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700"><ArrowLeft className="h-4 w-4" />Patients</Link><ErrorBox message={error || "Could not load patient."} onRetry={reload} /></div>;
  const { profile: p, summary: s } = data;
  return (
    <div className="space-y-6">
      <Link to="/doctor/patients" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:underline"><ArrowLeft className="h-4 w-4" />Back to patients</Link>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">{p.full_name}</h1>
            <div className="mt-1 font-mono text-sm text-teal-800" data-testid="patient-id">{p.patient_id}</div>
          </div>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-4">
            <div><dt className="text-xs uppercase text-slate-500">Age</dt><dd>{p.age ?? "—"}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Gender</dt><dd className="capitalize">{p.gender?.replace(/_/g, " ") || "Not given"}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Registered</dt><dd>{fmtDate(p.created_at)}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Status</dt><dd>{p.is_active ? "Active" : "Inactive"}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Email</dt><dd className="break-all">{p.email}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Phone</dt><dd>{p.phone || "—"}</dd></div>
          </dl>
        </div>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total entries" value={s.total_entries} />
        <Stat label="Latest severity" value={s.latest_severity != null ? `${s.latest_severity}/10` : "—"} sub={s.latest_entry_at ? fmtDateTime(s.latest_entry_at) : "No entries"} tone="teal" />
        <Stat label="High severity entries" value={s.high_severity_entries} sub={`≥${s.high_severity_threshold}/10`} tone="amber" />
        <Stat label="Rule-flagged entries" value={s.red_flag_entries} sub="explicit red-flag rules" tone="red" />
      </div>
      {data.safety_flags.length > 0 && (
        <Card title="Safety flags (rule-based)" subtitle="Raised when a fixed rule matched the patient's own words. Separate from the ML model.">
          <div className="space-y-3">{data.safety_flags.map((f) => <div key={f.symptom_id}><div className="mb-1 text-xs text-slate-500">{f.description} · {fmtDateTime(f.created_at)}</div><FlagList flags={f.flags} /></div>)}</div>
        </Card>
      )}
      <Card title="Severity timeline" subtitle="Chronological, one point per entry"><SeverityTrendChart points={data.severity_trend} /></Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Symptom frequency"><FrequencyChart items={data.frequency} /></Card>
        <Card title="Severity distribution"><DistributionChart dist={data.severity_distribution} /></Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Repeated symptoms"><PatternList patterns={data.patterns} /></Card>
        <Card title="Educational pattern notes" subtitle="Computed from logged entries for clinical review"><InsightList insights={data.insights} /></Card>
      </div>
      <Card title="AI/ML assessments" subtitle="Random Forest on a small public demo dataset"
        right={<button className="btn-navy" onClick={run} disabled={running}><Brain className="h-4 w-4" />{running ? "Analysing…" : "Run analysis"}</button>}>
        <div className="space-y-4">
          <Disclaimer>{data.disclaimer}</Disclaimer>
          {ranAt && (
            <SavedNote title="Analysis updated">
              A new result was saved at {fmtDateTime(ranAt)}. The model is deterministic: the same entries give the same
              pattern, so a second run can look identical.
            </SavedNote>
          )}
          {data.assessments.length === 0 ? <Empty title="No assessments saved" hint="Run an analysis to generate one from the patient's last 14 days of entries." /> : data.assessments.slice(0, 5).map((a) => <AssessmentCard key={a.id} a={a} compact />)}
        </div>
      </Card>
      <Card title={`Complete symptom history (${s.total_entries})`} className="overflow-hidden"><SymptomTable rows={data.history} /></Card>
      {node}
    </div>
  );
}
