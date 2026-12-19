/**
 * services/audit.js
 * -----------------------------------------------------------------------------
 * Purpose: the one function the rest of the API calls to write an audit row.
 *
 * The rule that makes the log trustworthy: an action and its audit row are one
 * unit. The original project got that from a database transaction, which commits
 * both or neither. MongoDB gives us the same guarantee here by refusing to let the
 * action stand on its own:
 *
 *   1. the row is written inside the request that performs the action, and awaited
 *   2. a failed write is retried once, because the usual cause is a blip
 *   3. if it still fails, the request fails with a 500 and a plain explanation, so
 *      nobody is told an action succeeded when the log has no record of it
 *
 * Events that describe a failure the caller is already reporting (a wrong password,
 * a switched-off account) pass `soft: true`: there the original error is the useful
 * answer, and the failed log is written to the server console instead.
 *
 * A transaction across two collections would be closer still, but it needs a replica
 * set, and the tests run on a single in-memory mongod. docs/ARCHITECTURE.md records
 * that trade-off.
 */

const AuditLog = require('../models/AuditLog');
const { AppError } = require('../lib/errors');

/**
 * Record one event.
 *
 * @param {object} event
 * @param {object|null} [event.actor] the signed-in user document, if there is one
 * @param {string} event.actorRole "patient" | "doctor" | "admin" | "anonymous"
 * @param {string} event.action short dotted name, e.g. "admin.deactivate_doctor"
 * @param {string} [event.targetType] role or entity the action touched
 * @param {string} [event.targetId] its id or public code
 * @param {string} [event.detail] a short note, never clinical text
 */
async function record({ actor, actorRole, action, targetType, targetId, detail, soft = false }) {
  const row = {
    actorId: actor ? actor._id : null,
    actorRole,
    action,
    targetType: targetType || null,
    targetId: targetId ? String(targetId) : null,
    detail: detail ? String(detail).slice(0, 300) : null,
  };

  let lastError;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      await AuditLog.create(row);
      return;
    } catch (error) {
      lastError = error;
    }
  }

  console.error('[audit] could not write event:', action, lastError && lastError.message);
  if (soft) return;

  // Fail closed: the caller reports the action as failed rather than letting it
  // stand with no record of who did it.
  throw new AppError(
    500,
    'This action could not be recorded in the audit log, so it was stopped. Please try again.',
    'audit_unavailable'
  );
}

/**
 * Resolve the display names for a page of audit rows in one query.
 * The log stores ids; the page shows names, so the lookup happens here rather
 * than once per row in the client.
 *
 * @param {object[]} rows audit documents
 * @returns {Promise<Map<string, string>>} id -> full name
 */
async function namesFor(rows) {
  const User = require('../models/User');
  const ids = [...new Set(rows.filter((row) => row.actorId).map((row) => row.actorId.toString()))];
  if (ids.length === 0) return new Map();
  const users = await User.find({ _id: { $in: ids } }).select('fullName');
  return new Map(users.map((user) => [user._id.toString(), user.fullName]));
}

module.exports = { record, namesFor };
