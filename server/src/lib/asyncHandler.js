/**
 * lib/asyncHandler.js
 * -----------------------------------------------------------------------------
 * Purpose: let route handlers be `async` without a try/catch in every one.
 *
 * Express 4 does not catch a rejected promise from an async handler: the request
 * would hang. Wrapping the handler forwards the error to the error middleware
 * instead, so a failed database call becomes a clean 500 response.
 */

/**
 * @param {Function} handler async (req, res, next) => void
 * @returns {Function} a normal Express handler
 */
function asyncHandler(handler) {
  return function wrapped(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

module.exports = { asyncHandler };
