import { AlertTriangle, Sparkles, TrendingDown, TrendingUp, Minus } from "lucide-react";
import type { Assessment, Flag, Insight, Pattern, Symptom } from "../types";
import { Disclaimer, Empty, fmtDate, fmtDateTime, fmtTime, RuleBadge, SeverityBadge } from "./ui";

export function FlagList({ flags }: { flags: Flag[] }) {
  if (!flags.length) return null;
  return (
    <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
      <div className="mb-1 flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" />Safety rule triggered</div>
      <ul className="list-disc space-y-1 pl-5">{flags.map((f) => <li key={f.code}><strong>{f.label}:</strong> {f.message}</li>)}</ul>
      <p className="mt-2 text-xs text-red-800">This comes from a fixed rule that matched the words used. It is not a model prediction. If this is happening now, contact local emergency services.</p>
    </div>
  );
}

export function SymptomTable({ rows }: { rows: Symptom[] }) {
  if (!rows.length) return <Empty title="No symptom entries yet" />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead className="border-b border-slate-200 bg-slate-50"><tr><th className="th">Symptom</th><th className="th">Severity</th><th className="th">Date</th><th className="th">Time</th><th className="th">Duration</th><th className="th">Notes</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="td font-medium text-navy-900">{r.description}{r.safety_flags.length > 0 && <span className="ml-2 inline-flex flex-wrap gap-1">{r.safety_flags.map((f) => <RuleBadge key={f.code} label={f.label} />)}</span>}</td>
              <td className="td"><SeverityBadge value={r.severity} /></td>
              <td className="td whitespace-nowrap">{fmtDate(r.created_at)}</td>
              <td className="td whitespace-nowrap">{fmtTime(r.created_at)}</td>
              <td className="td text-slate-600">{r.duration || "—"}</td>
              <td className="td max-w-xs break-words text-slate-600">{r.notes || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const trendIcon = (c: string) => c === "increasing" ? <TrendingUp className="h-4 w-4 text-red-600" /> : c === "decreasing" ? <TrendingDown className="h-4 w-4 text-teal-600" /> : <Minus className="h-4 w-4 text-slate-400" />;

export function PatternList({ patterns }: { patterns: Pattern[] }) {
  if (!patterns.length) return <Empty title="No repeated symptoms yet" hint="A symptom appears here once it has been logged at least twice." />;
  return (
    <ul className="divide-y divide-slate-100">
      {patterns.map((p) => (
        <li key={p.symptom} className="flex items-center justify-between gap-3 py-3">
          <div><div className="font-medium text-navy-900">{p.symptom}</div><div className="text-xs text-slate-500">{p.count} entries · {fmtDate(p.first_seen)} to {fmtDate(p.last_seen)} · average {p.average_severity}/10</div></div>
          <div className="flex items-center gap-2 text-sm text-slate-600">{trendIcon(p.severity_change)}<span className="capitalize">{p.severity_change}</span><span className="text-xs text-slate-400">({p.first_severity}→{p.latest_severity})</span></div>
        </li>
      ))}
    </ul>
  );
}

export function InsightList({ insights }: { insights: Insight[] }) {
  if (!insights.length) return <Empty title="Insights appear after you log symptoms" />;
  return (
    <ul className="space-y-2">
      {insights.map((i, n) => <li key={n} className="flex gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />{i.text}</li>)}
    </ul>
  );
}

export function AssessmentCard({ a, compact = false }: { a: Assessment; compact?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 p-4" data-testid="assessment">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Closest symptom pattern in model data</div>
          <div className="text-lg font-semibold text-navy-900">{a.predicted_condition}</div>
        </div>
        <div className="text-right text-xs text-slate-500"><div>{fmtDateTime(a.created_at)}</div><div>{a.source === "auto" ? "Automatic" : "On request"} · {a.model_version}</div></div>
      </div>
      <div className="mt-3 text-sm text-slate-700">Model score: <strong>{(a.model_score * 100).toFixed(0)}%</strong> of trees agree <span className="text-xs text-slate-500">(a vote share, not a calibrated probability)</span></div>
      {a.model_score < 0.5 && <div className="mt-1 text-xs font-medium text-amber-800">Low agreement between trees: treat this as a weak pattern match.</div>}
      <div className="mt-2 text-sm text-slate-700">Symptoms matched to the model: {a.input_symptoms.join(", ")}</div>
      {!compact && a.alternatives.length > 0 && (
        <div className="mt-2 text-sm text-slate-600">Other patterns considered: {a.alternatives.map((x) => `${x.condition} (${(x.score * 100).toFixed(0)}%)`).join(", ")}</div>
      )}
      {a.safety_flags.length > 0 && <div className="mt-3"><FlagList flags={a.safety_flags} /></div>}
      {!compact && <div className="mt-3"><Disclaimer>{a.disclaimer}</Disclaimer></div>}
    </div>
  );
}
