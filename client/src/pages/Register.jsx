/**
 * pages/Register.jsx
 * -----------------------------------------------------------------------------
 * Purpose: create a patient account.
 *
 * The form mirrors the server's validation exactly, so the browser catches the
 * obvious mistakes first and the server catches everything else. Field errors
 * from the server are shown under the field they belong to.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Alert, Button, Field, Input, Select } from '../components/ui.jsx';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  // One object holds the form, which keeps the change handler tiny.
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    dateOfBirth: '',
    gender: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  /** Update one field without touching the rest. */
  function update(name) {
    return (event) => setForm((current) => ({ ...current, [name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    setSubmitting(true);
    try {
      await register({
        ...form,
        // An empty gender select must be left out, not sent as "".
        gender: form.gender || undefined,
        phone: form.phone || undefined,
      });
      navigate('/app/dashboard', { replace: true });
    } catch (apiError) {
      setError(apiError.message);
      setFieldErrors(apiError.fields || {});
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth">
      <aside className="auth-brand">
        <div className="auth-brand-inner">
          <p className="auth-kicker">HealthTrack</p>
          <h1>Start tracking in about a minute.</h1>
          <p className="auth-lede">
            You get a patient ID, a private history, a trend chart and plain-language insights. A doctor you share your ID
            with can follow the same record.
          </p>
        </div>
        <p className="auth-foot">Demo project. Synthetic data only. Not a certified medical product.</p>
      </aside>

      <main className="auth-form-panel">
        <form className="auth-form" onSubmit={handleSubmit}>
          <h2>Create your account</h2>
          <p className="auth-sub">Patients register here. Doctor accounts are created by the clinic.</p>

          {error && <Alert tone="danger">{error}</Alert>}

          <Field label="Full name" htmlFor="fullName" error={fieldErrors.fullName}>
            <Input id="fullName" value={form.fullName} onChange={update('fullName')} required />
          </Field>

          <Field label="Email" htmlFor="email" error={fieldErrors.email}>
            <Input id="email" type="email" autoComplete="email" value={form.email} onChange={update('email')} required />
          </Field>

          <div className="field-row">
            <Field label="Date of birth" htmlFor="dateOfBirth" error={fieldErrors.dateOfBirth}>
              <Input id="dateOfBirth" type="date" value={form.dateOfBirth} onChange={update('dateOfBirth')} required />
            </Field>

            <Field label="Gender (optional)" htmlFor="gender" error={fieldErrors.gender}>
              <Select id="gender" value={form.gender} onChange={update('gender')}>
                <option value="">Prefer not to say</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="non-binary">Non-binary</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </Select>
            </Field>
          </div>

          <Field label="Phone (optional)" htmlFor="phone" error={fieldErrors.phone}>
            <Input id="phone" value={form.phone} onChange={update('phone')} placeholder="+91 90000 00000" />
          </Field>

          <div className="field-row">
            <Field
              label="Password"
              htmlFor="password"
              error={fieldErrors.password}
              hint="At least 8 characters, with a letter and a digit."
            >
              <Input id="password" type="password" autoComplete="new-password" value={form.password} onChange={update('password')} required />
            </Field>

            <Field label="Confirm password" htmlFor="confirmPassword" error={fieldErrors.confirmPassword}>
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={update('confirmPassword')}
                required
              />
            </Field>
          </div>

          <Button type="submit" loading={submitting} className="btn-block">
            Create account
          </Button>

          <p className="auth-switch">
            Already registered? <Link to="/login">Sign in</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
