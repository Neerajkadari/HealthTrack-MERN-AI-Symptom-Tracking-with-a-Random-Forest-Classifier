import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { Card, Empty, ErrorBox, Pagination, RuleBadge, SeverityBadge, Spinner, fmtDate, fmtDateTime, useLoad } from "../../components/ui";
import type { Page } from "../../types";

interface Row { patient_id: string; full_name: string; age: number; gender: string | null; registered_at: string; is_active: boolean; total_entries: number; last_entry_at: string | null; latest_severity: number | null; high_severity_recent: boolean; rule_alert_recent: boolean }

export default function Patients() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [flag, setFlag] = useState("all");
  const [sort, setSort] = useState("recent");
  // The original's review filter, plus the account-status filter and the
  // average-severity sort this API added. All of them stay on the page.
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setTerm(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const { data, error, loading, reload } = useLoad(() => api<Page<Row>>(`/api/doctor/patients?q=${encodeURIComponent(term)}&flag=${flag}&status=${status}&sort=${sort}&page=${page}&page_size=10`), [term, flag, status, sort, page]);

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-[16rem] flex-1">
            <label htmlFor="search" className="label">Search by patient name or ID</label>
            <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input id="search" className="input pl-9" placeholder="e.g. Asha or HT-P-2026-00001" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </div>
          <div><label htmlFor="flag" className="label">Filter</label><select id="flag" className="input" value={flag} onChange={(e) => { setFlag(e.target.value); setPage(1); }}><option value="all">All patients</option><option value="high_severity">High severity (14 days)</option><option value="rule_alert">Rule alert (14 days)</option></select></div>
          <div><label htmlFor="status" className="label">Status</label><select id="status" className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="all">Any status</option><option value="active">Active</option><option value="inactive">Switched off</option></select></div>
          <div><label htmlFor="sort" className="label">Sort by</label><select id="sort" className="input" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}><option value="recent">Latest activity</option><option value="severity">Highest average severity</option><option value="name">Name</option><option value="entries">Most entries</option><option value="registered">Newest registered</option></select></div>
        </div>
      </Card>
      <Card className="!p-0 overflow-hidden">
        {loading && !data ? <Spinner label="Loading patients" /> : error || !data ? <div className="p-5"><ErrorBox message={error || "Could not load patients."} onRetry={reload} /></div> :
          data.total === 0 ? <div className="p-5"><Empty title="No patients match" hint="Try a different name, ID or filter." /></div> : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b bg-slate-50"><tr><th className="th">Patient</th><th className="th">ID</th><th className="th">Age</th><th className="th">Entries</th><th className="th">Latest</th><th className="th">Last activity</th><th className="th">Flags</th><th className="th">Registered</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.items.map((p) => (
                      <tr key={p.patient_id} className="hover:bg-slate-50">
                        <td className="td"><Link className="font-semibold text-navy-800 hover:underline" to={`/doctor/patients/${p.patient_id}`}>{p.full_name}</Link>{!p.is_active && <span className="ml-2 rounded bg-slate-200 px-1.5 text-xs">inactive</span>}</td>
                        <td className="td font-mono text-xs">{p.patient_id}</td>
                        <td className="td">{p.age}</td>
                        <td className="td">{p.total_entries}</td>
                        <td className="td">{p.latest_severity != null ? <SeverityBadge value={p.latest_severity} /> : "—"}</td>
                        <td className="td whitespace-nowrap">{p.last_entry_at ? fmtDateTime(p.last_entry_at) : "No entries"}</td>
                        <td className="td"><div className="flex flex-wrap gap-1">{p.rule_alert_recent && <RuleBadge label="Rule alert" />}{p.high_severity_recent && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">High severity</span>}{!p.rule_alert_recent && !p.high_severity_recent && <span className="text-slate-400">—</span>}</div></td>
                        <td className="td whitespace-nowrap">{fmtDate(p.registered_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
            </>
          )}
      </Card>
    </div>
  );
}
