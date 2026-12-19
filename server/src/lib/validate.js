/**
 * lib/validate.js
 * -----------------------------------------------------------------------------
 * Purpose: the small set of input checks the API needs, written by hand.
 *
 * Why hand-written instead of a validation library: every rule here is short and
 * readable, it keeps the dependency list small, and the rules are exactly what
 * the interview conversation is about (what do you accept, what do you reject,
 * and what message does the client get back).
 *
 * Every function throws an AppError with status 400 and a `fields` map, so the
 * React forms can highlight the exact input that was wrong.
 */

const { badRequest } = require('./errors');

/** Collect field errors and throw them all at once, so a form shows every problem. */
class FieldErrors {
  constructor() {
    this.fields = {};
  }

  /** Record an error for one field (first error per field wins). */
  add(field, message) {
    if (!this.fields[field]) this.fields[field] = message;
    return this;
  }

  /** Throw a 400 with all collected field errors, or return quietly. */
  throwIfAny(message = 'Please fix the highlighted fields.') {
    if (Object.keys(this.fields).length > 0) {
      throw badRequest(message, this.fields);
    }
  }
}

/** Normalise whitespace so "  John   Doe " becomes "John Doe". */
function squash(value) {
  return String(value).replace(/\s+/g, ' ').trim();
}

/** A required text field with a minimum and maximum length. */
function requiredString(value, field, { min = 1, max = 200, label } = {}) {
  const name = label || field;
  if (typeof value !== 'string' || value.trim() === '') {
    throw badRequest(`${name} is required.`, { [field]: `${name} is required.` });
  }
  const clean = squash(value);
  if (clean.length < min) {
    throw badRequest(`${name} must be at least ${min} characters.`, {
      [field]: `${name} must be at least ${min} characters.`,
    });
  }
  if (clean.length > max) {
    throw badRequest(`${name} must be at most ${max} characters.`, {
      [field]: `${name} must be at most ${max} characters.`,
    });
  }
  return clean;
}

/** An optional text field: undefined and "" both become null. */
function optionalString(value, field, { max = 2000, label } = {}) {
  if (value === undefined || value === null) return null;
  const clean = squash(value);
  if (clean === '') return null;
  if (clean.length > max) {
    const name = label || field;
    throw badRequest(`${name} must be at most ${max} characters.`, {
      [field]: `${name} must be at most ${max} characters.`,
    });
  }
  return clean;
}

/** A whole number inside an inclusive range (used for severity 1-10). */
function requiredInteger(value, field, { min, max, label } = {}) {
  const name = label || field;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed)) {
    throw badRequest(`${name} must be a whole number.`, { [field]: `${name} must be a whole number.` });
  }
  if (parsed < min || parsed > max) {
    throw badRequest(`${name} must be between ${min} and ${max}.`, {
      [field]: `${name} must be between ${min} and ${max}.`,
    });
  }
  return parsed;
}

/** A syntactically valid email address, lower-cased so logins are case-insensitive. */
function requiredEmail(value, field = 'email') {
  if (typeof value !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())) {
    throw badRequest('Enter a valid email address.', { [field]: 'Enter a valid email address.' });
  }
  return value.trim().toLowerCase();
}

/** An ISO date (YYYY-MM-DD or full ISO string) that must be in the past. */
function requiredPastDate(value, field, label = 'Date of birth') {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) {
    throw badRequest(`${label} must be a date.`, { [field]: `${label} must be a date.` });
  }
  const today = new Date();
  if (date >= today) {
    throw badRequest(`${label} must be in the past.`, { [field]: `${label} must be in the past.` });
  }
  // 150 years back is a sanity limit against typos like the year 0202.
  if (today.getTime() - date.getTime() > 150 * 366 * 24 * 60 * 60 * 1000) {
    throw badRequest(`${label} is not plausible.`, { [field]: `${label} is not plausible.` });
  }
  return date;
}

/** A value that must be one of a fixed list (roles, gender, status). */
function oneOf(value, field, allowed, label) {
  if (!allowed.includes(value)) {
    const message = `${label || field} must be one of: ${allowed.join(', ')}.`;
    throw badRequest(message, { [field]: message });
  }
  return value;
}

/**
 * Password rules: at least 8 characters, at most 72 bytes (bcrypt's limit),
 * and at least one letter and one digit.
 */
function requiredPassword(value, field = 'password') {
  if (typeof value !== 'string' || value.length < 8) {
    const message = 'Password must be at least 8 characters.';
    throw badRequest(message, { [field]: message });
  }
  if (Buffer.byteLength(value, 'utf8') > 72) {
    const message = 'Password must be at most 72 bytes.';
    throw badRequest(message, { [field]: message });
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    const message = 'Password must contain at least one letter and one digit.';
    throw badRequest(message, { [field]: message });
  }
  return value;
}

/** Read a positive integer from a query string, with a default and a cap. */
function queryInteger(value, fallback, { min = 1, max = 200 } = {}) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

module.exports = {
  FieldErrors,
  squash,
  requiredString,
  optionalString,
  requiredInteger,
  requiredEmail,
  requiredPastDate,
  oneOf,
  requiredPassword,
  queryInteger,
};
