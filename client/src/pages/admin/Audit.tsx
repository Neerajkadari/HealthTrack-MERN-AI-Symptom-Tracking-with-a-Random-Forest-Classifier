import { useState } from "react";
import { api } from "../../api";
import { Card, Empty, ErrorBox, Pagination, Spinner, fmtDateTime, useLoad } from "../../components/ui";
import type { Page } from "../../types";

interface A { id: string; actor_role: string; actor_name: string | null; action: string; target_type: string | null; target_id: string | null; detail: string | null; created_at: string }

export default function Audit() {
  const [role, setRole] = useState(""); const [action, setAction] = useState(""); const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api<Page<A>>(`/api/admin/audit?page=${page}&page_size=20${role ? `&actor_role=${role}` : ""}${action ? `&action=${encodeURIComponent(action)}` : ""}`), [role, action, page]);
  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap gap-4">
          <div><label htmlFor="a-role" className="label">Actor type</label><select id="a-role" className="input" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}><option value="">All</option><option value="patient">Patient</option><option value="doctor">Doctor</option><option value="admin">Admin</option><option value="anonymous">Anonymous</option></select></div>
          <div><label htmlFor="a-action" className="label">Action</label><select id="a-action" className="input" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}><option value="">All</option><option value="auth.">Sign in / out</option><option value="patient.">Patient account</option><option value="symptom.">Symptom entries</option><option value="doctor.">Doctor views</option><option value="ml.">ML analyses</option><option value="admin.">Admin actions</option></select></div>
        </div>
      </Card>
      <Card className="!p-0 overflow-hidden">
        {loading && !data ? <Spinner /> : error || !data ? <div className="p-5"><ErrorBox message={error || "Could not load audit log."} onRetry={reload} /></div> :
          data.total === 0 ? <div className="p-5"><Empty title="No audit events match" /></div> : (
            <>
              <div className="overflow-x-auto"><table className="w-full">
                <thead className="border-b bg-slate-50"><tr><th className="th">Time</th><th className="th">Actor</th><th className="th">Action</th><th className="th">Target</th><th className="th">Detail</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{data.items.map((a) => (
                  <tr key={a.id}><td className="td whitespace-nowrap">{fmtDateTime(a.created_at)}</td><td className="td">{a.actor_name || "—"} <span className="text-xs text-slate-400">({a.actor_role})</span></td><td className="td font-mono text-xs">{a.action}</td><td className="td font-mono text-xs">{a.target_type ? `${a.target_type}:${a.target_id ?? ""}` : "—"}</td><td className="td text-slate-600">{a.detail || "—"}</td></tr>
                ))}</tbody></table></div>
              <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
            </>
          )}
      </Card>
    </div>
  );
}
