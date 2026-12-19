/**
 * pages/doctor/Overview.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the clinic's home page, the same shape the original HealthTrack had.
 *
 * What is on it, and why:
 *   - headline numbers: patients, entries, new registrations, what needs review
 *   - a 14-day trend, so "is this getting worse" has an answer on one screen
 *   - the review queue (severity at or above the threshold) and the rule alerts
 *     (an explicit red-flag phrase in the patient's own words)
 *   - symptom frequency and the severity mix across the clinic
 *
 * The review queue is the point of the page: it is a work list, not a dashboard
 * of vanity numbers.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { endpoints } from '../../api.js';
import { Alert, Badge, Card, EmptyState, SeverityPill, Spinner, StatCard } from '../../components/ui.jsx';
import { formatRelative } from '../../format.js';

/** A tiny inline bar, used for the frequency and severity-mix lists. */
function Bar({ value, max, tone = 'default' }) {
  const percent = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className={`mini-bar mini-bar-${tone}`}>
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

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

  const { metrics, dailyTrend, recentActivity, reviewQueue, ruleAlerts, symptomFrequency, severityDistribution, notes } = data;
  const trendMax = Math.max(1, ...dailyTrend.map((day) => day.entries));
  const frequencyMax = Math.max(1, ...(symptomFrequency || []).map((row) => row.count));

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Clinic overview</h1>
          <p className="page-sub">Every patient record in this deployment, last {metrics.windowDays} days in focus.</p>
        </div>
        <Link className="btn btn-primary" to="/clinic/patients?flag=high_severity">Review high severity</Link>
      </header>

      <div className="stat-grid">
        <StatCard label="Patients" value={metrics.totalPatients} hint={`${metrics.activePatients} active · ${metrics.newPatients7Days} new this week`} />
        <StatCard label="Entries" value={metrics.totalEntries} hint={`${metrics.entriesInWindow} in the last ${metrics.windowDays} days`} />
        <StatCard
          label="Need review"
          value={metrics.patientsWithHighSeverity}
          hint={`${metrics.highSeverityEntries} entries at ${metrics.highSeverityThreshold}+`}
          tone={metrics.patientsWithHighSeverity > 0 ? 'danger' : 'default'}
        />
        <StatCard label="Rule alerts" value={metrics.ruleAlertEntries} hint="red-flag phrases matched" tone={metrics.ruleAlertEntries > 0 ? 'warning' : 'default'} />
      </div>

      <Card title={`Entries per day, last ${metrics.windowDays} days`} subtitle="Bars are entries; the number under each is the average severity that day.">
        <div className="trend-bars">
          {dailyTrend.map((day) => (
            <div key={day.date} className="trend-bar">
              <div className="trend-bar-track">
                <div className="trend-bar-fill" style={{ height: `${(day.entries / trendMax) * 100}%` }} />
              </div>
              <span className="trend-bar-label">{day.date.slice(5)}</span>
              <span className="trend-bar-value">{day.averageSeverity === null ? '—' : day.averageSeverity}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Review queue" subtitle={notes.reviewQueue}>
        {reviewQueue.length === 0 ? (
          <EmptyState title="Nothing to review">No entry in the window reached the severity threshold.</EmptyState>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Symptom</th>
                <th>Severity</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {reviewQueue.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <Link to={`/clinic/patients/${entry.patientCode}`}>{entry.patientName}</Link>
                  </td>
                  <td>{entry.description}</td>
                  <td><SeverityPill value={entry.severity} /></td>
                  <td>{formatRelative(entry.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Rule alerts" subtitle={notes.ruleAlerts}>
        {ruleAlerts.length === 0 ? (
          <EmptyState title="No red-flag phrases">No entry in the window matched an emergency phrase.</EmptyState>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Symptom</th>
                <th>Flags</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {ruleAlerts.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <Link to={`/clinic/patients/${entry.patientCode}`}>{entry.patientName}</Link>
                  </td>
                  <td>{entry.description}</td>
                  <td>
                    {entry.safetyFlags.map((flag) => (
                      <Badge key={flag.code} tone="danger">{flag.label}</Badge>
                    ))}
                  </td>
                  <td>{formatRelative(entry.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <div className="grid-2">
        <Card title="Most frequent symptoms" subtitle="Across every entry in the deployment.">
          {symptomFrequency.length === 0 ? (
            <EmptyState title="No entries yet" />
          ) : (
            <ul className="bar-list">
              {symptomFrequency.map((row) => (
                <li key={row.symptom}>
                  <span className="bar-list-label">{row.symptom}</span>
                  <Bar value={row.count} max={frequencyMax} />
                  <span className="bar-list-value">{row.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Severity mix" subtitle="How many entries sit in each band.">
          <ul className="bar-list">
            {(severityDistribution?.bands || []).map((band) => (
              <li key={band.band}>
                <span className="bar-list-label">{band.band}</span>
                <Bar value={band.count} max={Math.max(1, ...severityDistribution.bands.map((b) => b.count))} tone="severity" />
                <span className="bar-list-value">{band.count}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Recent activity" subtitle="The newest entries across all patients.">
        {recentActivity.length === 0 ? (
          <EmptyState title="No entries yet">Once a patient logs a symptom it appears here.</EmptyState>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Symptom</th>
                <th>Severity</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {recentActivity.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <Link to={`/clinic/patients/${entry.patientCode}`}>{entry.patientName}</Link>
                  </td>
                  <td>{entry.description}</td>
                  <td><SeverityPill value={entry.severity} /></td>
                  <td>{formatRelative(entry.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
