/**
 * pages/patient/Dashboard.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the patient's home page. Four headline numbers, the severity trend,
 * the most recent entries and the plain-language pattern notes.
 *
 * Data: four API calls, run together with Promise.all so the page waits once
 * instead of four times.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { endpoints } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import TrendChart from '../../components/TrendChart.jsx';
import { Alert, Badge, Card, EmptyState, SeverityPill, Spinner, StatCard } from '../../components/ui.jsx';
import { formatDateTime, formatRelative } from '../../format.js';

export default function Dashboard() {
  const { user } = useAuth();

  // One state object for the four responses, plus loading and error flags.
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        // All four requests are independent, so they go out together.
        const [summary, trend, insights, recent] = await Promise.all([
          endpoints.analytics('summary'),
          endpoints.analytics('severity-trend'),
          endpoints.analytics('insights'),
          endpoints.entries('?limit=5'),
        ]);
        if (cancelled) return;
        setData({ summary, trend: trend.points, insights: insights.insights, recent: recent.entries });
      } catch (apiError) {
        if (!cancelled) setError(apiError.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <Spinner label="Loading your dashboard…" />;
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return null;

  const { summary, trend, insights, recent } = data;

  return (
    <div className="stack">
      {/* Page heading, with the patient ID the doctor uses to find this record */}
      <header className="page-head">
        <div>
          <h1>Welcome back, {user.fullName.split(' ')[0]}</h1>
          <p className="page-sub">Here is how your recent symptoms look.</p>
        </div>
        <div className="id-chip">
          <span>Your patient ID</span>
          <strong>{user.patientCode}</strong>
        </div>
      </header>

      {/* The four headline numbers */}
      <div className="stat-grid">
        <StatCard label="Total entries" value={summary.totalEntries} hint="All time" />
        <StatCard
          label="Latest severity"
          value={summary.latestSeverity ? `${summary.latestSeverity}/10` : '—'}
          hint={summary.latestDescription || 'No entries yet'}
          tone={summary.latestSeverity >= 7 ? 'danger' : 'default'}
        />
        <StatCard
          label="Last 7 days"
          value={summary.entriesLast7Days}
          hint={summary.averageSeverityLast7Days ? `average ${summary.averageSeverityLast7Days}/10` : 'no entries this week'}
        />
        <StatCard label="Needs review" value={summary.highSeverityEntries} hint={`severity ${summary.highSeverityThreshold} or above`} />
      </div>

      {/* The trend chart */}
      <Card
        title="Severity trend"
        subtitle="Each point is one entry. The dashed line marks the level worth mentioning to a doctor."
        actions={<Link className="btn btn-primary" to="/app/record">Record a symptom</Link>}
      >
        <TrendChart points={trend} threshold={summary.highSeverityThreshold} />
      </Card>

      <div className="grid-2">
        {/* Recent entries */}
        <Card title="Recent entries" actions={<Link to="/app/history">View all</Link>}>
          {recent.length === 0 ? (
            <EmptyState title="Nothing logged yet" action={<Link className="btn btn-primary" to="/app/record">Record your first symptom</Link>}>
              Your history starts with the first entry.
            </EmptyState>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Symptom</th>
                  <th>Severity</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      {entry.description}
                      {entry.safetyFlags.length > 0 && <Badge tone="danger">rule</Badge>}
                    </td>
                    <td><SeverityPill value={entry.severity} /></td>
                    <td title={formatDateTime(entry.createdAt)}>{formatRelative(entry.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        {/* Plain-language notes computed from the entries */}
        <Card title="Pattern notes" subtitle="Plain counts from your own entries. Not a diagnosis.">
          {insights.length === 0 ? (
            <p className="muted">Log a few entries and patterns will appear here.</p>
          ) : (
            <ul className="notes">
              {insights.map((note, index) => (
                <li key={index} className={`note note-${note.type}`}>
                  {note.text}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
