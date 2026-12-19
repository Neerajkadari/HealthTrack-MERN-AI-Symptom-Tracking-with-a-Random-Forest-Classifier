import { CheckCircle2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, errMsg } from "../../api";
import { useAuth } from "../../auth";
import { FlagList } from "../../components/shared";
import { Card, Field, useToast } from "../../components/ui";
import type { Symptom } from "../../types";

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

export default function Record() {
  const { user } = useAuth();
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("");
  const [duration, setDuration] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<{ description?: string; severity?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Symptom | null>(null);
  const requestId = useRef(newId());
  const { toast, node } = useToast();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setServerError(null); setSaved(null);
    const errs: typeof errors = {};
    if (!description.trim()) errs.description = "Describe your symptom.";
    else if (description.trim().length > 500) errs.description = "Keep the description under 500 characters.";
    if (severity.trim() === "") errs.severity = "Enter a severity from 1 to 10.";
    else if (!/^\d+$/.test(severity.trim())) errs.severity = "Severity must be a whole number from 1 to 10.";
    else if (Number(severity) < 1 || Number(severity) > 10) errs.severity = "Severity must be between 1 and 10.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const r = await api<Symptom>(`/api/patients/${user!.patient_id}/symptoms`, {
        method: "POST",
        body: { description: description.trim(), severity: Number(severity), duration: duration.trim() || null, notes: notes.trim() || null, client_request_id: requestId.current },
      });
      setSaved(r);
      toast("Symptom saved to your history.");
      setDescription(""); setSeverity(""); setDuration(""); setNotes("");
      requestId.current = newId();
    } catch (err) {
      setServerError(errMsg(err));
      toast(errMsg(err), "error");
    } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div><h1 className="text-2xl font-bold text-navy-900">Record a symptom</h1><p className="mt-1 text-slate-600">Each submission is saved as a new entry with the current date and time.</p></div>
      {saved && (
        <div role="status" className="space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
          <div className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" />Saved: {saved.description} ({saved.severity}/10)</div>
          <FlagList flags={saved.safety_flags} />
          <div className="flex gap-4"><Link className="font-semibold underline" to="/patient/history">View history</Link><Link className="font-semibold underline" to="/patient">Back to dashboard</Link></div>
        </div>
      )}
      <Card>
        <form onSubmit={submit} noValidate className="space-y-5" aria-label="Symptom form">
          <Field label="What are you experiencing?" htmlFor="description" error={errors.description}>
            <input id="description" className="input" maxLength={600} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Headache, cough, back pain" aria-invalid={!!errors.description} />
          </Field>
          <Field label="Severity (1 = very mild, 10 = worst imaginable)" htmlFor="severity" error={errors.severity}>
            <input id="severity" inputMode="numeric" className="input max-w-[8rem]" value={severity} onChange={(e) => setSeverity(e.target.value)} placeholder="1 to 10" aria-invalid={!!errors.severity} />
          </Field>
          <Field label="How long? (optional)" htmlFor="duration"><input id="duration" className="input" maxLength={100} value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="e.g. 2 days" /></Field>
          <Field label="Additional notes (optional)" htmlFor="notes" hint={`${notes.length}/2000`}><textarea id="notes" rows={4} maxLength={2000} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          {serverError && <p role="alert" className="text-sm font-medium text-red-600">{serverError}</p>}
          <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save symptom"}</button>
        </form>
      </Card>
      {node}
    </div>
  );
}
