import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Distribution, FreqItem, TrendPoint } from "../types";
import { Empty, fmtDateTime, fmtTime, shortDay } from "./ui";

const TEAL = "#14877e", NAVY = "#1f3a5e", RED = "#dc2626", AMBER = "#d97706";
const axis = { fontSize: 12, fill: "#64748b" };

function Wrap({ label, count, children, height = 260 }: { label: string; count: number; children: React.ReactElement; height?: number }) {
  return (
    <div role="img" aria-label={`${label}: ${count} data point${count === 1 ? "" : "s"}`} data-testid="chart" data-points={count} style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
    </div>
  );
}

export function SeverityTrendChart({ points, height }: { points: TrendPoint[]; height?: number }) {
  if (!points.length) return <Empty title="No severity data yet" hint="Chart appears after the first symptom entry." />;
  const data = points.map((p) => ({ ...p, label: `${shortDay(p.created_at)} ${fmtTime(p.created_at)}` }));
  return (
    <Wrap label="Severity over time" count={points.length} height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="label" tick={axis} interval="preserveStartEnd" minTickGap={40} />
        <YAxis domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} tick={axis} />
        <ReferenceLine y={7} stroke={RED} strokeDasharray="4 4" label={{ value: "7+", fill: RED, fontSize: 11, position: "right" }} />
        <Tooltip formatter={(v: number) => [`${v}/10`, "Severity"]} labelFormatter={(_, p) => (p?.[0] ? `${p[0].payload.description} · ${fmtDateTime(p[0].payload.created_at)}` : "")} />
        <Line type="monotone" dataKey="severity" stroke={TEAL} strokeWidth={2.5} dot={{ r: 4, fill: TEAL }} activeDot={{ r: 6 }} isAnimationActive={false} />
      </LineChart>
    </Wrap>
  );
}

export function FrequencyChart({ items, height }: { items: FreqItem[]; height?: number }) {
  if (!items.length) return <Empty title="No symptoms logged yet" />;
  const data = items.slice(0, 8).map((i) => ({ ...i, name: i.symptom.length > 22 ? i.symptom.slice(0, 21) + "…" : i.symptom }));
  return (
    <Wrap label="Symptom frequency" count={data.length} height={height ?? Math.max(200, data.length * 38 + 30)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
        <XAxis type="number" allowDecimals={false} tick={axis} />
        <YAxis type="category" dataKey="name" width={130} tick={axis} />
        <Tooltip formatter={(v: number, _n, p) => [`${v} entries (avg severity ${p.payload.average_severity})`, "Count"]} />
        <Bar dataKey="count" fill={NAVY} radius={[0, 4, 4, 0]} isAnimationActive={false} />
      </BarChart>
    </Wrap>
  );
}

export function DistributionChart({ dist, height }: { dist: Distribution; height?: number }) {
  if (!dist.total) return <Empty title="No severity data yet" />;
  const data = dist.by_score.map((d) => ({ ...d, name: String(d.severity) }));
  return (
    <Wrap label="Severity distribution" count={dist.total} height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 14 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="name" tick={axis} label={{ value: "Severity score", position: "insideBottom", offset: -6, fontSize: 11, fill: "#64748b" }} height={44} />
        <YAxis allowDecimals={false} tick={axis} />
        <Tooltip formatter={(v: number) => [v, "Entries"]} labelFormatter={(l) => `Severity ${l}`} />
        <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {data.map((d) => <Cell key={d.severity} fill={d.severity >= 7 ? RED : d.severity >= 4 ? AMBER : TEAL} />)}
        </Bar>
      </BarChart>
    </Wrap>
  );
}

export function DailyTrendChart({ data }: { data: { date: string; entries: number; average_severity: number | null }[] }) {
  const total = data.reduce((a, d) => a + d.entries, 0);
  if (!total) return <Empty title="No entries in the last 14 days" />;
  const rows = data.map((d) => ({ ...d, label: shortDay(d.date + "T12:00:00") }));
  return (
    <Wrap label="Daily entries and average severity" count={data.length}>
      <LineChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="label" tick={axis} interval="preserveStartEnd" />
        <YAxis yAxisId="l" allowDecimals={false} tick={axis} />
        <YAxis yAxisId="r" orientation="right" domain={[0, 10]} tick={axis} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line yAxisId="l" type="monotone" dataKey="entries" name="Entries" stroke={NAVY} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        <Line yAxisId="r" type="monotone" dataKey="average_severity" name="Avg severity" stroke={TEAL} strokeWidth={2} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
      </LineChart>
    </Wrap>
  );
}
