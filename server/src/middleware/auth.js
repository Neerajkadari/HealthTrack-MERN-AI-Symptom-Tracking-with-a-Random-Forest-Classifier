/**
 * middleware/auth.js
 * -----------------------------------------------------------------------------
 * Purpose: everything about proving who is calling the API.
 *
 * Three steps, always in this order:
 *   1. read the Bearer token and verify its signature and expiry
 *   2. refuse it if it was signed out (the jti is in revoked_tokens)
 *   3. load the account from MongoDB and refuse a missing or deactivated one
 *
 * Loading the user on every request costs one indexed query and buys something
 * important: switching an account off takes effect on the next request instead of
 * waiting for the token to expire. The token only carries an id and a role; it is
 * a claim, and the database row is the truth.
 */

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const { unauthorized, forbidden } = require('../lib/errors');

/**
 * Create the signed token handed to the browser after sign-in.
 *
 * `jti` (a random id) is what makes sign-out possible: the server remembers the
 * ids it has revoked, so a token that was signed out stops working immediately.
 *
 * @param {object} user a Mongoose user document
 */
function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role, jti: crypto.randomUUID() },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

/**
 * Express middleware: attach `req.user` when the request carries a usable token.
 * Rejects with 401 for a missing, invalid, expired or revoked token, and with 403
 * for an account that exists but has been switched off.
 */
async function authenticate(req, res, next) {
  try {
    // Expected header: "Authorization: Bearer <token>"
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw unauthorized('Sign in to continue.');
    }

    // Verify the signature and the expiry date.
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch (error) {
      throw unauthorized(error.name === 'TokenExpiredError' ? 'Your session expired. Sign in again.' : 'Invalid session token.');
    }

    // A signed-out token is refused even though its signature is valid.
    if (payload.jti && (await RevokedToken.exists({ jti: payload.jti }))) {
      throw unauthorized('This session has been signed out.');
    }

    // Load the account the token points at. It may have been deleted.
    const user = await User.findById(payload.sub);
    if (!user) throw unauthorized('This account no longer exists.');
    if (!user.isActive) throw forbidden('This account has been deactivated. Contact an administrator.');

    // The rest of the request reads req.user and never the token again.
    req.user = user;
    req.token = payload;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Express middleware: allow only the listed roles.
 * @param {...string} roles e.g. requireRole('doctor')
 */
function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user) return next(unauthorized('Sign in to continue.'));
    if (!roles.includes(req.user.role)) {
      return next(forbidden('This area is for ' + roles.join(' and ') + ' accounts.'));
    }
    return next();
  };
}

/**
 * Middleware for the two symptom endpoints in open review mode: a request with no
 * token is allowed through (req.user stays undefined), a request that does send
 * one is fully checked. Used only when OPEN_SYMPTOM_API is on.
 */
function optionalAuthenticate(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header && config.openSymptomApi) return next();
  return authenticate(req, res, next);
}

module.exports = { authenticate, requireRole, signToken, optionalAuthenticate };
