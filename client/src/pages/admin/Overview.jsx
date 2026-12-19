/**
 * pages/admin/Overview.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the administrator's one page. Three jobs, matching the three admin
 * endpoints:
 *
 *   1. show every patient and every doctor with their counts
 *   2. create a doctor account
 *   3. switch any account on or off
 *
 * What is deliberately missing: any symptom text or model output. An admin
 * manages access, not care, so the clinical record never reaches this page.
 */

import { useCallback, useEffect, useState } from 'react';
import { endpoints } from '../../api.js';
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Spinner, StatCard } from '../../components/ui.jsx';
import { formatDate, formatDateTime, formatRelative } from '../../format.js';

export default function AdminOverview() {
  // The dashboard payload, plus the loading and error state every page has.
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // The create-doctor form: three fields, a message, and a submitting flag.
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const [formError, setFormError] = useState('');
  const [formFields, setFormFields] = useState({});
  const [createdMessage, setCreatedMessage] = useState('');
  const [saving, setSaving] = useState(false);

  // Which account row is mid-request, so its button can show progress alone.
  const [busyId, setBusyId] = useState('');
  const [rowError, setRowError] = useState('');

  /** Fetch the dashboard. Called on mount and after any change. */
  const load = useCallback(async () => {
    setError('');
    try {
      const response = await endpoints.adminOverview();
      setData(response);
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /** Switch one account on or off, then refresh the counts. */
  async function toggleStatus(user) {
    setBusyId(user.id);
    setRowError('');
    try {
      await endpoints.adminSetStatus(user.id, !user.isActive);
      await load();
    } catch (apiError) {
      setRowError(apiError.message);
    } finally {
      setBusyId('');
    }
  }

  /** Create a doctor from the form, then clear it and refresh the list. */
  async function handleCreate(event) {
    event.preventDefault();
    setFormError('');
    setFormFields({});
    setCreatedMessage('');
    setSaving(true);
    try {
      const response = await endpoints.adminCreateDoctor({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      setCreatedMessage(`${response.user.fullName} can now sign in as a doctor with ${response.user.email}.`);
      setForm({ fullName: '', email: '', password: '' });
      await load();
    } catch (apiError) {
      setFormError(apiError.message);
      setFormFields(apiError.fields || {});
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Spinner label="Loading accounts…" />;
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return null;

  const { totals, patients, doctors, admins } = data;

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Accounts</h1>
          <p className="page-sub">Who can use this deployment, and what they have recorded.</p>
        </div>
      </header>

      <div className="stat-grid">
        <StatCard label="Patients" value={totals.patients} hint={`${totals.activePatients} active`} />
        <StatCard label="Doctors" value={totals.doctors} hint={`${totals.activeDoctors} active`} />
        <StatCard label="Entries" value={totals.entries} hint="logged by patients" />
        <StatCard label="Model runs" value={totals.assessments} hint="saved assessments" />
      </div>

      {rowError && <Alert tone="danger">{rowError}</Alert>}

      <Card title="Patients" subtitle="Every patient account. Switching one off keeps its records and blocks sign-in.">
        {patients.length === 0 ? (
          <EmptyState title="No patients yet">A patient appears here after they register.</EmptyState>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Patient ID</th>
                <th>Entries</th>
                <th>Last entry</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {patients.map((patient) => (
                <tr key={patient.id}>
                  <td>
                    <strong>{patient.fullName}</strong>
                    <div className="muted">{patient.email}</div>
                  </td>
                  <td>{patient.patientCode || '—'}</td>
                  <td>{patient.totalEntries}</td>
                  <td>{patient.lastEntryAt ? formatRelative(patient.lastEntryAt) : '—'}</td>
                  <td>
                    {patient.isActive ? <Badge tone="neutral">Active</Badge> : <Badge tone="danger">Switched off</Badge>}
                  </td>
                  <td>
                    <Button
                      variant={patient.isActive ? 'ghost' : 'primary'}
                      loading={busyId === patient.id}
                      onClick={() => toggleStatus(patient)}
                    >
                      {patient.isActive ? 'Switch off' : 'Switch on'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Doctors" subtitle="Clinical accounts. Doctors read every patient's record.">
        {doctors.length === 0 ? (
          <EmptyState title="No doctors yet">Create one below.</EmptyState>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Doctor</th>
                <th>Created</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {doctors.map((doctor) => (
                <tr key={doctor.id}>
                  <td>
                    <strong>{doctor.fullName}</strong>
                    <div className="muted">{doctor.email}</div>
                  </td>
                  <td>{formatDate(doctor.createdAt)}</td>
                  <td>{doctor.isActive ? <Badge tone="neutral">Active</Badge> : <Badge tone="danger">Switched off</Badge>}</td>
                  <td>
                    <Button
                      variant={doctor.isActive ? 'ghost' : 'primary'}
                      loading={busyId === doctor.id}
                      onClick={() => toggleStatus(doctor)}
                    >
                      {doctor.isActive ? 'Switch off' : 'Switch on'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Create a doctor" subtitle="Doctors cannot register themselves; an admin creates the account.">
        {createdMessage && <Alert tone="success">{createdMessage}</Alert>}
        {formError && <Alert tone="danger">{formError}</Alert>}
        <form className="form" onSubmit={handleCreate}>
          <Field label="Full name" htmlFor="doctor-name" error={formFields.fullName}>
            <Input
              id="doctor-name"
              value={form.fullName}
              onChange={(event) => setForm({ ...form, fullName: event.target.value })}
              placeholder="Dr. Ravi Menon"
              required
            />
          </Field>
          <Field label="Email" htmlFor="doctor-email" error={formFields.email}>
            <Input
              id="doctor-email"
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              placeholder="ravi@healthtrack.demo"
              required
            />
          </Field>
          <Field
            label="Temporary password"
            htmlFor="doctor-password"
            error={formFields.password}
            hint="At least 8 characters, with a letter and a digit. Share it with them and ask them to change it."
          >
            <Input
              id="doctor-password"
              type="text"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="Doctor1234"
              required
            />
          </Field>
          <div className="row-actions">
            <Button type="submit" loading={saving}>
              Create doctor
            </Button>
          </div>
        </form>
      </Card>

      <Card title="Admins" subtitle="Accounts that manage access. They cannot see clinical records.">
        <table className="table">
          <thead>
            <tr>
              <th>Admin</th>
              <th>Created</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {admins.map((admin) => (
              <tr key={admin.id}>
                <td>
                  <strong>{admin.fullName}</strong>
                  <div className="muted">{admin.email}</div>
                </td>
                <td>{formatDate(admin.createdAt)}</td>
                <td>
                  <Badge tone="neutral">Active</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">Admins are seeded, not created here. An admin cannot switch their own account off.</p>
      </Card>

      <p className="muted">Last loaded {formatDateTime(new Date().toISOString())}.</p>
    </div>
  );
}
