/**
 * services/patientData.js
 * -----------------------------------------------------------------------------
 * Purpose: the two data-loading helpers shared by the patient routes and the
 * doctor routes, so the same query is never written twice.
 *
 * Both roles look at the same records; the only difference is who is asking.
 * Keeping the query here means a fix (a limit, an index, a projection) applies
 * to both views at once.
 */

const SymptomLog = require('../models/SymptomLog');
const Assessment = require('../models/Assessment');
const analytics = require('./analytics');
const { notFound, badRequest } = require('../lib/errors');
const { DISCLAIMER } = require('../ml/model');

// The most entries any single analytics view will read. A cap keeps one request
// from loading an unbounded history; the dashboards only need recent data.
/** Load one page of a patient's entries, newest first, plus the total count. */
async function loadLogPage(patientId, { limit, offset }) {
  const [entries, total] = await Promise.all([
    SymptomLog.find({ patient: patientId }).sort({ createdAt: -1 }).skip(offset).limit(limit),
    SymptomLog.countDocuments({ patient: patientId }),
  ]);
  return { entries, total };
}

/** Load a patient's recent entries for analytics, newest first, capped. */
async function loadLogsForAnalytics(patientId) {
  // The whole history, like the original project: a cap here would quietly change
  // every average and count once a patient passed it. The per-request cost is one
  // indexed read, and the numbers stay explainable.
  return SymptomLog.find({ patient: patientId }).sort({ createdAt: -1 });
}

/** Load one page of a patient's saved assessments, newest first. */
async function loadAssessments(patientId, limit = 10) {
  return Assessment.find({ patient: patientId }).sort({ createdAt: -1 }).limit(limit);
}

/**
 * Answer one analytics section by name. The route passes whatever the URL says;
 * an unknown name is a 404 rather than a silent empty result.
 *
 * @param {object[]} logs the patient's entries
 * @param {string} section summary | severity-trend | frequency | severity-distribution | patterns | insights
 */
function resolveSection(logs, section) {
  switch (section) {
    case 'summary':
      return analytics.summary(logs);
    case 'severity-trend':
      return { points: analytics.severityTrend(logs) };
    case 'frequency':
      return { symptoms: analytics.frequency(logs) };
    case 'severity-distribution':
      return analytics.severityDistribution(logs);
    case 'patterns':
      // The original API returns the patterns and the plain-English insights
      // together; the insights page shows both on one card.
      return { patterns: analytics.patterns(logs), insights: analytics.insights(logs) };
    case 'insights':
      return { insights: analytics.insights(logs) };
    default:
      throw notFound(
        `Unknown analytics section "${section}". Use one of: summary, severity-trend, frequency, severity-distribution, patterns, insights.`
      );
  }
}

/** The shape every assessment response uses, so the disclaimer is never missing. */
function assessmentToPublic(assessment) {
  return assessment.toPublic(DISCLAIMER);
}

/** Read and validate the pagination query string used by list endpoints. */
function pagination(query, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const limit = Math.min(Math.max(Number(query.limit) || defaultLimit, 1), maxLimit);
  const offset = Math.max(Number(query.offset) || 0, 0);
  if (!Number.isInteger(limit) || !Number.isInteger(offset)) {
    throw badRequest('limit and offset must be whole numbers.');
  }
  return { limit, offset };
}

module.exports = {
  loadLogPage,
  loadLogsForAnalytics,
  loadAssessments,
  resolveSection,
  assessmentToPublic,
  pagination,
};
