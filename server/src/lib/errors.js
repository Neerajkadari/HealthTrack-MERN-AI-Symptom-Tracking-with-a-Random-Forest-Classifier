/**
 * lib/errors.js
 * -----------------------------------------------------------------------------
 * Purpose: one error type for the whole API, so every failure reaches the client
 * in the same JSON shape:
 *
 *   { "error": { "message": "...", "code": "bad_request", "fields": {...} } }
 *
 * Routes throw these; the error middleware in middleware/errors.js turns them
 * into responses. That keeps try/catch noise out of the route handlers.
 */

/** An error we caused on purpose, with an HTTP status the client should see. */
class AppError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} message readable message shown to the client
   * @param {string} code short machine-readable code, e.g. "not_found"
   * @param {object} [fields] per-field validation messages, e.g. { severity: "..." }
   */
  constructor(status, message, code, fields) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

// Shorthand constructors for the four cases used across the routes.
const badRequest = (message, fields) => new AppError(400, message, 'bad_request', fields);
const unauthorized = (message = 'Sign in to continue.') => new AppError(401, message, 'unauthorized');
const forbidden = (message = 'You do not have access to this.') => new AppError(403, message, 'forbidden');
const notFound = (message = 'Not found.') => new AppError(404, message, 'not_found');
const conflict = (message, fields) => new AppError(409, message, 'conflict', fields);
const tooMany = (message, fields) => new AppError(429, message, 'too_many_requests', fields);

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict, tooMany };
