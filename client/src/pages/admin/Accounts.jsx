/**
 * pages/admin/Accounts.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the account table an administrator actually works from.
 *
 * Three tabs (patients, doctors, admins), a search box, paging, and the four
 * actions an admin needs:
 *   - create a doctor or an admin
 *   - rename an account
 *   - switch an account on or off
 *   - move a staff account between doctor and admin
 *
 * Every action writes an audit row on the server, so nothing here happens without
 * a record of who did it.
 *
 * The tab, the search text and the page all live in the URL, so a filtered view
 * can be reloaded or sent to another admin.
 */

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth.jsx';
import { endpoints } from '../../api.js';
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Select, Spinner } from '../../components/ui.jsx';
import { formatDate } from '../../format.js';

const TABS = [
  ['patient', 'Patients'],
  ['doctor', 'Doctors'],
  ['admin', 'Admins'],
];

export default function AdminAccounts() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // The URL is the single source of truth for the view.
  const role = TABS.some(([key]) => key === searchParams.get('role')) ? searchParams.get('role') : 'patient';
  const query = searchParams.get('q') || '';
  const page = Number(searchParams.get('page')) || 1;

  const [searchText, setSearchText] = useState(query);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Which row is mid-request, so only that row's buttons show progress.
  const [busyId, setBusyId] = useState('');

  // The create form: collapsed until asked for.
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ role: 'doctor', fullName: '', email: '', password: '' });
  const [formError, setFormError] = useState('');
  const [formFields, setFormFields] = useState({});
  const [creating, setCreating] = useState(false);

  /** Change one part of the view and go back to page 1. */
  function setView(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  }

  // Debounce the search box so a request is not sent on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchText !== query) setView('q', searchText.trim());
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  /** Load the current page of accounts. */
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ role, page: String(page), pageSize: '10' });
    if (query) params.set('q', query);
    endpoints
      .adminAccounts(`?${params.toString()}`)
      .then((response) => {
        if (!cancelled) setData(response);
      })
      .catch((apiError) => {
        if (!cancelled) setError(apiError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [role, query, page]);

  /** Re-run the current query after a change. */
  function reload() {
    const params = new URLSearchParams({ role, page: String(page), pageSize: '10' });
    if (query) params.set('q', query);
    return endpoints.adminAccounts(`?${params.toString()}`).then(setData);
  }

  /** Switch one account on or off. */
  async function toggleActive(account) {
    setBusyId(account.id);
    setError('');
    setNotice('');
    try {
      await endpoints.adminUpdateAccount(account.role, account.id, { isActive: !account.isActive });
      setNotice(`${account.fullName} is now ${account.isActive ? 'switched off' : 'active'}.`);
      await reload();
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setBusyId('');
    }
  }

  /** Rename an account, using a prompt so the table stays simple. */
  async function rename(account) {
    const nextName = window.prompt('New name for this account', account.fullName);
    if (!nextName || nextName.trim() === account.fullName) return;
    setBusyId(account.id);
    setError('');
    setNotice('');
    try {
      await endpoints.adminUpdateAccount(account.role, account.id, { fullName: nextName.trim() });
      setNotice('Name updated.');
      await reload();
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setBusyId('');
    }
  }

  /** Move a staff account between doctor and admin. */
  async function changeRole(account) {
    const nextRole = account.role === 'doctor' ? 'admin' : 'doctor';
    if (!window.confirm(`Make ${account.fullName} a${nextRole === 'admin' ? 'n admin' : ' doctor'}?`)) return;
    setBusyId(account.id);
    setError('');
    setNotice('');
    try {
      await endpoints.adminChangeRole(account.role, account.id, nextRole);
      setNotice(`${account.fullName} is now a${nextRole === 'admin' ? 'n admin' : ' doctor'}.`);
      await reload();
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setBusyId('');
    }
  }

  /** Create a doctor or an admin from the form. */
  async function handleCreate(event) {
    event.preventDefault();
    setFormError('');
    setFormFields({});
    setNotice('');
    setCreating(true);
    try {
      const response = await endpoints.adminCreateAccount({
        role: form.role,
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      setNotice(`${response.user.fullName} can now sign in as a ${response.user.role} with ${response.user.email}.`);
      setForm({ role: form.role, fullName: '', email: '', password: '' });
      setShowForm(false);
      await reload();
    } catch (apiError) {
      setFormError(apiError.message);
      setFormFields(apiError.fields || {});
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Accounts</h1>
          <p className="page-sub">Create staff accounts, rename them, switch them on or off.</p>
        </div>
        <Button onClick={() => setShowForm((open) => !open)}>{showForm ? 'Close form' : 'Create staff account'}</Button>
      </header>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}

      {showForm && (
        <Card title="New staff account" subtitle="Share the password with the person securely. It is never shown again.">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <form className="form" onSubmit={handleCreate}>
            <Field label="Account type" htmlFor="new-role">
              <Select id="new-role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
                <option value="doctor">Doctor</option>
                <option value="admin">Admin</option>
              </Select>
            </Field>
            <Field label="Full name" htmlFor="new-name" error={formFields.fullName}>
              <Input id="new-name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required />
            </Field>
            <Field label="Email" htmlFor="new-email" error={formFields.email}>
              <Input id="new-email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
            </Field>
            <Field
              label="Temporary password"
              htmlFor="new-password"
              error={formFields.password}
              hint="At least 8 characters, with a letter and a digit."
            >
              <Input id="new-password" type="text" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required />
            </Field>
            <div className="row-actions">
              <Button type="submit" loading={creating}>Create account</Button>
            </div>
          </form>
        </Card>
      )}

      <Card
        title="All accounts"
        subtitle="Patients register themselves. Doctors and admins are created here."
        actions={
          <div className="row-actions">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`tab ${role === key ? 'tab-active' : ''}`}
                onClick={() => setView('role', key)}
              >
                {label}
              </button>
            ))}
          </div>
        }
      >
        <div className="row-actions" style={{ marginBottom: 14 }}>
          <Input
            placeholder="Search by name, email or patient ID"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            style={{ maxWidth: 320 }}
          />
        </div>

        {loading ? (
          <Spinner label="Loading accounts…" />
        ) : !data || data.items.length === 0 ? (
          <EmptyState title="No accounts found">{query ? 'Try a different search.' : 'Nothing in this tab yet.'}</EmptyState>
        ) : (
          <>
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  {role === 'patient' && <th>Patient ID</th>}
                  <th>Created</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((account) => {
                  const isSelf = account.id === user?.id;
                  return (
                    <tr key={account.id}>
                      <td><strong>{account.fullName}</strong></td>
                      <td>{account.email}</td>
                      {role === 'patient' && <td>{account.patientCode || '—'}</td>}
                      <td>{formatDate(account.createdAt)}</td>
                      <td>{account.isActive ? <Badge tone="neutral">Active</Badge> : <Badge tone="danger">Switched off</Badge>}</td>
                      <td>
                        <div className="row-actions">
                          <Button variant="ghost" loading={busyId === account.id} onClick={() => rename(account)}>Rename</Button>
                          <Button
                            variant={account.isActive ? 'ghost' : 'primary'}
                            loading={busyId === account.id}
                            disabled={isSelf}
                            title={isSelf ? 'You cannot switch your own account off' : undefined}
                            onClick={() => toggleActive(account)}
                          >
                            {account.isActive ? 'Switch off' : 'Switch on'}
                          </Button>
                          {role !== 'patient' && (
                            <Button
                              variant="ghost"
                              loading={busyId === account.id}
                              disabled={isSelf}
                              title={isSelf ? 'You cannot change your own role' : undefined}
                              onClick={() => changeRole(account)}
                            >
                              Make {account.role === 'doctor' ? 'admin' : 'doctor'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="row-actions" style={{ marginTop: 14, justifyContent: 'space-between' }}>
              <span className="muted">
                Page {data.page} of {data.pages} · {data.total} account{data.total === 1 ? '' : 's'}
              </span>
              <div className="row-actions">
                <Button variant="ghost" disabled={data.page <= 1} onClick={() => setView('page', String(data.page - 1))}>Previous</Button>
                <Button variant="ghost" disabled={data.page >= data.pages} onClick={() => setView('page', String(data.page + 1))}>Next</Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
