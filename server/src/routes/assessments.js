/**
 * routes/assessments.js
 * -----------------------------------------------------------------------------
 * Purpose: read one saved model result by its id.
 *
 *   GET /api/assessments/:id   the patient who owns it, or any doctor
 *
 * Why this exists next to the per-patient list: a link to a single result (in a
 * note, in an email to a colleague) should open that result without loading the
 * whole history. The ownership check is the point of the file: a patient can only
 * read their own, and an admin cannot read any.
 */

const express = require('express');

const Assessment = require('../models/Assessment');
const User = require('../models/User');
const { authenticate, requireRole } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { notFound, forbidden } = require('../lib/errors');
const { assessmentToPublic } = require('../services/patientData');

const router = express.Router();

router.get(
  '/:id',
  authenticate,
  requireRole('patient', 'doctor'),
  asyncHandler(async (req, res) => {
    // A malformed id is a 404, not a cast error: the client should see the same
    // answer as for an id that simply does not exist.
    let assessment = null;
    try {
      assessment = await Assessment.findById(req.params.id);
    } catch {
      assessment = null;
    }
    if (!assessment) throw notFound('No assessment with that id.');

    if (req.user.role === 'patient' && !assessment.patient.equals(req.user._id)) {
      throw forbidden('You do not have access to this assessment.');
    }

    const patient = await User.findById(assessment.patient).select('fullName patientCode');
    res.json({
      assessment: {
        ...assessmentToPublic(assessment),
        patientCode: patient?.patientCode || null,
        patientName: patient?.fullName || null,
      },
    });
  })
);

module.exports = router;
