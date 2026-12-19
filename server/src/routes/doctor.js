/**
 * routes/doctor.js
 * -----------------------------------------------------------------------------
 * Purpose: the clinician's side of the app.
 *
 * A doctor can read every patient's entries, analytics and model results, and can
 * run an analysis for a patient. A doctor can never write a patient's entry: the
 * symptom log is the patient's own record.
 *
 *   GET  /api/doctor/overview                          clinic-wide numbers
 *   GET  /api/doctor/patients?q&flag&sort&page         patient directory
 *   GET  /api/doctor/patients/:patientCode             one patient's summary
 *   GET  /api/doctor/patients/:patientCode/symptoms    their entries
 *   GET  /api/doctor/patients/:patientCode/analytics/:section
 *   POST /api/doctor/patients/:patientCode/assessments run the model for them
 *   GET  /api/doctor/patients/:patientCode/assessments their previous results
 *
 * Access control is the router-level role check below plus one lookup that turns
 * the patient code in the URL into a patient document. A code that does not
 * exist is a 404, and there is no way to reach a record by guessing an id.
 */

const express = require('express');

const User = require('../models/User');
const SymptomLog = require('../models/SymptomLog');
const Assessment = require('../models/Assessment');
const config = require('../config');
const { authenticate, requireRole } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { badRequest, notFound } = require('../lib/errors');
const { runAssessment } = require('../services/assessmentService');
const { DISCLAIMER } = require('../ml/model');
const analytics = require('../services/analytics');
const audit = require('../services/audit');
const shape = require('../shape');
const data = require('../services/patientData');
const v = require('../lib/validate');

const router = express.Router();

// Every route in this file is for doctors only.
router.use(authenticate, requireRole('doctor'));

/** Escape a user-typed search string so it cannot act as a regular expression. */
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Turn the patient code in the URL into a patient document.
 * Used by every per-patient route below, so the lookup and the 404 live in one
 * place. Attached as req.patient for the handler.
 */
