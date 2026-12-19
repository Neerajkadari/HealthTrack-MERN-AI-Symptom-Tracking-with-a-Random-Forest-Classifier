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
import { Alert, Badge, Button, Card, ConfidenceNote, EmptyState, ScoreBar, SeverityPill, Spinner, StatCard } from '../../components/ui.jsx';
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
    } catch (apiError) {
      setRunError(apiError.message);
    } finally {
      setRunning(false);
    }
  }

  if (loading) return <Spinner label="Loading the patient record…" />;
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!record) return null;

  const { patient, summary, insights, recentAssessments, safetyFlagEntries = [] } = record;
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

      {runError && <Alert tone="warning" title="The model could not run">{runError}</Alert>}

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
          label="Needs review"
          value={summary.highSeverityEntries + summary.redFlagEntries}
          hint={`${summary.redFlagEntries} safety rule, ${summary.highSeverityEntries} high severity`}
          tone={summary.redFlagEntries > 0 ? 'danger' : 'default'}
        />
      </div>

      <Card title="Severity trend" subtitle="Each point is one entry, oldest to newest.">
        <TrendChart points={trend} threshold={summary.highSeverityThreshold} />
      </Card>

      <div className="grid-2">
        {/* Pattern notes */}
        <Card title="Pattern notes">
          <ul className="notes">
            {insights.map((note, index) => (
              <li key={index} className={`note note-${note.type}`}>{note.text}</li>
            ))}
          </ul>
        </Card>

        {/* The model's latest view */}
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
        </Card>
      </div>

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
