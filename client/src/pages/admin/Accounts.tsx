import { Plus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, errMsg } from "../../api";
import { useAuth } from "../../auth";
import { Card, Empty, ErrorBox, Field, Pagination, Spinner, fmtDate, useLoad, useToast } from "../../components/ui";
import type { Page } from "../../types";

interface Acc { id: string; role: string; full_name: string; email: string; is_active: boolean; created_at: string; patient_id: string | null }
const TABS = [["patient", "Patients"], ["doctor", "Doctors"], ["admin", "Administrators"]] as const;

export default function Accounts() {
  const { user } = useAuth();
  const [role, setRole] = useState<string>("patient");
  const [q, setQ] = useState(""); const [term, setTerm] = useState(""); const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const { toast, node } = useToast();
  useEffect(() => { const t = setTimeout(() => { setTerm(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const { data, error, loading, reload } = useLoad(() => api<Page<Acc>>(`/api/admin/accounts?role=${role}&q=${encodeURIComponent(term)}&page=${page}&page_size=10`), [role, term, page]);

  async function act(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); toast(ok); reload(); } catch (e) { toast(errMsg(e), "error"); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={role === k} className={`rounded-md px-4 py-1.5 text-sm font-medium ${role === k ? "bg-navy-800 text-white" : "text-slate-600 hover:bg-slate-100"}`} onClick={() => { setRole(k); setPage(1); setQ(""); }}>{label}</button>)}
        </div>
        <button className="btn-primary" onClick={() => setShowForm(!showForm)}><Plus className="h-4 w-4" />{showForm ? "Close form" : "Create staff account"}</button>
      </div>
      {showForm && <CreateForm onDone={(m) => { toast(m); setShowForm(false); reload(); }} />}
      <Card>
        <label htmlFor="acc-search" className="label">Search by name or email</label>
        <input id="acc-search" className="input max-w-md" value={q} onChange={(e) => setQ(e.target.value)} />
      </Card>
      <Card className="!p-0 overflow-hidden">
        {loading && !data ? <Spinner /> : error || !data ? <div className="p-5"><ErrorBox message={error || "Could not load accounts."} onRetry={reload} /></div> :
          data.total === 0 ? <div className="p-5"><Empty title="No accounts found" /></div> : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b bg-slate-50"><tr><th className="th">Name</th><th className="th">Email</th>{role === "patient" && <th className="th">Patient ID</th>}<th className="th">Created</th><th className="th">Status</th><th className="th text-right">Actions</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.items.map((a) => {
                      const self = a.id === user?.id;
                      return (
                        <tr key={a.id}>
                          <td className="td font-medium text-navy-900">{a.full_name}{self && <span className="ml-2 text-xs text-slate-500">(you)</span>}</td>
                          <td className="td">{a.email}</td>
                          {role === "patient" && <td className="td font-mono text-xs">{a.patient_id}</td>}
                          <td className="td">{fmtDate(a.created_at)}</td>
                          <td className="td"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.is_active ? "bg-teal-50 text-teal-800" : "bg-slate-200 text-slate-700"}`}>{a.is_active ? "Active" : "Inactive"}</span></td>
                          <td className="td">
                            <div className="flex justify-end gap-2">
                              <button className={a.is_active ? "btn-danger !py-1" : "btn-ghost !py-1"} disabled={self} title={self ? "You cannot deactivate your own account" : undefined}
                                onClick={() => act(() => api(`/api/admin/accounts/${a.role}/${a.id}`, { method: "PATCH", body: { is_active: !a.is_active } }), a.is_active ? "Account deactivated." : "Account activated.")}>
                                {a.is_active ? "Deactivate" : "Activate"}
                              </button>
                              {role !== "patient" && (
                                <button className="btn-ghost !py-1" disabled={self} title={self ? "You cannot change your own role" : undefined}
                                  onClick={() => act(() => api(`/api/admin/accounts/${a.role}/${a.id}/role`, { method: "POST", body: { new_role: a.role === "doctor" ? "admin" : "doctor" } }), "Role updated.")}>
                                  Make {a.role === "doctor" ? "admin" : "doctor"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
            </>
          )}
      </Card>
      {node}
    </div>
  );
}

function CreateForm({ onDone }: { onDone: (m: string) => void }) {
  const [f, setF] = useState({ role: "doctor", full_name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setMsg(null); setErrors({});
    const er: Record<string, string> = {};
    if (f.full_name.trim().length < 2) er.full_name = "Enter a name.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) er.email = "Enter a valid email.";
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) er.password = "At least 8 characters with a letter and a number.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try { await api("/api/admin/accounts", { method: "POST", body: f }); onDone(`${f.role === "doctor" ? "Doctor" : "Admin"} account created.`); }
    catch (err) { if (err instanceof ApiError) err.fields.forEach((x) => setErrors((p) => ({ ...p, [x.field]: x.message }))); setMsg(errMsg(err)); }
    finally { setBusy(false); }
  }
  return (
    <Card title="New staff account" subtitle="Share the password with the person securely. Passwords are never shown again.">
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Role" htmlFor="new-role"><select id="new-role" className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="doctor">Doctor</option><option value="admin">Administrator</option></select></Field>
        <Field label="Full name" htmlFor="new-name" error={errors.full_name}><input id="new-name" className="input" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
        <Field label="Email" htmlFor="new-email" error={errors.email}><input id="new-email" type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Initial password" htmlFor="new-password" error={errors.password}><input id="new-password" type="password" autoComplete="new-password" className="input" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        {msg && <div className="sm:col-span-2"><ErrorBox message={msg} /></div>}
        <div className="sm:col-span-2"><button className="btn-primary" disabled={busy}>{busy ? "Creating…" : "Create account"}</button></div>
      </form>
    </Card>
  );
}
