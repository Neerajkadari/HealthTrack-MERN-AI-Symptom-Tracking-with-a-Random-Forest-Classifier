/**
 * pages/patient/Record.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the symptom entry form, and the confirmation that follows it.
 *
 * Two details worth knowing:
 *   - A clientRequestId is generated once per form load and sent with the entry.
 *     If the request is retried (a double click, a flaky connection), the server
 *     returns the same saved entry instead of creating a second one.
 *   - After saving, the response may already contain a model assessment, because
 *     the server runs one automatically when the words match its vocabulary.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { endpoints } from '../../api.js';
import { Alert, Button, Card, ConfidenceNote, Field, Input, ScoreBar, SeverityPill, Textarea } from '../../components/ui.jsx';
import { formatDateTime } from '../../format.js';

/** A fresh id for one form session, so a retry cannot create a duplicate. */
function newRequestId() {
  return crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function RecordSymptom() {
  const [form, setForm] = useState({ description: '', severity: 5, duration: '', notes: '' });
  const [clientRequestId, setClientRequestId] = useState(newRequestId);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);

  /** Update one field. */
  function update(name) {
    return (event) => setForm((current) => ({ ...current, [name]: event.target.value }));
  }

  /** Severity comes from a range input, so it arrives as a string. */
  function updateSeverity(event) {
    setForm((current) => ({ ...current, severity: Number(event.target.value) }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    setSaving(true);
    try {
      const response = await endpoints.createEntry({
        description: form.description,
        severity: Number(form.severity),
        duration: form.duration || undefined,
        notes: form.notes || undefined,
        clientRequestId,
      });
      setSaved(response);
    } catch (apiError) {
      setError(apiError.message);
      setFieldErrors(apiError.fields || {});
    } finally {
      setSaving(false);
    }
  }

  /** Start a fresh entry after one has been saved. */
  function recordAnother() {
    setSaved(null);
    setForm({ description: '', severity: 5, duration: '', notes: '' });
    setClientRequestId(newRequestId());
  }

  // Confirmation view, shown after a successful save.
  if (saved) {
    return (
      <div className="stack">
        <header className="page-head">
          <div>
            <h1>Entry saved</h1>
            <p className="page-sub">Recorded on {formatDateTime(saved.entry.createdAt)}</p>
          </div>
        </header>

        <Card title="What you logged">
          <div className="saved-row">
            <span className="saved-symptom">{saved.entry.description}</span>
            <SeverityPill value={saved.entry.severity} />
            {saved.entry.duration && <span className="muted">for {saved.entry.duration}</span>}
          </div>
          {saved.entry.notes && <p className="muted">{saved.entry.notes}</p>}

          {/* Emergency phrases are shown first, and in red, because they matter most */}
          {saved.entry.safetyFlags.map((flag) => (
            <Alert key={flag.code} tone="danger" title={flag.label}>
              {flag.message} This was matched from your words: “{flag.matchedPhrase}”. If this is happening now, seek
              urgent medical help.
            </Alert>
          ))}

          {/* The automatic model result, when one was produced */}
          {saved.assessment && (
            <div className="assessment">
              <p className="assessment-kicker">Automatic pattern check</p>
              <p className="assessment-condition">{saved.assessment.predictedCondition}</p>
              <ScoreBar value={saved.assessment.modelScore} />
              <ConfidenceNote score={saved.assessment.modelScore} />
              <p className="assessment-note">
                Built from: {saved.assessment.inputSymptoms.join(', ')}
              </p>
              <p className="disclaimer">{saved.assessment.disclaimer}</p>
            </div>
          )}
        </Card>

        <div className="row-actions">
          <Button onClick={recordAnother}>Record another</Button>
          <Link className="btn btn-ghost" to="/app/dashboard">Back to dashboard</Link>
        </div>
      </div>
    );
  }

  // The form itself.
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Record a symptom</h1>
          <p className="page-sub">Describe it in your own words. A doctor sees exactly what you write.</p>
        </div>
      </header>

      <Card>
        <form className="form" onSubmit={handleSubmit}>
          {error && <Alert tone="danger">{error}</Alert>}

          <Field
            label="What are you feeling?"
            htmlFor="description"
            error={fieldErrors.description}
            hint="For example: headache, cough, sore throat, chest tightness."
          >
            <Input
              id="description"
              value={form.description}
              onChange={update('description')}
              maxLength={500}
              required
              autoFocus
            />
          </Field>

          <Field
            label={`Severity: ${form.severity}/10`}
            htmlFor="severity"
            error={fieldErrors.severity}
            hint="1 is barely noticeable, 10 is the worst you can imagine."
          >
            <input
              id="severity"
              className="range"
              type="range"
              min="1"
              max="10"
              step="1"
              value={form.severity}
              onChange={updateSeverity}
            />
          </Field>

          <div className="field-row">
            <Field label="How long (optional)" htmlFor="duration" error={fieldErrors.duration}>
              <Input id="duration" value={form.duration} onChange={update('duration')} placeholder="2 days" maxLength={100} />
            </Field>
          </div>

          <Field label="Notes (optional)" htmlFor="notes" error={fieldErrors.notes} hint="Anything else that seems relevant.">
            <Textarea id="notes" value={form.notes} onChange={update('notes')} rows={4} maxLength={2000} />
            {/* The original counted the notes as you typed, so the limit is never a
                surprise halfway through a sentence. */}
            <p className="char-count">{form.notes.length}/2000</p>
          </Field>

          <div className="row-actions">
            <Button type="submit" loading={saving}>Save entry</Button>
            <Link className="btn btn-ghost" to="/app/dashboard">Cancel</Link>
          </div>

          <p className="disclaimer">
            HealthTrack is a demo project and does not replace medical advice. For an emergency, contact local emergency
            services.
          </p>
        </form>
      </Card>
    </div>
  );
}
