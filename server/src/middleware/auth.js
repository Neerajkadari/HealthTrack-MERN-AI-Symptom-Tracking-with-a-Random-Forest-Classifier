/**
 * middleware/auth.js
 * -----------------------------------------------------------------------------
 * Purpose: everything about proving who is calling the API.
 *
 * Two steps, always in this order:
 *   1. authenticate - read the Bearer token, verify its signature, then load the
 *      user from MongoDB. Loading the user on every request costs one indexed
 *      query and buys something important: deactivating an account takes effect
 *      on the next request instead of waiting for the token to expire.
 *   2. requireRole  - check that the signed-in user is allowed on this route.
 *
 * The token itself only carries an id and a role. It is a claim, not the truth:
 * the database row is the truth.
 */

const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const { unauthorized, forbidden } = require('../lib/errors');

/**
 * Create the signed token handed to the browser after login.
 * @param {object} user a Mongoose user document
 */
function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

/**
 * Express middleware: attach `req.user` when the request carries a valid token.
 * Rejects with 401 when the header is missing, the token is invalid or expired,
 * or the account has been deactivated.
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

    // Load the account the token points at. It may have been deleted.
    const user = await User.findById(payload.sub);
    if (!user) throw unauthorized('This account no longer exists.');
    if (!user.isActive) throw unauthorized('This account is deactivated.');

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

module.exports = { authenticate, requireRole, signToken };