async function loadPatient(req, res, next) {
  try {
    const patient = await User.findOne({ role: 'patient', patientCode: req.params.patientCode });
    if (!patient) throw notFound('No patient with that ID.');
    req.patient = patient;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/doctor/dashboard  (and /overview, the path this API used first)
 * The numbers on the clinic dashboard, plus the entries a doctor should look at
 * first (high severity or a red-flag rule hit).
 */
const dashboardHandler = asyncHandler(async (req, res) => {
    // The window every "recent" number on this page refers to.
    const WINDOW_DAYS = 14;
    const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // The independent counts run together rather than one after another.
    const [totalPatients, activePatients, new7, new30, totalEntries, totalAssessments] = await Promise.all([
      User.countDocuments({ role: 'patient' }),
      User.countDocuments({ role: 'patient', isActive: true }),
      User.countDocuments({ role: 'patient', createdAt: { $gte: weekAgo } }),
      User.countDocuments({ role: 'patient', createdAt: { $gte: monthAgo } }),
      SymptomLog.countDocuments({}),
      Assessment.countDocuments({}),
    ]);

    // Every entry from the window, newest first, with the patient attached. This
    // one read feeds the review queue, the rule alerts and the daily trend.
    const recent = await SymptomLog.find({ createdAt: { $gte: since } }).sort({ createdAt: -1 });
    const patientIds = [...new Set(recent.map((entry) => entry.patient.toString()))];
    const patients = await User.find({ _id: { $in: patientIds } });
    const byId = new Map(patients.map((patient) => [patient._id.toString(), patient]));

    // Attach the patient's name and code to an entry for the lists.
    const withPatient = (entry) => ({
      ...entry.toPublic(),
      patientCode: byId.get(entry.patient.toString())?.patientCode || null,
      patientName: byId.get(entry.patient.toString())?.fullName || 'Unknown patient',
    });

    // The review queue is severity at or above the threshold; rule alerts are
    // entries where a red-flag rule matched the patient's own words.
    const high = recent.filter((entry) => entry.severity >= config.highSeverityThreshold);
    const flagged = recent.filter((entry) => (entry.safetyFlags || []).length > 0);

    // A day-by-day trend for the window, including days with no entries, so the
    // chart has a fixed shape instead of gaps.
    const daily = new Map();
    for (let i = WINDOW_DAYS - 1; i >= 0; i -= 1) {
      const day = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      daily.set(day, []);
    }
    for (const entry of recent) {
      const day = entry.createdAt.toISOString().slice(0, 10);
      if (daily.has(day)) daily.get(day).push(entry.severity);
    }
    const dailyTrend = [...daily.entries()].map(([date, severities]) => ({
      date,
      entries: severities.length,
      averageSeverity: severities.length
        ? Math.round((severities.reduce((sum, value) => sum + value, 0) / severities.length) * 10) / 10
        : null,
    }));

    // Clinic-wide analytics over every entry, not just the window.
    const allEntries = await SymptomLog.find({}).select('description severity createdAt safetyFlags');

    res.json({
      metrics: {
        total_patients: totalPatients,
        active_patients: activePatients,
        total_symptom_entries: totalEntries,
        total_assessments: totalAssessments,
        new_patients_7_days: new7,
        new_patients_30_days: new30,
        patients_with_high_severity: new Set(high.map((entry) => entry.patient.toString())).size,
        high_severity_entries: high.length,
        rule_alert_entries: flagged.length,
        entries_last_14_days: recent.length,
        window_days: WINDOW_DAYS,
        high_severity_threshold: config.highSeverityThreshold,
      },
      severity_distribution: shape.analytics('severity-distribution', analytics.severityDistribution(allEntries)),
      symptom_frequency: shape.analytics('frequency', { symptoms: analytics.frequency(allEntries, 10) }).items,
      daily_trend: dailyTrend.map((day) => ({ date: day.date, entries: day.entries, average_severity: day.averageSeverity })),
      trend_timezone: 'UTC',
      recent_activity: recent.slice(0, 10).map((entry) => shape.entryOut(entry, byId.get(entry.patient.toString()))),
      review_queue: high.slice(0, 10).map((entry) => shape.entryOut(entry, byId.get(entry.patient.toString()))),
      rule_alerts: flagged.slice(0, 10).map((entry) => shape.entryOut(entry, byId.get(entry.patient.toString()))),
      notes: {
        review_queue: `Entries with severity ${config.highSeverityThreshold} or above in the last ${WINDOW_DAYS} days. A high score is a prompt for review, not an emergency.`,
        rule_alerts: "Entries where an explicit red-flag rule matched the patient's own words (for example 'chest pain'). The rules are separate from the model.",
      },
    });
});

// Two registrations of one handler, so the router tree lists both paths plainly.
router.get('/dashboard', dashboardHandler);
router.get('/overview', dashboardHandler);

/**
 * GET /api/doctor/patients
 * The directory: every patient with their entry count, average severity and
 * whether anything needs review.
 *
 * Query: q (name, email or patient ID), flag=flagged|all, sort=recent|severity|name,
 * page and pageSize.
 */
router.get(
  '/patients',
  asyncHandler(async (req, res) => {
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    // flag: all | high_severity | rule_alert  (the old "flagged" value still works)
    const flag = ['high_severity', 'rule_alert'].includes(req.query.flag)
      ? req.query.flag
      : req.query.flag === 'flagged'
        ? 'high_severity'
        : 'all';
    // status: all | active | inactive
    const status = ['active', 'inactive'].includes(req.query.status) ? req.query.status : 'all';
    const sort = ['recent', 'severity', 'name', 'entries', 'registered'].includes(req.query.sort) ? req.query.sort : 'recent';
    const page = Math.max(Number(req.query.page) || 1, 1);
    // The client sends page_size (the original's name); pageSize still works.
    const pageSize = Math.min(Math.max(Number(req.query.page_size || req.query.pageSize) || 10, 1), 50);

    // 1. One pass over the symptom log gives every patient's numbers.
    //    $sort before $group makes $first the newest entry, so the "latest"
    //    values and the lastEntryAt date all come from the same document.
    const stats = await SymptomLog.aggregate([
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$patient',
          totalEntries: { $sum: 1 },
          averageSeverity: { $avg: '$severity' },
          highSeverityEntries: {
            $sum: { $cond: [{ $gte: ['$severity', config.highSeverityThreshold] }, 1, 0] },
          },
          redFlagEntries: {
            $sum: { $cond: [{ $gt: [{ $size: { $ifNull: ['$safetyFlags', []] } }, 0] }, 1, 0] },
          },
          lastEntryAt: { $first: '$createdAt' },
          latestDescription: { $first: '$description' },
          latestSeverity: { $first: '$severity' },
        },
      },
    ]);
    const statsById = new Map(stats.map((row) => [row._id.toString(), row]));

    // 2. The patient accounts themselves, filtered by the search box.
    const filter = { role: 'patient' };
    if (status !== 'all') filter.isActive = status === 'active';
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ fullName: pattern }, { email: pattern }, { patientCode: pattern }];
    }
    const patients = await User.find(filter);

    // 3. Merge the two, apply the flag filter, then sort and page in memory.
    //    Fine at this scale; docs/DATA-MODEL.md notes the $lookup version to use
    //    when the patient count grows.
    let rows = patients.map((patient) => {
      const stat = statsById.get(patient._id.toString());
      return {
        patientCode: patient.patientCode,
        fullName: patient.fullName,
        email: patient.email,
        age: patient.age(),
        gender: patient.gender || null,
        isActive: patient.isActive,
        createdAt: patient.createdAt.toISOString(),
        totalEntries: stat?.totalEntries || 0,
        averageSeverity: stat?.averageSeverity ? Math.round(stat.averageSeverity * 10) / 10 : null,
        highSeverityEntries: stat?.highSeverityEntries || 0,
        redFlagEntries: stat?.redFlagEntries || 0,
        lastEntryAt: stat?.lastEntryAt ? stat.lastEntryAt.toISOString() : null,
        latestDescription: stat?.latestDescription || null,
        latestSeverity: stat?.latestSeverity || null,
      };
    });

    if (flag === 'high_severity') {
      rows = rows.filter((row) => row.highSeverityEntries > 0);
    } else if (flag === 'rule_alert') {
      rows = rows.filter((row) => row.redFlagEntries > 0);
    }

    if (sort === 'severity') {
      rows.sort((a, b) => (b.averageSeverity || 0) - (a.averageSeverity || 0));
    } else if (sort === 'name') {
      rows.sort((a, b) => a.fullName.localeCompare(b.fullName));
    } else if (sort === 'entries') {
      rows.sort((a, b) => b.totalEntries - a.totalEntries);
    } else if (sort === 'registered') {
      rows.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    } else {
      rows.sort((a, b) => new Date(b.lastEntryAt || 0) - new Date(a.lastEntryAt || 0));
    }

    const total = rows.length;
    const start = (page - 1) * pageSize;
    const items = rows.slice(start, start + pageSize).map((row) => ({
      patient_id: row.patientCode,
      full_name: row.fullName,
      age: row.age,
      gender: row.gender,
      registered_at: row.createdAt,
      is_active: row.isActive,
      total_entries: row.totalEntries,
      average_severity: row.averageSeverity,
      last_entry_at: row.lastEntryAt,
      latest_severity: row.latestSeverity,
      latest_description: row.latestDescription,
      high_severity_recent: row.highSeverityEntries > 0,
      rule_alert_recent: row.redFlagEntries > 0,
    }));
    res.json(shape.page(items, total, page, pageSize));
  })
);

