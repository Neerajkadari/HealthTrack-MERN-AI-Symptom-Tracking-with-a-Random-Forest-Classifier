/**
 * shape.js
 * -----------------------------------------------------------------------------
 * Purpose: turn the API's internal documents into the JSON the client expects.
 *
 * The client is the original HealthTrack's React app, unchanged in what it asks
 * for: snake_case field names and the response bodies the FastAPI version sent
 * (see the original's backend/app/schemas.py). Keeping that contract in one file
 * means every route returns the same shapes, the pages never need a translation
 * layer, and a field rename happens in one place.
 *
 * Nothing here reads the database or validates input; it only maps objects.
 */

// The disclaimer is part of every model result, so the fallback lives here too.
const { DISCLAIMER } = require('./ml/model');

/** A date as the ISO string with a Z, the way the original serialised them. */
function iso(value) {
  if (!value) return null;
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

/** The signed-in user, as UserOut. */
function userOut(user) {
  return {
    id: user._id.toString(),
    role: user.role,
    full_name: user.fullName,
    email: user.email,
    patient_id: user.patientCode || null,
  };
}

/** A login response, as TokenOut. */
function tokenOut(token, user, expiresInSeconds) {
  return {
    access_token: token,
    token_type: 'bearer',
    expires_in: expiresInSeconds,
    user: userOut(user),
  };
}

/** A patient's own profile, as PatientProfile. */
function profileOut(user) {
  return {
    patient_id: user.patientCode,
    full_name: user.fullName,
    date_of_birth: user.dateOfBirth ? user.dateOfBirth.toISOString().slice(0, 10) : null,
    age: user.age(),
    gender: user.gender || null,
    email: user.email,
    phone: user.phone || null,
    created_at: iso(user.createdAt),
    is_active: user.isActive,
  };
}

/** One symptom entry, as SymptomOut. */
function symptomOut(entry, patientCode) {
  return {
    id: entry._id.toString(),
    patient_id: patientCode,
    description: entry.description,
    severity: entry.severity,
    duration: entry.duration || null,
    notes: entry.notes || null,
    created_at: iso(entry.createdAt),
    safety_flags: (entry.safetyFlags || []).map((flag) => ({
      code: flag.code,
      label: flag.label,
      message: flag.message,
      matched_phrase: flag.matchedPhrase || null,
    })),
  };
}

/** A page of entries, as SymptomPage. */
function symptomPage(entries, total, limit, offset, patientCode) {
  return {
    items: entries.map((entry) => symptomOut(entry, patientCode)),
    total,
    limit,
    offset,
  };
}

/** One model result, as AssessmentOut. */
function assessmentOut(assessment, patientCode, disclaimer) {
  return {
    id: assessment._id.toString(),
    patient_id: patientCode,
    created_at: iso(assessment.createdAt),
    source: assessment.source,
    model_version: assessment.modelVersion,
    input_symptoms: assessment.inputSymptoms,
    predicted_condition: assessment.predictedCondition,
    model_score: assessment.modelScore,
    alternatives: assessment.alternatives.map((alt) => ({ condition: alt.condition, score: alt.score })),
    safety_flags: (assessment.safetyFlags || []).map((flag) => ({
      code: flag.code,
      label: flag.label,
      message: flag.message,
      matched_phrase: flag.matchedPhrase || null,
    })),
    symptom_log_ids: (assessment.symptomLogIds || []).map((id) => id.toString()),
    disclaimer: disclaimer || assessment.disclaimer || DISCLAIMER,
  };
}

/** One entry in a doctor's lists, as Entry: it carries the patient's name and id. */
function entryOut(entry, patient) {
  return {
    id: entry._id.toString(),
    patient_id: patient ? patient.patientCode : null,
    patient_name: patient ? patient.fullName : 'Unknown patient',
    description: entry.description,
    severity: entry.severity,
    created_at: iso(entry.createdAt),
    red_flags: (entry.safetyFlags || []).map((flag) => flag.label),
  };
}

/** One account row, as AccountOut. */
function accountOut(user) {
  return {
    id: user._id.toString(),
    role: user.role,
    full_name: user.fullName,
    email: user.email,
    is_active: user.isActive,
    created_at: iso(user.createdAt),
    patient_id: user.patientCode || null,
  };
}

/** One audit row, as AuditOut. */
function auditOut(row, actorName) {
  return {
    id: row._id.toString(),
    actor_id: row.actorId ? row.actorId.toString() : null,
    actor_role: row.actorRole,
    actor_name: actorName || null,
    action: row.action,
    target_type: row.targetType || null,
    target_id: row.targetId || null,
    detail: row.detail || null,
    created_at: iso(row.createdAt),
  };
}

/** A paged list, as Page<T>. */
function page(items, total, pageNumber, pageSize) {
  return {
    items,
    total,
    page: pageNumber,
    page_size: pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** The analytics sections, in the snake_case shape the pages read. */
function analytics(section, data) {
  switch (section) {
    case 'summary':
      return {
        total_entries: data.totalEntries,
        latest_entry_at: data.latestEntryAt,
        latest_severity: data.latestSeverity,
        latest_description: data.latestDescription,
        entries_last_7_days: data.entriesLast7Days,
        average_severity_last_7_days: data.averageSeverityLast7Days,
        average_severity_all: data.averageSeverityAll,
        high_severity_entries: data.highSeverityEntries,
        red_flag_entries: data.redFlagEntries,
        high_severity_threshold: data.highSeverityThreshold,
      };
    case 'severity-trend':
      return {
        points: data.points.map((point) => ({
          id: point.id,
          created_at: point.createdAt,
          severity: point.severity,
          description: point.description,
        })),
      };
    case 'frequency':
      return {
        items: data.symptoms.map((row) => ({
          symptom: row.symptom,
          count: row.count,
          average_severity: row.averageSeverity,
          last_seen: row.lastSeen,
        })),
      };
    case 'severity-distribution':
      return {
        by_score: data.byScore.map((row) => ({ severity: row.severity, count: row.count })),
        bands: data.bands.map((band) => ({ band: band.band, count: band.count })),
        total: data.total,
      };
    case 'patterns':
      return {
        patterns: data.patterns.map((row) => ({
          symptom: row.symptom,
          count: row.count,
          first_seen: row.firstSeen,
          last_seen: row.lastSeen,
          average_severity: row.averageSeverity,
          first_severity: row.firstSeverity,
          latest_severity: row.latestSeverity,
          severity_change: row.severityChange,
        })),
        insights: (data.insights || []).map((note) => ({ type: note.type, text: note.text })),
      };
    case 'insights':
      return {
        insights: data.insights.map((note) => ({ type: note.type, text: note.text })),
      };
    default:
      return data;
  }
}

module.exports = {
  iso,
  userOut,
  tokenOut,
  profileOut,
  symptomOut,
  symptomPage,
  assessmentOut,
  entryOut,
  accountOut,
  auditOut,
  page,
  analytics,
};
