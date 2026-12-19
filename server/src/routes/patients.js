/**
 * routes/patients.js
 * -----------------------------------------------------------------------------
 * Purpose: everything a signed-in patient can do with their own data.
 *
 * The routes are all under /api/patients/me, so a patient can only ever reach
 * their own records: there is no patient id in the URL to tamper with. The
 * doctor's view of other patients lives in routes/doctor.js, behind a role check.
 *
 *   GET   /api/patients/me                      profile
 *   PATCH /api/patients/me                      update profile
 *   POST  /api/patients/me/symptoms             log a symptom
 *   GET   /api/patients/me/symptoms             history, newest first
 *   GET   /api/patients/me/symptoms/:id         one entry
 *   GET   /api/patients/me/analytics/:section   one analytics section
 *   POST  /api/patients/me/assessments          run the model now
 *   GET   /api/patients/me/assessments          previous model results
 */

const express = require('express');

const SymptomLog = require('../models/SymptomLog');
const { authenticate, requireRole } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { badRequest, notFound } = require('../lib/errors');
const { checkRedFlags } = require('../ml/safety');
const { runAssessment, runAutoAssessment } = require('../services/assessmentService');
const data = require('../services/patientData');
const audit = require('../services/audit');
const shape = require('../shape');
const v = require('../lib/validate');

const router = express.Router();

// Every route in this file is for patients only, and every one of them lives under
// /me. Scoping the guard to that prefix matters: routes/openSymptoms.js also serves
// /api/patients/:patientCode/symptoms, and a guard on the whole router would answer
// that request first and make the optional open mode unreachable.
router.use('/me', authenticate, requireRole('patient'));

/** GET /api/patients/me - the signed-in patient's profile. */
router.get(
  '/me',
  asyncHandler(async (req, res) => {
    res.json(shape.profileOut(req.user));
  })
);

/** PATCH /api/patients/me - update the details a patient may change themselves. */
router.patch(
  '/me',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const updates = {};

    // The client sends the field names the original API used (full_name,
    // date_of_birth); the camelCase spellings are accepted too, so a hand-written
    // curl from the README keeps working.
    const fullName = body.full_name !== undefined ? body.full_name : body.fullName;
    const dateOfBirth = body.date_of_birth !== undefined ? body.date_of_birth : body.dateOfBirth;

    // Only the fields present in the body are changed.
    if (fullName !== undefined) {
      updates.fullName = v.requiredString(fullName, 'full_name', { min: 2, max: 120, label: 'Full name' });
    }
    if (body.phone !== undefined) {
      const phone = v.optionalString(body.phone, 'phone', { max: 30, label: 'Phone' });
      if (phone && !/^[+()\-\s\d]{6,30}$/.test(phone)) {
        throw badRequest('Phone number may only contain digits, spaces, + ( ) -.', { phone: 'Use digits, spaces, + ( ) - only.' });
      }
      updates.phone = phone;
    }
    if (body.gender !== undefined) {
      updates.gender = v.oneOf(body.gender, 'gender', ['female', 'male', 'non-binary', 'prefer_not_to_say'], 'Gender');
    }
    if (dateOfBirth !== undefined) {
      updates.dateOfBirth = v.requiredPastDate(dateOfBirth, 'date_of_birth');
    }

    // An empty PATCH is a mistake worth reporting, not a silent no-op.
    if (Object.keys(updates).length === 0) {
      throw badRequest('Nothing to update. Send at least one field.');
    }

    // Apply and save, then return the fresh profile.
    Object.assign(req.user, updates);
    await req.user.save();

    // Who changed which fields, never their values: the audit log holds no personal
    // detail, only the fact that a profile was edited.
    await audit.record({
      actor: req.user,
      actorRole: 'patient',
      action: 'patient.profile_update',
      targetType: 'patient',
      targetId: req.user.patientCode,
      detail: `fields: ${Object.keys(updates).sort().join(', ')}`,
    });

    res.json(shape.profileOut(req.user));
  })
);

/**
 * POST /api/patients/me/symptoms - log one symptom entry.
 *
 * Three things happen in order:
 *   1. validate the input and run the red-flag rules over the patient's words
 *   2. save the entry (idempotently, if the browser sent a clientRequestId)
 *   3. try an automatic model assessment, which may fail without affecting the save
 */
