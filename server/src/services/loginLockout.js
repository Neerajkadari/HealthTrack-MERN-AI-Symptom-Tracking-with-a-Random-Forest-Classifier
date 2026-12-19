/**
 * services/loginLockout.js
 * -----------------------------------------------------------------------------
 * Purpose: stop password guessing against one account.
 *
 * The rule, the same one the original HealthTrack used: after N failed attempts
 * for an email inside the window, that email is refused until the window passes.
 * A successful sign-in clears the count.
 *
 * Why keyed by email rather than by IP: an attacker with many addresses is not
 * slowed by an IP limit, and an office behind one address is punished by it. The
 * account is the thing being protected.
 *
 * This is an in-memory counter, which is enough for one server process. With
 * several instances it belongs in a shared store; docs/ARCHITECTURE.md says so.
 */

const config = require('../config');

// email -> array of failure timestamps (ms)
const failures = new Map();

/** Drop failures older than the window, so the count is always "recent". */
function recent(email, now) {
  const windowMs = config.lockoutMinutes * 60 * 1000;
  const kept = (failures.get(email) || []).filter((at) => now - at < windowMs);
  if (kept.length === 0) failures.delete(email);
  else failures.set(email, kept);
  return kept;
}

/**
 * Is this email currently locked?
 * @param {string} email
 * @returns {{locked: boolean, minutesLeft?: number}}
 */
function check(email, now = Date.now()) {
  const kept = recent(email, now);
  if (kept.length < config.maxFailedLogins) return { locked: false };
  const windowMs = config.lockoutMinutes * 60 * 1000;
  const oldest = Math.min(...kept);
  const minutesLeft = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 60000));
  return { locked: true, minutesLeft };
}

/** Count one failed attempt for this email. */
function fail(email, now = Date.now()) {
  const kept = recent(email, now);
  kept.push(now);
  failures.set(email, kept);
}

/** A successful sign-in clears the record for that email. */
function clear(email) {
  failures.delete(email);
}

/** Used by the tests so one file cannot leak state into the next. */
function reset() {
  failures.clear();
}

module.exports = { check, fail, clear, reset };
