/**
 * routes/auth.js
 * -----------------------------------------------------------------------------
 * Purpose: the four endpoints about identity.
 *
 *   POST /api/auth/register  create a patient account
 *   POST /api/auth/login     check email + password, hand back a token
 *   GET  /api/auth/me        who am I (used on page reload)
 *   POST /api/auth/logout    revoke the current token
 *
 * Three behaviours worth knowing:
 *   - registration does NOT sign the patient in. The server returns the generated
 *     patient ID, the client shows it, and the patient signs in with the password
 *     they just chose. That is one extra step for a clearer record: the person
 *     leaves knowing their own patient ID.
 *   - a wrong password and an unknown email take the same time and return the same
 *     message, so the endpoint cannot be used to find out who has an account.
 *   - repeated failures for one email lock that email out for a few minutes, and a
 *     successful sign-in clears the count.
 */

const express = require('express');
const bcrypt = require('bcryptjs');

const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const { signToken, authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { badRequest, conflict, unauthorized, forbidden, tooMany } = require('../lib/errors');
const { nextPatientCode } = require('../services/patientCode');
const audit = require('../services/audit');
const shape = require('../shape');
const lockout = require('../services/loginLockout');
const config = require('../config');
const v = require('../lib/validate');

const router = express.Router();

/**
 * POST /api/auth/register
 * Patients register themselves. Doctor and admin accounts are created by an admin
 * or by the seed script, never through a public form.
 */
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    // 1. Validate every field and collect the problems together.
    // The client sends the original API's field names (full_name, date_of_birth,
    // confirm_password); the camelCase spellings still work for hand-written calls.
    const fullName = v.requiredString(body.full_name !== undefined ? body.full_name : body.fullName, 'full_name', {
      min: 2,
      max: 120,
      label: 'Full name',
    });
    const email = v.requiredEmail(body.email);
    const password = v.requiredPassword(body.password);
    const confirmation = body.confirm_password !== undefined ? body.confirm_password : body.confirmPassword;
    if (password !== confirmation) {
      throw badRequest('Passwords do not match.', { confirm_password: 'Passwords do not match.' });
    }
    const dateOfBirth = v.requiredPastDate(
      body.date_of_birth !== undefined ? body.date_of_birth : body.dateOfBirth,
      'date_of_birth'
    );
    const gender = body.gender ? v.oneOf(body.gender, 'gender', ['female', 'male', 'non-binary', 'prefer_not_to_say'], 'Gender') : null;
    const phone = v.optionalString(body.phone, 'phone', { max: 30, label: 'Phone' });
    if (phone && !/^[+()\-\s\d]{6,30}$/.test(phone)) {
      throw badRequest('Phone number may only contain digits, spaces, + ( ) -.', { phone: 'Use digits, spaces, + ( ) - only.' });
    }

    // 2. Emails are the login identity, so they must be unique across every role.
    if (await User.exists({ email })) {
      throw conflict('An account with this email already exists.', { email: 'Already registered.' });
    }

    // 3. Hash the password. bcrypt adds its own salt, so two people with the same
    //    password still get different hashes.
    const passwordHash = await bcrypt.hash(password, 12);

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

    // 5. Record it, then hand back the ID. No token: the patient signs in next.
    await audit.record({
      actor: user,
      actorRole: 'patient',
      action: 'patient.register',
      targetType: 'patient',
      targetId: patientCode,
      detail: email,
    });

    res.status(201).json({
      message: 'Patient registration successful.',
      patient_id: patientCode,
      full_name: user.fullName,
      email: user.email,
    });
  })
);

/**
 * POST /api/auth/login
 * One route for every role: the account row decides which portal the client opens.
 */
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const email = v.requiredEmail(req.body?.email);
    const password = req.body?.password;
    if (typeof password !== 'string' || password.length === 0) {
      throw unauthorized('Enter your email and password.');
    }

    // 1. Refuse early when this email is locked out. The message says how long.
    const locked = lockout.check(email);
    if (locked.locked) {
      throw tooMany(`Too many failed sign-in attempts. Try again in ${locked.minutesLeft} minute${locked.minutesLeft === 1 ? '' : 's'}.`);
    }

    // 2. Look the account up by email. It may not exist.
    const user = await User.findOne({ email });

    // 3. Compare against a dummy hash when the account does not exist, so a wrong
    //    email and a wrong password take the same time. That closes a timing side
    //    channel that would otherwise reveal which emails are registered.
    const hash = user ? user.passwordHash : '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinva';
    const passwordMatches = await bcrypt.compare(password, hash);

    if (!user || !passwordMatches) {
      lockout.fail(email);
      await audit.record({
        actor: user || null,
        actorRole: user ? user.role : 'anonymous',
        action: 'auth.login_failed',
        targetType: user ? user.role : null,
        targetId: user ? user._id.toString() : null,
        detail: 'Invalid credentials',
        // The caller already gets the real reason; a failed log must not hide it.
        soft: true,
      });
      throw unauthorized('Incorrect email or password.');
    }

    // 4. A switched-off account is refused, and told why (403, not 401: the
    //    credentials were right, the account is not allowed in).
    if (!user.isActive) {
      await audit.record({
        actor: user,
        actorRole: user.role,
        action: 'auth.login_blocked',
        targetType: user.role,
        targetId: user._id.toString(),
        detail: 'Account deactivated',
        soft: true,
      });
      throw forbidden('This account has been deactivated. Contact an administrator.');
    }

    // 5. Success clears the failure count for this email.
    lockout.clear(email);
    await audit.record({
      actor: user,
      actorRole: user.role,
      action: 'auth.login',
      targetType: user.role,
      targetId: user._id.toString(),
    });

    res.json(shape.tokenOut(signToken(user), user, tokenSeconds()));
  })
);

/** The token lifetime in seconds, for a client that wants to warn before expiry. */
function tokenSeconds() {
  const match = /^(\d+)([smhd])$/.exec(String(config.jwtExpiresIn));
  if (!match) return null;
  const value = Number(match[1]);
  const unit = { s: 1, m: 60, h: 3600, d: 86400 }[match[2]];
  return value * unit;
}

/** GET /api/auth/me - the client calls this on page load to restore a session. */
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json(shape.userOut(req.user));
  })
);

/**
 * POST /api/auth/logout - end the session for real.
 * The token's id is remembered until it would have expired, so a copy of it is
 * useless after this call, not just deleted from one browser.
 */
router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.token?.jti && req.token?.exp) {
      await RevokedToken.updateOne(
        { jti: req.token.jti },
        { $setOnInsert: { jti: req.token.jti, expiresAt: new Date(req.token.exp * 1000) } },
        { upsert: true }
      );
    }
    await audit.record({
      actor: req.user,
      actorRole: req.user.role,
      action: 'auth.logout',
    });
    res.json({ message: 'Signed out. This token can no longer be used.' });
  })
);

module.exports = router;