router.post(
  '/me/symptoms',
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    // 1. Validate. Severity is the one number that must be inside 1-10.
    const description = v.requiredString(body.description, 'description', { min: 2, max: 500, label: 'Symptom' });
    const severity = v.requiredInteger(body.severity, 'severity', { min: 1, max: 10, label: 'Severity' });
    const duration = v.optionalString(body.duration, 'duration', { max: 100, label: 'Duration' });
    const notes = v.optionalString(body.notes, 'notes', { max: 2000, label: 'Notes' });
    const clientRequestId = v.optionalString(
      body.client_request_id !== undefined ? body.client_request_id : body.clientRequestId,
      'client_request_id',
      { max: 64 }
    );

    // The red-flag rules read the patient's own words, never the severity score.
    const safetyFlags = checkRedFlags(`${description} ${notes || ''}`);

    // 2a. If this exact submission was already saved, return it instead of a
    //     duplicate. This is what makes a double-click harmless.
    if (clientRequestId) {
      const existing = await SymptomLog.findOne({ patient: req.user._id, clientRequestId });
      if (existing) {
        return res.status(200).json(shape.symptomOut(existing, req.user.patientCode));
      }
    }

    // 2b. Save it. If a parallel request won the race, the unique index rejects
    //     this one and we return the winner.
    let entry;
    try {
      entry = await SymptomLog.create({
        patient: req.user._id,
        description,
        severity,
        duration,
        notes,
        clientRequestId,
        safetyFlags,
      });
    } catch (error) {
      if (error.code === 11000 && clientRequestId) {
        const winner = await SymptomLog.findOne({ patient: req.user._id, clientRequestId });
        if (winner) return res.status(200).json(shape.symptomOut(winner, req.user.patientCode));
      }
      throw error;
    }

    // 3. Record the entry in the audit log before anything else can fail. The row
    //    carries the severity and the entry id, never the patient's own words.
    await audit.record({
      actor: req.user,
      actorRole: 'patient',
      action: 'patient.symptom_create',
      targetType: 'symptom',
      targetId: entry._id.toString(),
      detail: `severity ${severity}${safetyFlags.length ? ', red flag' : ''}`,
    });

    // 4. A best-effort analysis, so the patient sees an insight immediately.
    const assessment = await runAutoAssessment(req.user, entry);

    return res.status(201).json(shape.symptomOut(entry, req.user.patientCode));
  })
);

/** GET /api/patients/me/symptoms - the patient's history, newest first. */
router.get(
  '/me/symptoms',
  asyncHandler(async (req, res) => {
    const { limit, offset } = data.pagination(req.query, { defaultLimit: 20, maxLimit: 100 });
    const { entries, total } = await data.loadLogPage(req.user._id, { limit, offset });
    res.json(shape.symptomPage(entries, total, limit, offset, req.user.patientCode));
  })
);

/** GET /api/patients/me/symptoms/:id - one entry, only if it is theirs. */
router.get(
  '/me/symptoms/:id',
  asyncHandler(async (req, res) => {
    // The patient id is part of the query, so another patient's entry is simply
    // "not found" here rather than "forbidden": the API does not confirm that
    // someone else's record exists.
    const entry = await SymptomLog.findOne({ _id: req.params.id, patient: req.user._id });
    if (!entry) throw notFound('That entry does not exist.');
    res.json(shape.symptomOut(entry, req.user.patientCode));
  })
);

/** GET /api/patients/me/analytics/:section - one computed view of the history. */
router.get(
  '/me/analytics/:section',
  asyncHandler(async (req, res) => {
    const logs = await data.loadLogsForAnalytics(req.user._id);
    const section = req.params.section;
    res.json(shape.analytics(section, data.resolveSection(logs, section)));
  })
);

/**
 * POST /api/patients/me/assessments - run the model now.
 * Body: { "symptoms": ["Headache", "Nausea"] } to name symptoms, or {} to use
 * the last 14 days of entries.
 */
router.post(
  '/me/assessments',
  asyncHandler(async (req, res) => {
    const symptoms = req.body?.symptoms;
    if (symptoms !== undefined && !Array.isArray(symptoms)) {
      throw badRequest('symptoms must be a list of symptom names.', { symptoms: 'Send a list of names.' });
    }
    const assessment = await runAssessment(req.user, { symptoms, source: 'manual' });
    await audit.record({
      actor: req.user,
      actorRole: 'patient',
      action: 'patient.assessment_manual',
      targetType: 'patient',
      targetId: req.user.patientCode,
      detail: symptoms && symptoms.length ? `${symptoms.length} named symptoms` : 'last 14 days of entries',
    });
    res.status(201).json(shape.assessmentOut(assessment, req.user.patientCode, assessment.disclaimer));
  })
);

/** GET /api/patients/me/assessments - previous model results, newest first. */
router.get(
  '/me/assessments',
  asyncHandler(async (req, res) => {
    const limit = v.queryInteger(req.query.limit, 10, { min: 1, max: 50 });
    const assessments = await data.loadAssessments(req.user._id, limit);
    res.json(assessments.map((item) => shape.assessmentOut(item, req.user.patientCode, item.disclaimer)));
  })
);

module.exports = router;
