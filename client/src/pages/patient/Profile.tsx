import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, errMsg } from "../../api";
import { Card, ErrorBox, Field, Spinner, fmtDate, useLoad, useToast } from "../../components/ui";
import type { Profile as P } from "../../types";

export default function Profile() {
  const { data, error, loading, reload } = useLoad(() => api<P>("/api/patients/me"), []);
  const [f, setF] = useState({ full_name: "", phone: "", gender: "", date_of_birth: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { toast, node } = useToast();
  useEffect(() => { if (data) setF({ full_name: data.full_name, phone: data.phone || "", gender: data.gender || "", date_of_birth: data.date_of_birth }); }, [data]);

  async function save(e: FormEvent) {
    e.preventDefault(); setErrors({});
    if (f.full_name.trim().length < 2) { setErrors({ full_name: "Enter your full name." }); return; }
    setBusy(true);
    try {
      await api("/api/patients/me", { method: "PATCH", body: { full_name: f.full_name, phone: f.phone || null, gender: f.gender || null, date_of_birth: f.date_of_birth } });
      toast("Profile updated."); reload();
    } catch (err) {
      if (err instanceof ApiError) { const m: Record<string, string> = {}; err.fields.forEach((x) => { m[x.field] = x.message; }); setErrors(m); }
      toast(errMsg(err), "error");
    } finally { setBusy(false); }
  }

  if (loading && !data) return <Spinner />;
  if (error || !data) return <ErrorBox message={error || "Could not load profile."} onRetry={reload} />;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-navy-900">Your profile</h1>
      <Card>
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div><dt className="text-xs font-semibold uppercase text-slate-500">Patient ID</dt><dd className="font-mono font-bold text-navy-900">{data.patient_id}</dd></div>
          <div><dt className="text-xs font-semibold uppercase text-slate-500">Email</dt><dd>{data.email}</dd></div>
          <div><dt className="text-xs font-semibold uppercase text-slate-500">Registered</dt><dd>{fmtDate(data.created_at)}</dd></div>
        </dl>
      </Card>
      <Card title="Edit details" subtitle="Your patient ID and email cannot be changed here.">
        <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Full name" htmlFor="pf_name" error={errors.full_name}><input id="pf_name" className="input" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field></div>
          <Field label="Date of birth" htmlFor="pf_dob" error={errors.date_of_birth}><input id="pf_dob" type="date" className="input" value={f.date_of_birth} onChange={(e) => setF({ ...f, date_of_birth: e.target.value })} /></Field>
          <Field label="Gender" htmlFor="pf_gender"><select id="pf_gender" className="input" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}><option value="">Prefer not to say</option><option value="female">Female</option><option value="male">Male</option><option value="non-binary">Non-binary</option></select></Field>
          <div className="sm:col-span-2"><Field label="Phone" htmlFor="pf_phone" error={errors.phone}><input id="pf_phone" className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field></div>
          <div className="sm:col-span-2"><button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></div>
        </form>
      </Card>
      {node}
    </div>
  );
}
