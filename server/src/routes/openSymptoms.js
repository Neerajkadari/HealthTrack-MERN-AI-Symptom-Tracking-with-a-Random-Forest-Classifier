/**
 * routes/openSymptoms.js
 * -----------------------------------------------------------------------------
 * Purpose: the optional "reviewer mode" from the original HealthTrack.
 *
 *   GET  /api/patients/:patientCode/symptoms
 *   POST /api/patients/:patientCode/symptoms
 *   GET  /api/patients/:patientCode/analytics/:section
 *   GET  /api/patients/:patientCode/assessments
 *   POST /api/patients/:patientCode/assessments
 *
 * When OPEN_SYMPTOM_API is on, these two endpoints answer without a token, so a
 * reviewer can try the symptom API with plain curl. Off by default, because
 * anyone who can reach the API could then read and write logs by patient code.
 *
 * A request that does send a token is always fully checked: a patient may only
 * touch their own code, a doctor may read any code but never write, and an admin
 * may do neither. In open mode an unknown code creates a bare demo patient, which
 * is what makes `curl -d '{"description":"Headache","severity":6}'` work on a
 * fresh database.
 */

const express = require('express');

const User = require('../models/User');
const SymptomLog = require('../models/SymptomLog');
const config = require('../config');
const { optionalAuthenticate } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { badRequest, forbidden, notFound } = require('../lib/errors');
const { checkRedFlags } = require('../ml/safety');
const { runAutoAssessment } = require('../services/assessmentService');
const data = require('../services/patientData');
const { runAssessment } = require('../services/assessmentService');
const v = require('../lib/validate');
const shape = require('../shape');

const router = express.Router();

// Open mode accepts only simple codes, so a request cannot create a patient with
// an arbitrary string as its public ID.
const CODE_PATTERN = /^[A-Za-z0-9_-]{1,20}$/;

/**
 * Find the patient for this code, applying the access rules.
 * @param {object} req
 * @param {boolean} create when true and open mode is on, make a bare patient
 */
async function resolvePatient(req, create) {
  const code = req.params.patientCode;

  // Open mode with no token: the code identifies the patient.
  if (!req.user) {
    if (!config.openSymptomApi) throw forbidden('Sign in to continue.');
    if (!CODE_PATTERN.test(code)) {
      throw badRequest('patientCode must be 1 to 20 letters, digits, "-" or "_".', { patientCode: 'Use letters, digits, - or _.' });
    }
    let patient = await User.findOne({ role: 'patient', patientCode: code });
    if (!patient && create) {
      patient = await User.create({
        role: 'patient',
        fullName: `Open-mode patient ${code}`,
        email: `${code.toLowerCase()}@open-mode.invalid`,
        passwordHash: 'x', // never usable: this account has no real password
        // The code in the URL is the code the patient gets. Generating a fresh
        // one here would make the second request to the same URL a 404.
        patientCode: code,
        isDemo: true,
      });
    }
    if (!patient) throw notFound('No patient with that ID.');
    return patient;
  }

  // A signed-in caller: the usual role rules apply.
  if (req.user.role === 'patient') {
    if (req.user.patientCode !== code) throw forbidden("You do not have access to this patient's records.");
    return req.user;
  }
  if (req.user.role === 'doctor' && !create) {
    const patient = await User.findOne({ role: 'patient', patientCode: code });
    if (!patient) throw notFound('No patient with that ID.');
    return patient;
  }
  throw forbidden("You do not have access to this patient's records.");
}

/** GET /api/patients/:patientCode/symptoms - history, newest first. */
router.get(
  '/:patientCode/symptoms',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const patient = await resolvePatient(req, false);
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const [entries, total] = await Promise.all([
      SymptomLog.find({ patient: patient._id }).sort({ createdAt: -1 }).skip(offset).limit(limit),
      SymptomLog.countDocuments({ patient: patient._id }),
    ]);
    res.json(shape.symptomPage(entries, total, limit, offset, patient.patientCode));
  })
);

/** POST /api/patients/:patientCode/symptoms - log one entry. */
router.post(
  '/:patientCode/symptoms',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const patient = await resolvePatient(req, true);
    const body = req.body || {};

    // The same validation the patient portal uses.
    const description = v.requiredString(body.description, 'description', { min: 2, max: 500, label: 'Symptom' });
    const severity = v.requiredInteger(body.severity, 'severity', { min: 1, max: 10, label: 'Severity' });
    const duration = v.optionalString(body.duration, 'duration', { max: 100, label: 'Duration' });
    const notes = v.optionalString(body.notes, 'notes', { max: 2000, label: 'Notes' });
    const clientRequestId = v.optionalString(body.clientRequestId, 'clientRequestId', { max: 64 });

    // A repeated submission returns the first copy instead of a duplicate.
    if (clientRequestId) {
      const existing = await SymptomLog.findOne({ patient: patient._id, clientRequestId });
      if (existing) return res.status(200).json(shape.symptomOut(existing, patient.patientCode));
    }

    const entry = await SymptomLog.create({
      patient: patient._id,
      description,
      severity,
      duration,
      notes,
      clientRequestId,
      safetyFlags: checkRedFlags(`${description} ${notes || ''}`),
    });

    // Best effort: a model problem must never lose the entry.
    await runAutoAssessment(patient, entry);

    res.status(201).json(shape.symptomOut(entry, patient.patientCode));
  })
);

/**
 * GET /api/patients/:patientCode/analytics/:section - one analytics view.
 * The patient's own pages call this by patient code, as the original client did.
 */
router.get(
  '/:patientCode/analytics/:section',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const patient = await resolvePatient(req, false);
    const logs = await data.loadLogsForAnalytics(patient._id);
    res.json(shape.analytics(req.params.section, data.resolveSection(logs, req.params.section)));
  })
);

/** GET /api/patients/:patientCode/assessments - their saved results, newest first. */
router.get(
  '/:patientCode/assessments',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const patient = await resolvePatient(req, false);
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 50);
    const assessments = await data.loadAssessments(patient._id, limit);
    res.json(assessments.map((item) => shape.assessmentOut(item, patient.patientCode, item.disclaimer)));
  })
);

/**
 * POST /api/patients/:patientCode/assessments - run the model for this patient.
 * Body: {} to use their recent entries, or { "symptoms": [...] } to name symptoms.
 */
router.post(
  '/:patientCode/assessments',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const patient = await resolvePatient(req, false);
    const symptoms = req.body?.symptoms;
    if (symptoms !== undefined && !Array.isArray(symptoms)) {
      throw badRequest('symptoms must be a list of symptom names.', { symptoms: 'Send a list of names.' });
    }
    const assessment = await runAssessment(patient, { symptoms, source: 'manual' });
    res.status(201).json(shape.assessmentOut(assessment, patient.patientCode, assessment.disclaimer));
  })
);

module.exports = router;
