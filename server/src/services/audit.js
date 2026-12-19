/**
 * services/audit.js
 * -----------------------------------------------------------------------------
 * Purpose: the one function the rest of the API calls to write an audit row.
 *
 * Two rules make the log trustworthy:
 *   1. It is awaited inside the request that performs the action, so a failure to
 *      log is visible instead of silent.
 *   2. It never throws into the caller. An audit problem must not break sign-in
 *      or a patient's own save; it is logged to the server console instead.
 */

const AuditLog = require('../models/AuditLog');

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
async function record({ actor, actorRole, action, targetType, targetId, detail }) {
  try {
    await AuditLog.create({
      actorId: actor ? actor._id : null,
      actorRole,
      action,
      targetType: targetType || null,
      targetId: targetId ? String(targetId) : null,
      detail: detail ? String(detail).slice(0, 300) : null,
    });
  } catch (error) {
    // Never let the log break the thing it is describing.
    console.error('[audit] could not write event:', action, error.message);
  }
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
