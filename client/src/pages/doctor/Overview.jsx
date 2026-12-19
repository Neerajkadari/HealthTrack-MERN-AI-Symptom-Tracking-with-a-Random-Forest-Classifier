/**
 * pages/doctor/Overview.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the clinic's home page. How many patients, how many entries, how many
 * need review, and the newest entries across everyone.
 *
 * The "needs review" number is the point of this page: it is the work queue, not
 * a vanity metric.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { endpoints } from '../../api.js';
import { Alert, Badge, Card, EmptyState, SeverityPill, Spinner, StatCard } from '../../components/ui.jsx';
import { formatDateTime, formatRelative } from '../../format.js';

export default function DoctorOverview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    endpoints
      .doctorOverview()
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

  if (loading) return <Spinner label="Loading the clinic view…" />;
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return null;

  const { totals, recentEntries } = data;

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Clinic overview</h1>
          <p className="page-sub">Every patient record in this deployment.</p>
        </div>
        <Link className="btn btn-primary" to="/clinic/patients?flag=flagged">Review flagged patients</Link>
      </header>

      <div className="stat-grid">
        <StatCard label="Patients" value={totals.patients} hint={`${totals.activePatients} active`} />
        <StatCard label="Entries" value={totals.entries} hint={`${totals.entriesLast7Days} in the last 7 days`} />
        <StatCard
          label="Need review"
          value={totals.flaggedPatients}
          hint={`high severity or a safety rule`}
          tone={totals.flaggedPatients > 0 ? 'danger' : 'default'}
        />
        <StatCard label="Model runs" value={totals.assessments} hint="saved assessments" />
      </div>

      <Card title="Latest entries" subtitle="Across all patients, newest first.">
        {recentEntries.length === 0 ? (
          <EmptyState title="No entries yet">Once a patient logs a symptom it appears here.</EmptyState>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Symptom</th>
                <th>Severity</th>
                <th>Flags</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {recentEntries.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <Link to={`/clinic/patients/${entry.patientCode}`}>{entry.patientName}</Link>
                    <span className="mono muted"> {entry.patientCode}</span>
                  </td>
                  <td>{entry.description}</td>
                  <td><SeverityPill value={entry.severity} /></td>
                  <td>
                    {entry.safetyFlags.length === 0 ? (
                      <span className="muted">—</span>
                    ) : (
                      entry.safetyFlags.map((flag) => <Badge key={flag.code} tone="danger">{flag.label}</Badge>)
                    )}
                  </td>
                  <td title={formatDateTime(entry.createdAt)}>{formatRelative(entry.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
