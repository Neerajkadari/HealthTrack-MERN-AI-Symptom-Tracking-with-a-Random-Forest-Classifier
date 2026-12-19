/**
 * pages/patient/Insights.jsx
 * -----------------------------------------------------------------------------
 * Purpose: show the model's output and, just as importantly, what the model is
 * and is not.
 *
 * Two halves, in the order the original HealthTrack used:
 *   1. the plain counts from the patient's own entries: how often each symptom
 *      appears, how the severity scores are spread, which symptoms repeat and
 *      what the pattern notes say. No model involved, every number checkable.
 *   2. the model: the latest analysis with its score and alternatives, a button
 *      that re-runs it, and the limits the API reports rather than the page.
 */

import { useEffect, useState } from 'react';
import { endpoints } from '../../api.js';
import { Alert, Bar, Button, Card, ConfidenceNote, EmptyState, ScoreBar, SeverityPill, Spinner } from '../../components/ui.jsx';
import { ScoreBars } from '../../components/charts.jsx';
import { formatDateTime, formatPercent, formatRelative } from '../../format.js';

export default function Insights() {
  const [info, setInfo] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [frequency, setFrequency] = useState([]);
  const [distribution, setDistribution] = useState(null);
  const [patterns, setPatterns] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [runError, setRunError] = useState('');
  // The model is deterministic over the same entries, so a second run can return
  // the same pattern. Without this, the button looks like it did nothing.
  const [ranAt, setRanAt] = useState(null);

  // Load the counts, the model facts and the saved results together, so the page
  // waits once rather than six times.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      endpoints.modelInfo(),
      endpoints.assessments(),
      endpoints.analytics('frequency'),
      endpoints.analytics('severity-distribution'),
      endpoints.analytics('patterns'),
      endpoints.analytics('insights'),
    ])
      .then(([infoResponse, listResponse, frequencyResponse, distributionResponse, patternsResponse, insightsResponse]) => {
        if (cancelled) return;
        setInfo(infoResponse.model);
        setAssessments(listResponse.assessments);
        setFrequency(frequencyResponse.symptoms || []);
        setDistribution(distributionResponse);
        setPatterns(patternsResponse.patterns || []);
        setNotes(insightsResponse.insights || []);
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

  /** Ask the server to run the model over the last 14 days of entries. */
  async function runAnalysis() {
    setRunError('');
    setRunning(true);
    try {
      const response = await endpoints.runAssessment({});
      // Newest first, and keep the list short.
      setAssessments((current) => [response.assessment, ...current].slice(0, 10));
      setRanAt(new Date().toISOString());
    } catch (apiError) {
      setRunError(apiError.message);
    } finally {
      setRunning(false);
    }
  }

  if (loading) return <Spinner label="Loading insights…" />;
  if (error) return <Alert tone="danger">{error}</Alert>;

  const latest = assessments[0] || null;
  const frequencyMax = Math.max(1, ...frequency.map((row) => row.count));
  const bandMax = Math.max(1, ...((distribution && distribution.bands) || []).map((band) => band.count));

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Insights</h1>
          <p className="page-sub">Patterns in your own entries, plus an optional symptom-pattern analysis. Decision support, not a diagnosis.</p>
        </div>
        <Button onClick={runAnalysis} loading={running}>Run analysis</Button>
      </header>

      {/* ---- The plain counts: no model, every number checkable by hand ---- */}
      <div className="grid-2">
        <Card title="Symptom frequency" subtitle="How often each symptom appears in your own entries.">
          {frequency.length === 0 ? (
            <EmptyState title="Nothing logged yet">Log a symptom and it appears here.</EmptyState>
          ) : (
            <ul className="bar-list">
              {frequency.map((row) => (
                <li key={row.symptom}>
                  <span className="bar-list-label">{row.symptom}</span>
                  <Bar value={row.count} max={frequencyMax} />
                  <span className="bar-list-value">{row.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Severity distribution" subtitle="How often each score was used.">
          {!distribution || distribution.total === 0 ? (
            <EmptyState title="No scores yet">Severity is the 1 to 10 number you set on each entry.</EmptyState>
          ) : (
            <>
              {/* One bar per score, the way the original drew it, then the three
                  bands as a plain-language summary underneath. */}
              <ScoreBars byScore={distribution.byScore} total={distribution.total} />
              <ul className="bar-list">
                {distribution.bands.map((band) => (
                  <li key={band.band}>
                    <span className="bar-list-label">{band.band}</span>
                    <Bar value={band.count} max={bandMax} tone="severity" />
                    <span className="bar-list-value">{band.count}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Repeated symptoms" subtitle="Symptoms you have logged more than once.">
          {patterns.length === 0 ? (
            <EmptyState title="No repeats yet">A symptom appears here once you have logged it twice.</EmptyState>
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

        <Card title="Pattern notes" subtitle="Plain sentences built from the numbers above. Not a diagnosis.">
          {notes.length === 0 ? (
            <p className="muted">Log a few entries and patterns will appear here.</p>
          ) : (
            <ul className="notes">
              {notes.map((note, index) => (
                <li key={index} className={`note note-${note.type}`}>{note.text}</li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {runError && <Alert tone="warning" title="The model could not run">{runError}</Alert>}

      {ranAt && !runError && (
        <Alert tone="success" title="Analysis updated">
          A new result was saved at {formatDateTime(ranAt)}. The model is deterministic: the same entries give the same
          pattern, so a second run can look identical.
        </Alert>
      )}

      {latest ? (
        <Card title="Latest result" subtitle={`Saved ${formatDateTime(latest.createdAt)} · model ${latest.modelVersion}`}>
          <p className="assessment-condition">{latest.predictedCondition}</p>
          <ScoreBar value={latest.modelScore} />
          <ConfidenceNote score={latest.modelScore} />
          <p className="assessment-note">
            Share of trees voting for this pattern. Built from: {latest.inputSymptoms.join(', ') || 'named symptoms'}
          </p>

          {/* The next three conditions, for context rather than as a shortlist */}
          {latest.alternatives.length > 0 && (
            <div className="alternatives">
              <p className="alternatives-title">Other patterns the model considered</p>
              {latest.alternatives.map((alternative) => (
                <div key={alternative.condition} className="alternative">
                  <span>{alternative.condition}</span>
                  <span className="muted">{formatPercent(alternative.score)}</span>
                </div>
              ))}
            </div>
          )}

          <p className="disclaimer">{latest.disclaimer}</p>
        </Card>
      ) : (
        <Card title="Latest result">
          <EmptyState title="No analysis yet" action={<Button onClick={runAnalysis} loading={running}>Run the first one</Button>}>
            The model needs entries it recognises, such as headache, cough or fever.
          </EmptyState>
        </Card>
      )}

      <div className="grid-2">
        {/* What the model is, in numbers */}
        <Card title="How this works">
          {info && (
            <>
              <dl className="facts">
                <div><dt>Model</dt><dd>{info.algorithm}</dd></div>
                <div><dt>Symptoms understood</dt><dd>{info.symptomCount}</dd></div>
                <div><dt>Conditions</dt><dd>{info.conditionCount}</dd></div>
                <div><dt>Trained on</dt><dd>{info.trainingRows} rows</dd></div>
                <div>
                  <dt>Test accuracy</dt>
                  <dd>{formatPercent(info.testAccuracy)} on {info.testRows} held-aside rows</dd>
                </div>
              </dl>
              <p className="disclaimer">{info.dataset}</p>
            </>
          )}
        </Card>

        {/* What the model is not: stated by the API, not by the page */}
        <Card title="What it cannot do">
          {info && (
            <ul className="notes">
              {info.limitations.map((limitation, index) => (
                <li key={index} className="note">{limitation}</li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Every stored result, newest first */}
      {assessments.length > 1 && (
        <Card title="Previous results">
          <table className="table">
            <thead>
              <tr>
                <th>Pattern</th>
                <th>Score</th>
                <th>Inputs</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {assessments.slice(1).map((assessment) => (
                <tr key={assessment.id}>
                  <td>{assessment.predictedCondition}</td>
                  <td>{formatPercent(assessment.modelScore)}</td>
                  <td className="muted">{assessment.inputSymptoms.join(', ')}</td>
                  <td>{formatDateTime(assessment.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
