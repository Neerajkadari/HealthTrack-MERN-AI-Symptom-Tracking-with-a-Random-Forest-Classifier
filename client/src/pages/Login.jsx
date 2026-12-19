/**
 * pages/Login.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the sign-in page for all three roles.
 *
 * One form, because the account row decides the portal: the server returns the
 * role with the token, and <Home> sends the user to the right side.
 *
 * The three "fill" buttons put the seeded demo credentials in the form. They are a
 * convenience for showing the project to someone; the accounts only exist after
 * the database has been seeded.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Alert, Button, Field, Input } from '../components/ui.jsx';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  // Form state: the two fields, an error message, and a submitting flag.
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  /** Send the credentials, then go to the portal for that role. */
  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      // The server decides the portal: the role comes back with the token.
      const home = user.role === 'doctor' ? '/clinic/overview' : user.role === 'admin' ? '/admin/overview' : '/app/dashboard';
      navigate(home, { replace: true });
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setSubmitting(false);
    }
  }

  /** Put the demo account in the form without signing in. */
  function fillDemo(kind) {
    if (kind === 'doctor') {
      setEmail('doctor@healthtrack.demo');
      setPassword('Doctor1234');
    } else if (kind === 'admin') {
      setEmail('admin@healthtrack.demo');
      setPassword('Admin1234');
    } else {
      setEmail('patient@healthtrack.demo');
      setPassword('Patient1234');
    }
    setError('');
  }

  return (
    <div className="auth">
      {/* Left panel: what the product is */}
      <aside className="auth-brand">
        <div className="auth-brand-inner">
          <p className="auth-kicker">HealthTrack</p>
          <h1>Symptom tracking that clinicians can actually follow.</h1>
          <p className="auth-lede">
            Patients log how they feel. Doctors see the history, the trend, repeated patterns and rule-based safety
            flags in one place.
          </p>
          <ul className="auth-points">
            <li>Patients: log a symptom in seconds, see your own trend.</li>
            <li>Doctors: every patient, the ones that need review first.</li>
            <li>Admins: create doctor accounts and switch any account on or off.</li>
            <li>Model: a Random Forest written in JavaScript, with its limits shown.</li>
          </ul>
        </div>
        <p className="auth-foot">Demo project. Synthetic data only. Not a certified medical product.</p>
      </aside>

      {/* Right panel: the form */}
      <main className="auth-form-panel">
        <form className="auth-form" onSubmit={handleSubmit}>
          <h2>Sign in</h2>
          <p className="auth-sub">Patients, doctors and admins sign in here.</p>

          {error && <Alert tone="danger">{error}</Alert>}

          <Field label="Email" htmlFor="email">
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>

          <Field label="Password" htmlFor="password">
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>

          <Button type="submit" loading={submitting} className="btn-block">
            Sign in
          </Button>

          <p className="auth-switch">
            New patient? <Link to="/register">Create an account</Link>
          </p>

          {/* Demo accounts, so the project can be shown without a real sign-up */}
          <div className="demo-box">
            <p className="demo-title">Demo accounts (seeded, synthetic data)</p>
            <div className="demo-actions">
              <button type="button" className="demo-btn" onClick={() => fillDemo('patient')}>
                Fill patient
              </button>
              <button type="button" className="demo-btn" onClick={() => fillDemo('doctor')}>
                Fill doctor
              </button>
              <button type="button" className="demo-btn" onClick={() => fillDemo('admin')}>
                Fill admin
              </button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
