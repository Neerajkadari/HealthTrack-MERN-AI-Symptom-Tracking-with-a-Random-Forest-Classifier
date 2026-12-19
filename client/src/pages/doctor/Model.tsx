import { api } from "../../api";
import { Card, Disclaimer, ErrorBox, Spinner, useLoad } from "../../components/ui";

export default function Model() {
  const { data, error, loading, reload } = useLoad(() => api<any>("/api/ml/info"), []);
  if (loading) return <Spinner />;
  if (error || !data) return <ErrorBox message={error || "Could not load model details."} onRetry={reload} />;
  return (
    <div className="max-w-3xl space-y-6">
      <Card title="About the AI/ML component" subtitle={`${data.algorithm} · ${data.model_version}`}>
        <dl className="grid gap-4 text-sm sm:grid-cols-4">
          <div><dt className="text-xs uppercase text-slate-500">Training rows</dt><dd className="text-xl font-bold text-navy-900">{data.training_rows}</dd></div>
          <div><dt className="text-xs uppercase text-slate-500">Conditions</dt><dd className="text-xl font-bold text-navy-900">{data.condition_count}</dd></div>
          <div><dt className="text-xs uppercase text-slate-500">Symptoms known</dt><dd className="text-xl font-bold text-navy-900">{data.symptoms.length}</dd></div>
          <div><dt className="text-xs uppercase text-slate-500">Bundled test accuracy</dt><dd className="text-xl font-bold text-navy-900">{(data.bundled_test_accuracy * 100).toFixed(1)}%</dd></div>
        </dl>
        <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p><strong>Read the score as a vote share, not a probability.</strong> It is the share of 280 trees that picked this condition.</p>
          <p className="mt-1">When the vote is close, the Python original and this port can name different conditions for the same symptoms. The bundled test accuracy is a score on held-aside rows from a small public dataset; it does not validate a prediction for a particular patient.</p>
        </div>
        <h3 className="mt-6 text-sm font-semibold text-navy-900">Limitations</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{data.limitations.map((l: string) => <li key={l}>{l}</li>)}</ul>
        <div className="mt-4"><Disclaimer /></div>
      </Card>
      <Card title="Symptoms the model recognises"><div className="flex flex-wrap gap-1.5">{data.symptoms.map((s: string) => <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{s}</span>)}</div></Card>
    </div>
  );
}
