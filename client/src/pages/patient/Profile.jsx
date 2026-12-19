/**
 * pages/patient/Profile.jsx
 * -----------------------------------------------------------------------------
 * Purpose: view and edit the details a patient owns.
 *
 * The email and the patient ID are shown but not editable: the email is the login
 * identity and the patient ID is the reference a doctor uses. Changing either
 * would need its own flow, so this page does not pretend to offer one.
 */

import { useState } from 'react';
import { endpoints } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Alert, Button, Card, Field, Input, Select } from '../../components/ui.jsx';
import { formatDate } from '../../format.js';

export default function Profile() {
  const { user, updateUser } = useAuth();

  // The editable fields start from the signed-in user.
  const [form, setForm] = useState({
    fullName: user.fullName || '',
    phone: user.phone || '',
    gender: user.gender || '',
    dateOfBirth: user.dateOfBirth || '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  /** Update one field. */
  function update(name) {
    return (event) => setForm((current) => ({ ...current, [name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setFieldErrors({});
    setSaving(true);
    try {
      const response = await endpoints.updateProfile({
        fullName: form.fullName,
        phone: form.phone || null,
        gender: form.gender || undefined,
        dateOfBirth: form.dateOfBirth,
      });
      // Keep the header name in sync with what was just saved.
      updateUser({ ...user, ...response.profile });
      setMessage('Profile saved.');
    } catch (apiError) {
      setError(apiError.message);
      setFieldErrors(apiError.fields || {});
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Profile</h1>
          <p className="page-sub">These details appear on your record.</p>
        </div>
      </header>

      <div className="grid-2">
        <Card title="Your details">
          <form className="form" onSubmit={handleSubmit}>
            {message && <Alert tone="success">{message}</Alert>}
            {error && <Alert tone="danger">{error}</Alert>}

            <Field label="Full name" htmlFor="fullName" error={fieldErrors.fullName}>
              <Input id="fullName" value={form.fullName} onChange={update('fullName')} required />
            </Field>

            <Field label="Phone" htmlFor="phone" error={fieldErrors.phone}>
              <Input id="phone" value={form.phone} onChange={update('phone')} placeholder="+91 90000 00000" />
            </Field>

            <div className="field-row">
              <Field label="Date of birth" htmlFor="dateOfBirth" error={fieldErrors.dateOfBirth}>
                <Input id="dateOfBirth" type="date" value={form.dateOfBirth} onChange={update('dateOfBirth')} />
              </Field>

              <Field label="Gender" htmlFor="gender" error={fieldErrors.gender}>
                <Select id="gender" value={form.gender} onChange={update('gender')}>
                  <option value="">Not set</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="non-binary">Non-binary</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </Select>
              </Field>
            </div>

            <div className="row-actions">
              <Button type="submit" loading={saving}>Save changes</Button>
            </div>
          </form>
        </Card>

        <Card title="Account">
          <dl className="facts">
            <div><dt>Patient ID</dt><dd>{user.patientCode}</dd></div>
            <div><dt>Email</dt><dd>{user.email}</dd></div>
            <div><dt>Age</dt><dd>{user.age ?? '—'}</dd></div>
            <div><dt>Member since</dt><dd>{formatDate(user.createdAt)}</dd></div>
          </dl>
          <p className="muted">
            Your patient ID is what a doctor uses to find your record. Your email is your sign-in and cannot be changed
            here.
          </p>
        </Card>
      </div>
    </div>
  );
}
