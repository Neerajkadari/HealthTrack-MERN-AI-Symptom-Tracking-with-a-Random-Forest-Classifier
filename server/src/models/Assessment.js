/**
 * models/Assessment.js
 * -----------------------------------------------------------------------------
 * Purpose: one saved output of the symptom-pattern model, so a result can be
 * shown again later without re-running the model.
 *
 * An assessment is a snapshot: it records which symptoms went in, which entries
 * they came from, what the model answered, and which model version produced it.
 */

const mongoose = require('mongoose');

// One alternative condition with the share of trees that voted for it.
const alternativeSchema = new mongoose.Schema(
  {
    condition: { type: String, required: true },
    score: { type: Number, required: true },
  },
  { _id: false }
);

const assessmentSchema = new mongoose.Schema(
  {
    // The patient this assessment belongs to.
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    // The symptom entries the input was built from (empty for a manual run that
    // named symptoms directly).
    symptomLogIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'SymptomLog' }],

    // The symptom names that were fed to the model, e.g. ["Headache", "Nausea"].
    inputSymptoms: { type: [String], default: [] },

    // The model's answer and its vote share (not a probability; see docs/ML.md).
    predictedCondition: { type: String, required: true },
    modelScore: { type: Number, required: true },

    // The next three conditions, for context.
    alternatives: { type: [alternativeSchema], default: [] },

    // Red-flag rule hits that existed on the entries used as input.
    safetyFlags: { type: [String], default: [] },

    // Which model produced this, so an old result can be recognised after retraining.
    modelVersion: { type: String, required: true },

    // "manual" when a person clicked Run analysis, "auto" when it ran after a save.
    source: { type: String, enum: ['manual', 'auto'], default: 'manual' },

    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// The query behind "show me this patient's previous assessments".
assessmentSchema.index({ patient: 1, createdAt: -1 });

/** The public shape of an assessment, with the mandatory disclaimer attached. */
assessmentSchema.methods.toPublic = function toPublic(disclaimer) {
  return {
    id: this._id.toString(),
    createdAt: this.createdAt.toISOString(),
    source: this.source,
    modelVersion: this.modelVersion,
    inputSymptoms: this.inputSymptoms,
    predictedCondition: this.predictedCondition,
    modelScore: this.modelScore,
    alternatives: this.alternatives.map((alt) => ({ condition: alt.condition, score: alt.score })),
    safetyFlags: this.safetyFlags,
    disclaimer,
  };
};

module.exports = mongoose.model('Assessment', assessmentSchema);
