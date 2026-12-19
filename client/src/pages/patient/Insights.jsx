/**
 * pages/patient/Insights.jsx
 * -----------------------------------------------------------------------------
 * Purpose: show the model's output and, just as importantly, what the model is
 * and is not.
 *
 * Three parts:
 *   1. the result of the latest analysis, with its score and alternatives
 *   2. a "Run analysis" button, which re-runs the model over recent entries
 *   3. a plain statement of the model's limits, taken from the API rather than
 *      written in the page, so the wording cannot drift from the server's
 */

import { useEffect, useState } from 'react';
import { endpoints } from '../../api.js';
import { Alert, Button, Card, ConfidenceNote, EmptyState, ScoreBar, Spinner } from '../../components/ui.jsx';
import { formatDateTime, formatPercent } from '../../format.js';

export default function Insights() {
  const [info, setInfo] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [runError, setRunError] = useState('');

  // Load the model facts and the saved results together.
  useEffect(() => {
    let cancelled = false;
    Promise.all([endpoints.modelInfo(), endpoints.assessments()])
      .then(([infoResponse, listResponse]) => {
        if (cancelled) return;
        setInfo(infoResponse.model);
        setAssessments(listResponse.assessments);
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
    } catch (apiError) {
      setRunError(apiError.message);
    } finally {
      setRunning(false);
    }
  }

  if (loading) return <Spinner label="Loading insights…" />;
  if (error) return <Alert tone="danger">{error}</Alert>;

  const latest = assessments[0] || null;

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Insights</h1>
          <p className="page-sub">A symptom-pattern model looks at your recent entries. It is decision support, not a diagnosis.</p>
        </div>
        <Button onClick={runAnalysis} loading={running}>Run analysis</Button>
      </header>

      {runError && <Alert tone="warning" title="The model could not run">{runError}</Alert>}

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
