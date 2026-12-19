/**
 * pages/patient/Dashboard.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the patient's home page. The headline numbers, a red-flag banner when
 * an entry matched an emergency phrase, the severity trend, the most recent
 * entries and the plain-language pattern notes.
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

      {/* A patient with no entries gets one clear starting point instead of a
          page of zeros. This is the empty state the original project showed. */}
      {summary.totalEntries === 0 ? (
        <Card title="Nothing logged yet" subtitle="Your dashboard fills in as soon as you record something.">
          <div className="empty-start">
            <p className="empty-title">Start with one symptom</p>
            <p className="muted">
              Describe what you feel in your own words, and set how bad it is from 1 to 10. HealthTrack keeps the entry,
              draws your trend, and flags anything that looks like an emergency.
            </p>
            <Link className="btn btn-primary" to="/app/record">Record your first symptom</Link>
          </div>
        </Card>
      ) : (
        <>
      {/* The headline numbers */}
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
        <StatCard
          label="Last entry"
          value={summary.latestEntryAt ? formatDateTime(summary.latestEntryAt) : '—'}
          hint={summary.latestEntryAt ? formatRelative(summary.latestEntryAt) : 'nothing logged yet'}
        />
      </div>

      {/* The red-flag banner the original had. The rules run on the patient's own
          words, separately from the model, so an emergency phrase is never hidden
          behind a score. */}
      {summary.redFlagEntries > 0 && (
        <Alert tone="danger" title="One of your entries mentions a warning sign">
          {summary.redFlagEntries === 1 ? 'One entry mentions' : `${summary.redFlagEntries} entries mention`} a warning
          sign, such as chest pain or trouble breathing. If you are unwell right now, contact your local emergency
          number or a clinician. Your doctor sees the same flag.
        </Alert>
      )}

      {/* The trend chart */}
      <Card
        title="Severity trend"
        subtitle="Each point is one entry. The dashed line marks the level worth mentioning to a doctor."
        actions={<Link className="btn btn-primary" to="/app/record">Record a symptom</Link>}
      >
        <TrendChart points={trend} threshold={summary.highSeverityThreshold} />
      </Card>

        </>
      )}

      {/* With no entries yet, the empty state above is the whole page: an empty
          "Recent entries" table and an empty "Pattern notes" list would only add
          two more boxes saying nothing. */}
      {summary.totalEntries > 0 && (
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
                  <th>Duration</th>
                  <th>Notes</th>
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
                    <td className="muted">{entry.duration || '—'}</td>
                    <td className="muted">{entry.notes || '—'}</td>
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
      )}
    </div>
  );
}