/** GET /api/doctor/patients/:patientCode - one patient's profile and summary. */
router.get(
  '/patients/:patientCode',
  loadPatient,
  asyncHandler(async (req, res) => {
    // One payload with everything the detail page shows, so the page makes one
    // request instead of six.
    const logs = await data.loadLogsForAnalytics(req.patient._id);
    const assessments = await data.loadAssessments(req.patient._id, 10);

    // Reading a patient's clinical record is itself an auditable act.
    await audit.record({
      actor: req.user,
      actorRole: 'doctor',
      action: 'doctor.view_patient',
      targetType: 'patient',
      targetId: req.patient.patientCode || req.patient._id.toString(),
    });

    // The entries a red-flag rule fired on, with the flags and the words that
    // triggered them, so the clinician sees why.
    const safetyFlagEntries = logs
      .filter((entry) => (entry.safetyFlags || []).length > 0)
      .slice(0, 20)
      .map((entry) => ({
        entryId: entry._id.toString(),
        description: entry.description,
        createdAt: entry.createdAt.toISOString(),
        flags: entry.safetyFlags,
      }));

    res.json({
      profile: shape.profileOut(req.patient),
      summary: shape.analytics('summary', analytics.summary(logs)),
      history: logs.slice(0, 200).map((entry) => shape.symptomOut(entry, req.patient.patientCode)),
      severity_trend: shape.analytics('severity-trend', { points: analytics.severityTrend(logs) }).points,
      frequency: shape.analytics('frequency', { symptoms: analytics.frequency(logs) }).items,
      severity_distribution: shape.analytics('severity-distribution', analytics.severityDistribution(logs)),
      patterns: shape.analytics('patterns', { patterns: analytics.patterns(logs) }).patterns,
      insights: analytics.insights(logs).map((note) => ({ type: note.type, text: note.text })),
      assessments: assessments.map((item) => shape.assessmentOut(item, req.patient.patientCode, item.disclaimer)),
      safety_flags: safetyFlagEntries.map((entry) => ({
        symptom_id: entry.entryId,
        description: entry.description,
        created_at: entry.createdAt,
        flags: entry.flags,
      })),
      disclaimer: DISCLAIMER,
    });
  })
);

