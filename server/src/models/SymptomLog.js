/**
 * models/SymptomLog.js
 * -----------------------------------------------------------------------------
 * Purpose: one document per symptom entry a patient submits.
 *
 * This is the core collection of the product. Everything else (the trend chart,
 * the analytics, the model input, the doctor's view) is derived from these rows.
 */

const mongoose = require('mongoose');

// One red-flag rule hit, stored with the entry so the badge can be shown later
// without re-running the rules. `_id: false` keeps the stored document small.
const safetyFlagSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },          // e.g. "chest_pain"
    label: { type: String, required: true },         // e.g. "Chest pain"
    message: { type: String, required: true },       // what it means, in plain words
    matchedPhrase: { type: String, required: true }, // the exact words that triggered it
  },
  { _id: false }
);

const symptomLogSchema = new mongoose.Schema(
  {
    // Which patient logged this. An ObjectId reference to User, indexed because
    // every read is "this patient's entries, newest first".
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    // What the patient typed, e.g. "Headache".
    description: { type: String, required: true, trim: true, maxlength: 500 },

    // How bad it felt, 1 (barely noticeable) to 10 (worst imaginable).
    severity: {
      type: Number,
      required: true,
      min: 1,
      max: 10,
      validate: {
        validator: Number.isInteger,
        message: 'Severity must be a whole number between 1 and 10.',
      },
    },

    // Optional free text: how long it has lasted, and anything else worth noting.
    duration: { type: String, trim: true, maxlength: 100 },
    notes: { type: String, trim: true, maxlength: 2000 },

    // The browser generates this id per form submission. The unique index below
    // turns a double-click or a retried request into the same saved entry
    // instead of two identical rows.
    clientRequestId: { type: String, maxlength: 64 },

    // Rule-based emergency phrases found in the patient's own words. Written by
    // services/safety rules at save time; never produced by the ML model.
    safetyFlags: { type: [safetyFlagSchema], default: [] },

    // When the symptom happened, from the server clock (never the browser's),
    // so entries from different time zones sort correctly.
    createdAt: { type: Date, default: Date.now, index: true },
  },
  {
    // Only createdAt is meaningful here; updatedAt would suggest entries are
    // edited, which they are not.
    timestamps: { createdAt: true, updatedAt: false },
  }
);

// The index behind every history query and the trend chart:
// "this patient's entries in date order".
symptomLogSchema.index({ patient: 1, createdAt: -1 });

// The idempotency guarantee. `partialFilterExpression` means the unique rule
// only applies to documents that actually carry a clientRequestId, so entries
// saved without one (scripts, seeds, tests) are never blocked.
symptomLogSchema.index(
  { patient: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } }
);

/**
 * The public shape of a symptom entry. Dates become ISO strings here so the
 * browser receives JSON it can format in the user's own time zone.
 */
symptomLogSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    description: this.description,
    severity: this.severity,
    duration: this.duration || null,
    notes: this.notes || null,
    safetyFlags: this.safetyFlags.map((flag) => ({
      code: flag.code,
      label: flag.label,
      message: flag.message,
      matchedPhrase: flag.matchedPhrase,
    })),
    createdAt: this.createdAt.toISOString(),
  };
};

module.exports = mongoose.model('SymptomLog', symptomLogSchema);
