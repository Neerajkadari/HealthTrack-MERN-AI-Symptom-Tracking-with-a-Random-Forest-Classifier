import { Activity, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { errMsg } from "../api";
import { homeFor, useAuth } from "../auth";
import { Brand } from "../components/Brand";
import { ErrorBox } from "../components/ui";

const DEMO = [
  { label: "Patient", email: "patient@healthtrack.demo", password: "Patient1234", icon: UserRound },
  { label: "Doctor", email: "doctor@healthtrack.demo", password: "Doctor1234", icon: Stethoscope },
  { label: "Admin", email: "admin@healthtrack.demo", password: "Admin1234", icon: ShieldCheck },
];

export default function Login() {
  const { user, signIn, flash } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={homeFor(user.role)} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    setBusy(true);
    try { const u = await signIn(email.trim(), password); navigate(homeFor(u.role), { replace: true }); }
    catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-12 text-white lg:flex">
        <Brand light />
        <div>
          <Activity className="mb-6 h-10 w-10 text-teal-300" />
          <h1 className="max-w-md text-4xl font-bold leading-tight">Symptom tracking that clinicians can actually follow.</h1>
          <p className="mt-4 max-w-md text-navy-200">Patients log how they feel. Doctors see trends, repeated patterns and rule-based safety flags. Administrators keep accounts and audit history in order.</p>
        </div>
        <p className="max-w-md text-xs text-navy-300">Local assessment demo. Not a certified medical product. Synthetic data only.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Brand /></div>
          <h2 className="text-2xl font-bold text-navy-900">Sign in</h2>
          <p className="mt-1 text-sm text-slate-600">Patients, doctors and administrators sign in here.</p>
          {flash && <div role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{flash}</div>}
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div><label htmlFor="email" className="label">Email</label><input id="email" type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div><label htmlFor="password" className="label">Password</label><input id="password" type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            {error && <ErrorBox message={error} />}
            <button className="btn-primary w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <p className="mt-4 text-sm text-slate-600">New patient? <Link to="/register" className="font-semibold text-teal-700 hover:underline">Create an account</Link></p>
          <div className="mt-8 rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Demo accounts (synthetic data)</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {DEMO.map(({ label, email: em, password: pw, icon: Icon }) => (
                <button key={label} type="button" className="btn-ghost flex-col !gap-1 !py-3" onClick={() => { setEmail(em); setPassword(pw); setError(null); }}>
                  <Icon className="h-5 w-5 text-teal-700" />Fill {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