/** GET /api/doctor/patients/:patientCode/symptoms - their entries, newest first. */
router.get(
  '/patients/:patientCode/symptoms',
  loadPatient,
  asyncHandler(async (req, res) => {
    const { limit, offset } = data.pagination(req.query, { defaultLimit: 20, maxLimit: 100 });
    const { entries, total } = await data.loadLogPage(req.patient._id, { limit, offset });
    res.json(shape.symptomPage(entries, total, limit, offset, req.patient.patientCode));
  })
);

/** GET /api/doctor/patients/:patientCode/analytics/:section - one analytics view. */
router.get(
  '/patients/:patientCode/analytics/:section',
  loadPatient,
  asyncHandler(async (req, res) => {
    const logs = await data.loadLogsForAnalytics(req.patient._id);
    const section = req.params.section;
    res.json(shape.analytics(section, data.resolveSection(logs, section)));
  })
);

/**
 * POST /api/doctor/patients/:patientCode/assessments - run the model for a patient.
 * Body: { "symptoms": [...] } to name symptoms, or {} to use their recent entries.
 */
router.post(
  '/patients/:patientCode/assessments',
  loadPatient,
  asyncHandler(async (req, res) => {
    const symptoms = req.body?.symptoms;
    if (symptoms !== undefined && !Array.isArray(symptoms)) {
      throw badRequest('symptoms must be a list of symptom names.', { symptoms: 'Send a list of names.' });
    }
    const assessment = await runAssessment(req.patient, { symptoms, source: 'manual' });
    res.status(201).json(shape.assessmentOut(assessment, req.patient.patientCode, assessment.disclaimer));
  })
);

/** GET /api/doctor/patients/:patientCode/assessments - their previous results. */
router.get(
  '/patients/:patientCode/assessments',
  loadPatient,
  asyncHandler(async (req, res) => {
    const limit = v.queryInteger(req.query.limit, 10, { min: 1, max: 50 });
    const assessments = await data.loadAssessments(req.patient._id, limit);
    res.json(assessments.map((item) => shape.assessmentOut(item, req.patient.patientCode, item.disclaimer)));
  })
);

module.exports = router;
