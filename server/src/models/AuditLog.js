/**
 * models/AuditLog.js
 * -----------------------------------------------------------------------------
 * Purpose: one row for every security-relevant thing that happens.
 *
 * Why this exists in a healthcare-shaped app: when an account is created, switched
 * off or a clinician opens a patient's record, there has to be a record of who did
 * it. The log is written in the same request as the action, so an action cannot
 * succeed without its audit row.
 *
 * The shape is deliberately flat and small: an actor, an action name, an optional
 * target, and a short detail string. It never stores clinical content, so the log
 * itself is not a second copy of patient data.
 */

const mongoose = require('mongoose');

const auditSchema = new mongoose.Schema(
  {
    // Who did it. Null for an anonymous event such as a failed sign-in with an
    // email that does not exist.
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorRole: {
      type: String,
      enum: ['patient', 'doctor', 'admin', 'anonymous'],
      required: true,
    },

    // What happened, e.g. "admin.deactivate_doctor" or "auth.login_failed".
    // Indexed because the audit page filters on it.
    action: { type: String, required: true, maxlength: 60, index: true },

    // What it happened to: a role name and an id or patient code.
    targetType: { type: String, maxlength: 30, default: null },
    targetId: { type: String, maxlength: 64, default: null },

    // A short human-readable note, never clinical text.
    detail: { type: String, maxlength: 300, default: null },
  },
  {
    // createdAt only: an audit row is never edited.
    timestamps: { createdAt: true, updatedAt: false },
  }
);

// The audit page reads newest first, so the index matches the query.
auditSchema.index({ createdAt: -1 });

/** The shape the API returns. */
auditSchema.methods.toPublic = function toPublic(actorName) {
  return {
    id: this._id.toString(),
    actorId: this.actorId ? this.actorId.toString() : null,
    actorRole: this.actorRole,
    actorName: actorName || null,
    action: this.action,
    targetType: this.targetType,
    targetId: this.targetId,
    detail: this.detail,
    createdAt: this.createdAt.toISOString(),
  };
};

module.exports = mongoose.model('AuditLog', auditSchema);
