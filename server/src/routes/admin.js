/**
 * routes/admin.js
 * -----------------------------------------------------------------------------
 * Purpose: the administrator's side of the app, kept deliberately small.
 *
 * An admin does not touch clinical data. The three things an admin can do are:
 *
 *   GET   /api/admin/overview            every patient and doctor, with counts
 *   POST  /api/admin/doctors             create a doctor account
 *   PATCH /api/admin/users/:id/status    switch any account on or off
 *
 * Why these three and nothing more: the product question is "who can use this
 * system, and can a departed employee still get in". Reading a patient's symptom
 * history is a clinical act, so it stays with doctors. That boundary is the point
 * of having a third role at all, and it is written down in docs/ARCHITECTURE.md.
 *
 * Every route in this file is guarded by the same router-level check: a valid
 * token, and the admin role on the account row.
 */

const express = require('express');
const bcrypt = require('bcryptjs');

const User = require('../models/User');
const SymptomLog = require('../models/SymptomLog');
const Assessment = require('../models/Assessment');
const { authenticate, requireRole } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { badRequest, notFound, conflict } = require('../lib/errors');
const v = require('../lib/validate');

const router = express.Router();

// Authentication first, then the role check. Anything below this line can assume
// req.user exists and is an admin.
router.use(authenticate, requireRole('admin'));

/**
 * GET /api/admin/overview
 * The account dashboard: totals, every patient with their entry count, and every
 * doctor. No symptom text and no clinical detail, because an admin does not need
 * it to manage accounts.
 */
router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    // The independent counts run together rather than one after another.
    const [patients, doctors, admins, entries, assessments] = await Promise.all([
      User.find({ role: 'patient' }).sort({ createdAt: 1 }),
      User.find({ role: 'doctor' }).sort({ createdAt: 1 }),
      User.find({ role: 'admin' }).sort({ createdAt: 1 }),
      SymptomLog.countDocuments({}),
      Assessment.countDocuments({}),
    ]);

    // One aggregation gives every patient's entry count and last activity, which
    // avoids a query per patient on the dashboard.
    const perPatient = await SymptomLog.aggregate([
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$patient',
          totalEntries: { $sum: 1 },
          lastEntryAt: { $first: '$createdAt' },
        },
      },
    ]);
    const statsById = new Map(perPatient.map((row) => [row._id.toString(), row]));

    // The shape the client renders. Patient rows carry the counts; doctor rows
    // carry only account facts, because doctors own no records of their own.
    const patientRows = patients.map((patient) => {
      const stat = statsById.get(patient._id.toString());
      return {
        id: patient._id.toString(),
        role: 'patient',
        fullName: patient.fullName,
        email: patient.email,
        patientCode: patient.patientCode || null,
        isActive: patient.isActive,
        isDemo: patient.isDemo,
        createdAt: patient.createdAt.toISOString(),
        totalEntries: stat?.totalEntries || 0,
        lastEntryAt: stat?.lastEntryAt ? stat.lastEntryAt.toISOString() : null,
      };
    });

    const doctorRows = doctors.map((doctor) => ({
      id: doctor._id.toString(),
      role: 'doctor',
      fullName: doctor.fullName,
      email: doctor.email,
      isActive: doctor.isActive,
      isDemo: doctor.isDemo,
      createdAt: doctor.createdAt.toISOString(),
    }));

    const adminRows = admins.map((admin) => ({
      id: admin._id.toString(),
      role: 'admin',
      fullName: admin.fullName,
      email: admin.email,
      isActive: admin.isActive,
      isDemo: admin.isDemo,
      createdAt: admin.createdAt.toISOString(),
    }));

    res.json({
      totals: {
        patients: patients.length,
        activePatients: patients.filter((patient) => patient.isActive).length,
        doctors: doctors.length,
        activeDoctors: doctors.filter((doctor) => doctor.isActive).length,
        admins: admins.length,
        entries,
        assessments,
      },
      patients: patientRows,
      doctors: doctorRows,
      admins: adminRows,
    });
  })
);

/**
 * POST /api/admin/doctors
 * Create a doctor account. Doctors cannot register themselves: a public form that
 * can mint clinical access is a hole, so the only path is an admin here (or the
 * seed script on a fresh deployment).
 *
 * Body: { fullName, email, password }
 */
router.post(
  '/doctors',
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    // 1. Validate the three fields, reusing the same rules the patient form uses.
    const fullName = v.requiredString(body.fullName, 'fullName', { min: 2, max: 120, label: 'Full name' });
    const email = v.requiredEmail(body.email);
    const password = v.requiredPassword(body.password);

    // 2. The email is the login identity, so it must be unused across every role.
    if (await User.exists({ email })) {
      throw conflict('An account with this email already exists.', { email: 'Already registered.' });
    }

    // 3. Create the account. No patientCode: that field belongs to patients.
    const doctor = await User.create({
      role: 'doctor',
      fullName,
      email,
      passwordHash: await bcrypt.hash(password, 10),
    });

    res.status(201).json({
      message: 'Doctor account created.',
      user: doctor.toPublic(),
    });
  })
);

/**
 * PATCH /api/admin/users/:id/status
 * Switch any account on or off. Deactivating keeps every record and blocks
 * sign-in immediately, because the auth middleware re-reads the account on every
 * request instead of trusting the token's claims.
 *
 * Body: { isActive: true | false }
 */
router.patch(
  '/users/:id/status',
  asyncHandler(async (req, res) => {
    const isActive = req.body?.isActive;
    if (typeof isActive !== 'boolean') {
      throw badRequest('isActive must be true or false.', { isActive: 'Send true or false.' });
    }

    const target = await User.findById(req.params.id);
    if (!target) throw notFound('No account with that id.');

    // An admin locking themselves out would need a database edit to undo, so the
    // API refuses that one case outright.
    if (target._id.equals(req.user._id)) {
      throw badRequest('You cannot switch your own account off.', {
        isActive: 'Ask another admin, or use the database.',
      });
    }

    target.isActive = isActive;
    await target.save();

    res.json({
      message: isActive ? 'Account switched on.' : 'Account switched off.',
      user: target.toPublic(),
    });
  })
);

module.exports = router;
