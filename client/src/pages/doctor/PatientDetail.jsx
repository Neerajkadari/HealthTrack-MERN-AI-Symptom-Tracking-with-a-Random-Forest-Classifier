/**
 * pages/doctor/PatientDetail.jsx
 * -----------------------------------------------------------------------------
 * Purpose: one patient's whole record on one page: profile, headline numbers,
 * trend, pattern notes, entries and the model result.
 *
 * The doctor can run the model here, which is the one write action a doctor has:
 * a doctor never edits a patient's entries.
 */

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { endpoints } from '../../api.js';
import TrendChart from '../../components/TrendChart.jsx';
import { Alert, Badge, Bar, Button, Card, ConfidenceNote, EmptyState, ScoreBar, SeverityPill, Spinner, StatCard } from '../../components/ui.jsx';
import { ScoreBars } from '../../components/charts.jsx';
import { formatDate, formatDateTime, formatGender, formatPercent, formatRelative } from '../../format.js';

export default function PatientDetail() {
  const { patientCode } = useParams();

  const [record, setRecord] = useState(null);
  const [entries, setEntries] = useState([]);
  const [trend, setTrend] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState('');
  const [ranAt, setRanAt] = useState(null);

  // Load the record, its entries and the trend in parallel.
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      endpoints.doctorPatient(patientCode),
      endpoints.doctorPatientEntries(patientCode, '?limit=15'),
      endpoints.doctorPatientAnalytics(patientCode, 'severity-trend'),
    ])
      .then(([recordResponse, entriesResponse, trendResponse]) => {
        if (cancelled) return;
        setRecord(recordResponse);
        setEntries(entriesResponse.entries);
        setTrend(trendResponse.points);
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
  }, [patientCode]);

  /** Run the model for this patient over their recent entries. */
  async function runAnalysis() {
    setRunError('');
    setRunning(true);
    try {
      const response = await endpoints.doctorRunAssessment(patientCode, {});
      // Put the new result at the top of the list already on the page.
      setRecord((current) => ({
        ...current,
        recentAssessments: [response.assessment, ...current.recentAssessments].slice(0, 3),
      }));
      setRanAt(new Date().toISOString());
    } catch (apiError) {
      setRunError(apiError.message);
    } finally {
      setRunning(false);
    }
  }

  if (loading) return <Spinner label="Loading the patient record…" />;
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!record) return null;

  const {
    patient,
    summary,
    insights,
    recentAssessments,
    safetyFlagEntries = [],
    frequency = [],
    severityDistribution = null,
    patterns = [],
  } = record;
  const latestAssessment = recentAssessments[0] || null;

  return (
    <div className="stack">
      {/* Header with the patient's identity */}
      <header className="page-head">
        <div>
          <Link to="/clinic/patients" className="back-link">← All patients</Link>
          <h1>{patient.fullName}</h1>
          <p className="page-sub">
            <span className="mono">{patient.patientCode}</span>
            {patient.age !== null && <> · {patient.age} years</>}
            {patient.gender && <> · {formatGender(patient.gender)}</>}
            {patient.dateOfBirth && <> · born {formatDate(patient.dateOfBirth)}</>}
          </p>
        </div>
        <Button onClick={runAnalysis} loading={running}>Run analysis</Button>
      </header>

      {/* The identity and contact facts the original put at the top of the record:
          a doctor phoning this patient needs them on the same screen. */}
      <Card>
        <dl className="facts facts-inline">
          <div><dt>Age</dt><dd>{patient.age ?? '—'}</dd></div>
          <div><dt>Gender</dt><dd>{formatGender(patient.gender) || '—'}</dd></div>
          <div><dt>Registered</dt><dd>{formatDate(patient.createdAt)}</dd></div>
          <div><dt>Status</dt><dd>{patient.isActive ? 'Active' : 'Switched off'}</dd></div>
          <div><dt>Email</dt><dd>{patient.email}</dd></div>
          <div><dt>Phone</dt><dd>{patient.phone || '—'}</dd></div>
        </dl>
      </Card>

      {runError && <Alert tone="warning" title="The model could not run">{runError}</Alert>}
      {ranAt && !runError && (
        <Alert tone="success" title="Analysis saved">
          A new result was saved at {formatDateTime(ranAt)}. The same entries give the same pattern, so a re-run can
          look identical.
        </Alert>
      )}

      <div className="stat-grid">
        <StatCard label="Entries" value={summary.totalEntries} hint={`${summary.entriesLast7Days} in the last 7 days`} />
        <StatCard
          label="Latest severity"
          value={summary.latestSeverity ? `${summary.latestSeverity}/10` : '—'}
          hint={summary.latestDescription || 'no entries'}
          tone={summary.latestSeverity >= 7 ? 'danger' : 'default'}
        />
        <StatCard label="Average severity" value={summary.averageSeverityAll ?? '—'} hint="all entries" />
        <StatCard
          label="High severity"
          value={summary.highSeverityEntries}
          hint={`${summary.highSeverityThreshold}/10 or above`}
          tone={summary.highSeverityEntries > 0 ? 'danger' : 'default'}
        />
        {/* Rules and the model are separate systems, so the counts stay separate. */}
        <StatCard
          label="Rule-flagged entries"
          value={summary.redFlagEntries}
          hint="explicit red-flag rules"
          tone={summary.redFlagEntries > 0 ? 'danger' : 'default'}
        />
      </div>

      <Card title="Severity trend" subtitle="Each point is one entry, oldest to newest.">
        <TrendChart points={trend} threshold={summary.highSeverityThreshold} />
      </Card>

      {/* The same three views the original showed on this record: what repeats,
          how often, and how the scores are spread. */}
      <div className="grid-2">
        <Card title="Symptom frequency" subtitle="Across every entry this patient has logged.">
          {frequency.length === 0 ? (
            <EmptyState title="No entries yet" />
          ) : (
            <ul className="bar-list">
              {frequency.map((row) => (
                <li key={row.symptom}>
                  <span className="bar-list-label">{row.symptom}</span>
                  <Bar value={row.count} max={Math.max(1, ...frequency.map((item) => item.count))} />
                  <span className="bar-list-value">{row.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Severity distribution" subtitle="One bar per score, then the three bands.">
          {!severityDistribution || severityDistribution.total === 0 ? (
            <EmptyState title="No entries yet" />
          ) : (
            <>
              <ScoreBars byScore={severityDistribution.byScore} total={severityDistribution.total} />
              <ul className="bar-list">
                {severityDistribution.bands.map((band) => (
                  <li key={band.band}>
                    <span className="bar-list-label">{band.band}</span>
                    <Bar value={band.count} max={Math.max(1, ...severityDistribution.bands.map((item) => item.count))} tone="severity" />
                    <span className="bar-list-value">{band.count}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Repeated symptoms" subtitle="Symptoms logged more than once, and how they moved.">
          {patterns.length === 0 ? (
            <EmptyState title="No repeats yet">A symptom appears here once it has been logged twice.</EmptyState>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Symptom</th>
                  <th>Times</th>
                  <th>Average</th>
                  <th>First to latest</th>
                  <th>Last seen</th>
                </tr>
              </thead>
              <tbody>
                {patterns.map((row) => (
                  <tr key={row.symptom}>
                    <td>{row.symptom}</td>
                    <td>{row.count}</td>
                    <td><SeverityPill value={Math.round(row.averageSeverity)} /></td>
                    <td className="muted">
                      {row.firstSeverity}/10 to {row.latestSeverity}/10 · {row.severityChange}
                    </td>
                    <td title={formatDateTime(row.lastSeen)}>{formatRelative(row.lastSeen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        {/* Pattern notes */}
        <Card title="Pattern notes">
          <ul className="notes">
            {insights.map((note, index) => (
              <li key={index} className={`note note-${note.type}`}>{note.text}</li>
            ))}
          </ul>
        </Card>
      </div>

      {/* The model's latest view, with every earlier run listed under it */}
      <Card title="Model result" subtitle={latestAssessment ? `model ${latestAssessment.modelVersion}` : 'not run yet'}>
          {latestAssessment ? (
            <>
              <p className="assessment-condition">{latestAssessment.predictedCondition}</p>
              <ScoreBar value={latestAssessment.modelScore} />
              <ConfidenceNote score={latestAssessment.modelScore} />
              <p className="assessment-note">
                {formatPercent(latestAssessment.modelScore)} of trees · inputs: {latestAssessment.inputSymptoms.join(', ')}
              </p>
              <p className="disclaimer">{latestAssessment.disclaimer}</p>
            </>
          ) : (
            <EmptyState title="No analysis for this patient yet" action={<Button onClick={runAnalysis} loading={running}>Run analysis</Button>}>
              The model needs entries it recognises.
            </EmptyState>
          )}

          {/* Every stored result, not just the newest: the original listed them,
              and a clinician comparing two runs needs both. */}
          {recentAssessments.length > 1 && (
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Pattern</th>
                  <th>Score</th>
                  <th>Inputs</th>
                </tr>
              </thead>
              <tbody>
                {recentAssessments.slice(1).map((item) => (
                  <tr key={item.id}>
                    <td title={formatDateTime(item.createdAt)}>{formatRelative(item.createdAt)}</td>
                    <td>{item.predictedCondition}</td>
                    <td>{formatPercent(item.modelScore)}</td>
                    <td className="muted">{item.inputSymptoms.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </Card>

      <Card title="Entries" subtitle="Newest first, up to 15 shown.">
        {entries.length === 0 ? (
          <EmptyState title="No entries yet">This patient has not logged anything.</EmptyState>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Symptom</th>
                <th>Severity</th>
                <th>Duration</th>
                <th>Notes</th>
                <th>Flags</th>
                <th>Recorded</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.description}</td>
                  <td><SeverityPill value={entry.severity} /></td>
                  <td className="muted">{entry.duration || '—'}</td>
                  <td className="muted">{entry.notes || '—'}</td>
                  <td>
                    {entry.safetyFlags.length === 0 ? (
                      <span className="muted">—</span>
                    ) : (
                      entry.safetyFlags.map((flag) => <Badge key={flag.code} tone="danger">{flag.label}</Badge>)
                    )}
                  </td>
                  <td>{formatDateTime(entry.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Card title="Red-flag phrases" subtitle="Entries where an emergency phrase matched the patient's own words. The rules are separate from the model.">
        {safetyFlagEntries.length === 0 ? (
          <EmptyState title="No red-flag phrases">Nothing in this record matched a rule.</EmptyState>
        ) : (
          <ul className="plain-list">
            {safetyFlagEntries.map((item) => (
              <li key={item.entryId}>
                <strong>{item.description}</strong>
                <span className="muted"> · {formatRelative(item.createdAt)}</span>
                <div className="chip-wrap">
                  {item.flags.map((flag) => (
                    <Badge key={flag.code} tone="danger">{flag.label}</Badge>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

    </div>
  );
}
