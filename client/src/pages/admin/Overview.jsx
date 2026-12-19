/**
 * pages/admin/Overview.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the administrator's landing page: what the system holds and what has
 * just happened in it.
 *
 * Account actions live on the Accounts page and the full history on the Audit log
 * page; this page is the summary that tells an admin whether anything needs their
 * attention. Like the original project's admin overview, it shows the newest audit
 * events, because "nothing unexpected happened" is the answer most days.
 *
 * No clinical content appears here. An admin manages access, not care.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { endpoints } from '../../api.js';
import { Alert, Badge, Card, EmptyState, Spinner, StatCard } from '../../components/ui.jsx';
import { formatDateTime, formatRelative } from '../../format.js';

export default function AdminOverview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    endpoints
      .adminOverview()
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
  }, []);

  if (loading) return <Spinner label="Loading accounts…" />;
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return null;

  const { totals, patients, doctors, admins, recentActivity } = data;

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Overview</h1>
          <p className="page-sub">Who can use this deployment, what they have recorded, and what just happened.</p>
        </div>
        <div className="row-actions">
          <Link className="btn btn-ghost" to="/admin/accounts">Manage accounts</Link>
          <Link className="btn btn-primary" to="/admin/audit">Open audit log</Link>
        </div>
      </header>

      <div className="stat-grid">
        <StatCard label="Patients" value={totals.patients} hint={`${totals.activePatients} active · ${totals.inactivePatients} off`} />
        <StatCard label="Doctors" value={totals.doctors} hint={`${totals.activeDoctors} active`} />
        <StatCard label="Admins" value={totals.admins} hint={`${totals.activeAdmins} active`} />
        <StatCard label="Entries" value={totals.entries} hint={`${totals.assessments} model runs`} />
      </div>

      <Card title="Recent system activity" subtitle={`${totals.auditEvents} audit events recorded in total.`}>
        {recentActivity.length === 0 ? (
          <EmptyState title="Nothing recorded yet">Sign-ins and account changes appear here as they happen.</EmptyState>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {recentActivity.map((event) => (
                <tr key={event.id}>
                  <td title={formatDateTime(event.createdAt)}>{formatRelative(event.createdAt)}</td>
                  <td>
                    {event.actorName || '—'}
                    <div className="muted">{event.actorRole}</div>
                  </td>
                  <td><code>{event.action}</code></td>
                  <td>{event.targetType ? `${event.targetType}${event.targetId ? ` · ${event.targetId}` : ''}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <div className="grid-2">
        <Card title="Patients" subtitle="Newest first. Full list on the Accounts page." actions={<Link to="/admin/accounts?role=patient">All patients</Link>}>
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Entries</th><th>Status</th></tr>
            </thead>
            <tbody>
              {patients.slice(0, 6).map((patient) => (
                <tr key={patient.id}>
                  <td>
                    <strong>{patient.fullName}</strong>
                    <div className="muted">{patient.patientCode || patient.email}</div>
                  </td>
                  <td>{patient.totalEntries}</td>
                  <td>{patient.isActive ? <Badge tone="neutral">Active</Badge> : <Badge tone="danger">Off</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Staff" subtitle="Doctors and admins." actions={<Link to="/admin/accounts?role=doctor">All staff</Link>}>
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Role</th><th>Status</th></tr>
            </thead>
            <tbody>
              {[...doctors, ...admins].map((staff) => (
                <tr key={staff.id}>
                  <td>
                    <strong>{staff.fullName}</strong>
                    <div className="muted">{staff.email}</div>
                  </td>
                  <td>{staff.role}</td>
                  <td>{staff.isActive ? <Badge tone="neutral">Active</Badge> : <Badge tone="danger">Off</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
