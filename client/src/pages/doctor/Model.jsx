/**
 * pages/doctor/Model.jsx
 * -----------------------------------------------------------------------------
 * Purpose: explain the model to the person using it.
 *
 * The original HealthTrack had this page for doctors, and it earns its place: a
 * clinician who sees "Fungal infection 11%" needs to know what that number is, how
 * the model was trained, how accurate it is on its own data, and what it cannot
 * see. Everything here comes from GET /api/ml/info, so the page cannot drift from
 * the model the API is actually running.
 */

import { useEffect, useState } from 'react';
import { endpoints } from '../../api.js';
import { Alert, Card, Spinner, StatCard } from '../../components/ui.jsx';

export default function DoctorModel() {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    endpoints
      .modelInfo()
      .then((response) => {
        if (!cancelled) setInfo(response.model);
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

  if (loading) return <Spinner label="Loading the model facts…" />;
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!info) return null;

  const accuracy = info.testAccuracy === null || info.testAccuracy === undefined
    ? '—'
    : `${Math.round(info.testAccuracy * 1000) / 10}%`;

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>About the AI/ML component</h1>
          <p className="page-sub">{info.algorithm} · {info.version}</p>
        </div>
      </header>

      <div className="stat-grid">
        <StatCard label="Symptoms known" value={info.symptomCount} hint="the model's vocabulary" />
        <StatCard label="Conditions" value={info.conditionCount} hint="possible answers" />
        <StatCard label="Training rows" value={info.trainingRows} hint="public Kaggle dataset" />
        <StatCard label="Held-aside accuracy" value={accuracy} hint={`${info.testRows ?? '—'} test rows`} />
      </div>

      <Alert tone="info" title="How to read a result">
        {info.disclaimer}
      </Alert>

      <Card title="What it cannot do" subtitle="Read these before trusting a score.">
        <ul className="plain-list">
          {info.limitations.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Card>

      <Card title="How it was built" subtitle="The same facts the API reports.">
        <table className="table">
          <tbody>
            <tr><th>Model version</th><td>{info.version}</td></tr>
            <tr><th>Algorithm</th><td>{info.algorithm}</td></tr>
            <tr><th>Trained at</th><td>{info.trainedAt ? new Date(info.trainedAt).toLocaleString() : '—'}</td></tr>
            <tr><th>Training rows</th><td>{info.trainingRows}</td></tr>
            <tr><th>Test rows</th><td>{info.testRows ?? '—'}</td></tr>
            <tr><th>Bundled test accuracy</th><td>{accuracy}</td></tr>
            <tr><th>Dataset</th><td>{info.dataset}</td></tr>
          </tbody>
        </table>
      </Card>

      <Card title="Symptoms the model recognises" subtitle="Free text is matched onto these names before the model runs.">
        <div className="chip-wrap">
          {info.symptoms.map((symptom) => (
            <span key={symptom} className="chip">{symptom}</span>
          ))}
        </div>
      </Card>

      <Card title="Conditions it can answer" subtitle="The 41 labels in the training data, alphabetically.">
        <div className="chip-wrap">
          {info.conditions.map((condition) => (
            <span key={condition} className="chip chip-muted">{condition}</span>
          ))}
        </div>
      </Card>
    </div>
  );
}
