/**
 * routes/auth.js
 * -----------------------------------------------------------------------------
 * Purpose: the four endpoints about identity.
 *
 *   POST /api/auth/register  create a patient account
 *   POST /api/auth/login     check email + password, hand back a token
 *   GET  /api/auth/me        who am I (used on page reload)
 *   POST /api/auth/logout    acknowledge a sign-out
 *
 * Why logout does nothing on the server: a JWT is checked by signature, not by
 * a server-side session row, so the honest way to end a session is for the
 * browser to delete the token. That is a deliberate trade (stateless, scales
 * easily) and it is written down in docs/ARCHITECTURE.md.
 */

const express = require('express');
const bcrypt = require('bcryptjs');

const User = require('../models/User');
const { signToken, authenticate } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');
const { asyncHandler } = require('../lib/asyncHandler');
const { badRequest, conflict, unauthorized } = require('../lib/errors');
const { nextPatientCode } = require('../services/patientCode');
const v = require('../lib/validate');

const router = express.Router();

// Ten sign-in attempts per 15 minutes per IP + email pair.
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: 'login' });

/**
 * POST /api/auth/register
 * Patients register themselves. Doctor accounts are created by the seed script
 * or directly in the database, never through a public form.
 */
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    // 1. Validate every field and collect the problems together.
    const fullName = v.requiredString(body.fullName, 'fullName', { min: 2, max: 120, label: 'Full name' });
    const email = v.requiredEmail(body.email);
    const password = v.requiredPassword(body.password);
    if (password !== body.confirmPassword) {
      throw badRequest('Passwords do not match.', { confirmPassword: 'Passwords do not match.' });
    }
    const dateOfBirth = v.requiredPastDate(body.dateOfBirth, 'dateOfBirth');
    const gender = body.gender ? v.oneOf(body.gender, 'gender', ['female', 'male', 'non-binary', 'prefer_not_to_say'], 'Gender') : null;
    const phone = v.optionalString(body.phone, 'phone', { max: 30, label: 'Phone' });
    if (phone && !/^[+()\-\s\d]{6,30}$/.test(phone)) {
      throw badRequest('Phone number may only contain digits, spaces, + ( ) -.', { phone: 'Use digits, spaces, + ( ) - only.' });
    }

    // 2. Emails are the login identity, so they must be unique.
    if (await User.exists({ email })) {
      throw conflict('An account with this email already exists.', { email: 'Already registered.' });
    }

    // 3. Hash the password. bcrypt adds its own salt, so two users with the same
    //    password still get different hashes.
    const passwordHash = await bcrypt.hash(password, 10);

    // 4. Allocate the patient's public ID and create the account.
    const patientCode = await nextPatientCode();
    const user = await User.create({
      role: 'patient',
      fullName,
      email,
      passwordHash,
      patientCode,
      dateOfBirth,
      gender,
      phone,
    });

    // 5. Sign them straight in: one fewer step before they can log a symptom.
    const token = signToken(user);
    res.status(201).json({
      message: 'Account created.',
      token,
      user: user.toPublic(),
    });
  })
);

/**
 * POST /api/auth/login
 * One route for both roles: the account row decides which portal the client opens.
 */
router.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const email = v.requiredEmail(req.body?.email);
    const password = req.body?.password;
    if (typeof password !== 'string' || password.length === 0) {
      throw unauthorized('Enter your email and password.');
    }

    // Look the account up by email. It may not exist.
    const user = await User.findOne({ email });

    // Compare against a dummy hash when the account does not exist, so a wrong
    // email and a wrong password take the same time. That closes a timing side
    // channel that would otherwise reveal which emails are registered.
    const hash = user ? user.passwordHash : '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinva';
    const passwordMatches = await bcrypt.compare(password, hash);

    if (!user || !passwordMatches) {
      throw unauthorized('Email or password is incorrect.');
    }
    if (!user.isActive) {
      throw unauthorized('This account is deactivated.');
    }

    res.json({
      token: signToken(user),
      user: user.toPublic(),
    });
  })
);

/** GET /api/auth/me - the client calls this on page load to restore a session. */
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user.toPublic() });
  })
);

/** POST /api/auth/logout - the client drops the token; the server just confirms. */
router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ message: 'Signed out. Discard the token on the client.' });
  })
);

module.exports = router;
