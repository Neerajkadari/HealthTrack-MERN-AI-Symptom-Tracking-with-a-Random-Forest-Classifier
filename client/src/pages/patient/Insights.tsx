import { Brain } from "lucide-react";
import { useState } from "react";
import { api, errMsg } from "../../api";
import { useAuth } from "../../auth";
import { DistributionChart, FrequencyChart } from "../../components/charts";
import { AssessmentCard, InsightList, PatternList } from "../../components/shared";
import { Card, Disclaimer, Empty, ErrorBox, SavedNote, Spinner, fmtDateTime, useLoad } from "../../components/ui";
import type { Assessment, Distribution, FreqItem, Insight, Pattern } from "../../types";

export default function Insights() {
  const { user } = useAuth();
  const pid = user!.patient_id!;
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  // When the last run finished, so the page can say the result was saved.
  const [ranAt, setRanAt] = useState<string | null>(null);
  const { data, error, loading, reload } = useLoad(async () => {
    const [freq, dist, pat, ass] = await Promise.all([
      api<{ items: FreqItem[] }>(`/api/patients/${pid}/analytics/frequency`),
      api<Distribution>(`/api/patients/${pid}/analytics/severity-distribution`),
      api<{ patterns: Pattern[]; insights: Insight[] }>(`/api/patients/${pid}/analytics/patterns`),
      api<Assessment[]>(`/api/patients/${pid}/assessments`),
    ]);
    return { freq: freq.items, dist, pat, ass };
  }, [pid]);

  async function run() {
    setRunning(true); setRunError(null); setRanAt(null);
    try {
      await api(`/api/patients/${pid}/assessments`, { method: "POST", body: {} });
      setRanAt(new Date().toISOString());
      reload();
    } catch (e) { setRunError(errMsg(e)); }
    finally { setRunning(false); }
  }

  if (loading && !data) return <Spinner label="Loading insights" />;
  if (error || !data) return <ErrorBox message={error || "Could not load insights."} onRetry={reload} />;
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold text-navy-900">Insights</h1><p className="mt-1 text-slate-600">Patterns in your own entries, plus an optional educational analysis.</p></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Symptom frequency"><FrequencyChart items={data.freq} /></Card>
        <Card title="Severity distribution" subtitle="How often each score was used"><DistributionChart dist={data.dist} /></Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Repeated symptoms"><PatternList patterns={data.pat.patterns} /></Card>
        <Card title="Pattern notes"><InsightList insights={data.pat.insights} /></Card>
      </div>
      <Card title="Educational symptom analysis" subtitle="Runs the HealthTrack model on symptoms from your last 14 days"
        right={<button className="btn-navy" onClick={run} disabled={running}><Brain className="h-4 w-4" />{running ? "Analysing…" : "Run analysis"}</button>}>
        <div className="space-y-4">
          <Disclaimer />
          {runError && <ErrorBox message={runError} />}
          {ranAt && !runError && (
            <SavedNote title="Analysis updated">
              A new result was saved at {fmtDateTime(ranAt)}. The model is deterministic: the same entries give the same
              pattern, so a second run can look identical.
            </SavedNote>
          )}
          {data.ass.length === 0 ? <Empty title="No analyses yet" hint="Choose Run analysis. It works best when your entries use common symptom words such as cough, headache or fever." /> :
            data.ass.slice(0, 3).map((a) => <AssessmentCard key={a.id} a={a} />)}
        </div>
      </Card>
    </div>
  );
}
