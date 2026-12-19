/**
 * middleware/errors.js
 * -----------------------------------------------------------------------------
 * Purpose: turn every failure into the same JSON shape, so the React client has
 * one error path instead of a dozen special cases.
 *
 * Response shape:
 *   { "error": { "message": "...", "code": "...", "fields": { "field": "why" } } }
 *
 * Four kinds of error arrive here:
 *   - AppError, thrown on purpose by a route or a validator
 *   - Mongoose validation errors (a schema rule was broken)
 *   - Mongoose cast errors (a malformed id in the URL)
 *   - duplicate key errors (a unique index rejected the write)
 */

const { AppError } = require('../lib/errors');

/** 404 for any route that matched nothing. */
function notFoundHandler(req, res) {
  res.status(404).json({
    error: { message: `No route matches ${req.method} ${req.originalUrl}`, code: 'route_not_found' },
  });
}

/** The single error handler Express calls when next(error) is used. */
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  // 1. Errors we threw on purpose: pass the status and fields straight through.
  if (error instanceof AppError) {
    return res.status(error.status).json({
      error: { message: error.message, code: error.code, fields: error.fields },
    });
  }

  // 2. A schema rule failed (for example severity outside 1-10 reaching Mongoose).
  if (error.name === 'ValidationError' && error.errors) {
    const fields = {};
    for (const [field, detail] of Object.entries(error.errors)) fields[field] = detail.message;
    return res.status(400).json({
      error: { message: 'Please fix the highlighted fields.', code: 'validation_error', fields },
    });
  }

  // 3. A malformed ObjectId in a URL, e.g. /symptoms/abc.
  if (error.name === 'CastError') {
    return res.status(400).json({
      error: { message: `Invalid value for ${error.path}.`, code: 'bad_request' },
    });
  }

  // 4. A unique index rejected the write (duplicate email, duplicate request id).
  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern || {})[0] || 'field';
    return res.status(409).json({
      error: { message: `That ${field} is already in use.`, code: 'conflict', fields: { [field]: 'Already in use.' } },
    });
  }

  // 5. Anything else is a bug. Log it in full, tell the client nothing specific.
  console.error('[error]', error);
  return res.status(500).json({
    error: { message: 'Something went wrong on the server.', code: 'server_error' },
  });
}

module.exports = { notFoundHandler, errorHandler };
