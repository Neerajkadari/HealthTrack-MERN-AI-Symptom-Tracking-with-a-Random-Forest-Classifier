/**
 * pages/admin/Audit.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the audit log, newest first.
 *
 * Every security-relevant action in the API writes a row: sign-ins and failed
 * sign-ins, sign-outs, registrations, account creation, activation, renaming, role
 * changes, and a doctor opening a patient's record. This page is where those rows
 * are read, filtered by who acted and by action name.
 *
 * The log deliberately holds no clinical content, so reading it never exposes a
 * patient's symptoms.
 */

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { endpoints } from '../../api.js';
import { Alert, Badge, Button, Card, EmptyState, Input, Select, Spinner } from '../../components/ui.jsx';
import { formatDateTime } from '../../format.js';

const ACTOR_ROLES = [
  ['', 'Any actor'],
  ['patient', 'Patients'],
  ['doctor', 'Doctors'],
  ['admin', 'Admins'],
  ['anonymous', 'Anonymous'],
];

export default function AdminAudit() {
  const [searchParams, setSearchParams] = useSearchParams();
  const actorRole = searchParams.get('actorRole') || '';
  const action = searchParams.get('action') || '';
  const page = Number(searchParams.get('page')) || 1;

  const [actionText, setActionText] = useState(action);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  /** Change one filter and go back to page 1. */
  function setView(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  }

  // Debounce the action filter the same way the search boxes do.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (actionText !== action) setView('action', actionText.trim());
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionText]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: '20' });
    if (actorRole) params.set('actorRole', actorRole);
    if (action) params.set('action', action);
    endpoints
      .adminAudit(`?${params.toString()}`)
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
  }, [actorRole, action, page]);

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Audit log</h1>
          <p className="page-sub">Who did what, newest first. No clinical content is recorded here.</p>
        </div>
      </header>

      {error && <Alert tone="danger">{error}</Alert>}

      <Card title="Events" subtitle="Filter by the kind of account that acted, or by action name.">
        <div className="row-actions" style={{ marginBottom: 14 }}>
          <Select value={actorRole} onChange={(event) => setView('actorRole', event.target.value)} style={{ maxWidth: 200 }}>
            {ACTOR_ROLES.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </Select>
          <Input
            placeholder="Action starts with… e.g. auth. or admin."
            value={actionText}
            onChange={(event) => setActionText(event.target.value)}
            style={{ maxWidth: 300 }}
          />
        </div>

        {loading ? (
          <Spinner label="Loading the audit log…" />
        ) : !data || data.items.length === 0 ? (
          <EmptyState title="No audit events match">Try clearing the filters.</EmptyState>
        ) : (
          <>
            <table className="table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((event) => (
                  <tr key={event.id}>
                    <td>{formatDateTime(event.createdAt)}</td>
                    <td>
                      {event.actorName || '—'}
                      <div className="muted">{event.actorRole}</div>
                    </td>
                    <td><code>{event.action}</code></td>
                    <td>{event.targetType ? `${event.targetType}${event.targetId ? ` · ${event.targetId}` : ''}` : '—'}</td>
                    <td>{event.detail || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="row-actions" style={{ marginTop: 14, justifyContent: 'space-between' }}>
              <span className="muted">
                Page {data.page} of {data.pages} · {data.total} event{data.total === 1 ? '' : 's'}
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
