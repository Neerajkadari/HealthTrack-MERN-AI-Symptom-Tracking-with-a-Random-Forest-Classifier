/**
 * services/assessmentService.js
 * -----------------------------------------------------------------------------
 * Purpose: the bridge between the database and the model.
 *
 * The model itself (ml/model.js) only turns symptom names into an answer. This
 * service does the application work around it:
 *   - decide which symptoms go in (named by the user, or read from recent entries)
 *   - collect the red-flag rule hits from those entries
 *   - store the result so it can be shown again later
 *   - skip an automatic run that would repeat the previous result
 *
 * Every failure to analyse must never block saving a symptom, so the automatic
 * path swallows its errors (see runAutoAssessment).
 */

const SymptomLog = require('../models/SymptomLog');
const Assessment = require('../models/Assessment');
const { getModel } = require('../ml/model');
const { checkRedFlags, matchVocabulary } = require('../ml/safety');
const { AppError } = require('../lib/errors');

// How far back an automatic analysis looks for symptoms.
const LOOKBACK_DAYS = 14; // a manual run looks back this far
const AUTO_LOOKBACK_DAYS = 7; // an automatic run after a save looks back this far

// The most entries one assessment may read, so a long history cannot make a
// single request slow.
const MAX_LOGS = 50; // a manual run reads at most this many entries
const AUTO_MAX_LOGS = 30; // an automatic run reads at most this many

/**
 * Turn a list of entries into the model's symptom names.
 * Both the description and the notes are searched, because people often put the
 * useful word in the notes.
 */
function symptomsFromLogs(logs, vocabulary) {
  const names = [];
  for (const log of logs) {
    const text = `${log.description} ${log.notes || ''}`;
    for (const name of matchVocabulary(text, vocabulary)) {
      if (!names.includes(name)) names.push(name);
    }
  }
  return names;
}

/**
 * Collect the red-flag hits from the entries used as input, one per rule.
 */
function flagsFromLogs(logs) {
  const flags = [];
  const seen = new Set();
  for (const log of logs) {
    for (const flag of checkRedFlags(`${log.description} ${log.notes || ''}`)) {
      if (!seen.has(flag.code)) {
        seen.add(flag.code);
        flags.push(flag.code);
      }
    }
  }
  return flags;
}

/**
 * Run the model for one patient and save the result.
 *
 * @param {object} patient the Mongoose user document of the patient
 * @param {{symptoms?: string[], source?: 'manual'|'auto', logs?: object[]}} options
 *   symptoms: display names to use instead of reading entries
 *   source: "manual" when a person asked, "auto" after a save
 *   logs: entries already loaded by the caller (saves a query)
 * @returns {Promise<object>} the saved assessment document
 */
async function runAssessment(patient, { symptoms, source = 'manual', logs } = {}) {
  const model = getModel();
  let usedLogs = logs || [];
  let names = [];

  if (Array.isArray(symptoms)) {
    // Manual path: the caller named the symptoms. Reject anything the model
    // does not know, with a message naming the unknown ones.
    const unique = [...new Set(symptoms.map((name) => String(name).trim()).filter(Boolean))];
    const unknown = unique.filter((name) => !model.displayToRaw.has(name));
    if (unknown.length > 0) {
      throw new AppError(
        422,
        `The model does not know these symptoms: ${unknown.slice(0, 5).join(', ')}.`,
        'unknown_symptoms',
        { symptoms: 'Pick symptoms from the model list.' }
      );
    }
    names = unique;
  } else {
    // Automatic path: read the patient's recent entries and match their words.
    if (!logs) {
      const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
      usedLogs = await SymptomLog.find({ patient: patient._id, createdAt: { $gte: since } })
        .sort({ createdAt: -1 })
        .limit(MAX_LOGS);
    }
    names = symptomsFromLogs(usedLogs, model.vocabulary);
  }

  // Nothing recognisable: say so plainly instead of guessing.
  if (names.length === 0) {
    throw new AppError(
      422,
      'None of the recent entries match symptoms the model knows. Try describing symptoms in plain terms such as "cough" or "headache".',
      'no_recognised_symptoms'
    );
  }

  // An automatic run that would repeat the last result is not stored again.
  if (source === 'auto') {
    const last = await Assessment.findOne({ patient: patient._id }).sort({ createdAt: -1 });
    if (last && last.inputSymptoms.length === names.length && names.every((name) => last.inputSymptoms.includes(name))) {
      return last;
    }
  }

  // Ask the model. The score is a vote share, never a probability.
  const prediction = model.predict(names);

  // Save the snapshot: inputs, answer, alternatives, flags and model version.
  return Assessment.create({
    patient: patient._id,
    symptomLogIds: usedLogs.map((log) => log._id),
    inputSymptoms: names,
    predictedCondition: prediction.condition,
    modelScore: prediction.score,
    alternatives: prediction.alternatives,
    safetyFlags: flagsFromLogs(usedLogs),
    modelVersion: model.version,
    source,
  });
}

/**
 * Best-effort automatic assessment after a symptom is saved.
 * Any failure is logged and ignored: an analysis problem must never lose the
 * entry the patient just wrote.
 *
 * @returns {Promise<object|null>} the assessment, or null when it was skipped
 */
async function runAutoAssessment(patient, savedLog) {
  try {
    // Only run when the new entry contains something the model recognises.
    const model = getModel();
    if (matchVocabulary(`${savedLog.description} ${savedLog.notes || ''}`, model.vocabulary).length === 0) {
      return null;
    }
    // The automatic run is deliberately narrower than a manual one: the last
    // week and at most 30 entries, so it reflects the current picture.
    const since = new Date(Date.now() - AUTO_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    const recent = await SymptomLog.find({ patient: patient._id, createdAt: { $gte: since } })
      .sort({ createdAt: -1 })
      .limit(AUTO_MAX_LOGS);
    return await runAssessment(patient, { source: 'auto', logs: recent });
  } catch (error) {
    console.warn('[ml] automatic assessment skipped:', error.message);
    return null;
  }
}

module.exports = { runAssessment, runAutoAssessment, symptomsFromLogs, flagsFromLogs, LOOKBACK_DAYS, AUTO_LOOKBACK_DAYS, MAX_LOGS, AUTO_MAX_LOGS };
