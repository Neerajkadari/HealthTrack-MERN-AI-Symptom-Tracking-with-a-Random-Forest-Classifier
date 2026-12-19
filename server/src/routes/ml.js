/**
 * routes/ml.js
 * -----------------------------------------------------------------------------
 * Purpose: tell the client what the model is, so the UI can explain it honestly
 * instead of describing it vaguely.
 *
 *   GET /api/ml/info       model version, size, accuracy, limits, disclaimer
 *   GET /api/ml/symptoms   the symptom names the model accepts
 *
 * Both are available to any signed-in account.
 */

const express = require('express');
const { authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { modelInfo, getModel } = require('../ml/model');

const router = express.Router();

// Both routes need a signed-in user, but either role may call them.
router.use(authenticate);

/** GET /api/ml/info - the facts and the limits, side by side. */
router.get(
  '/info',
  asyncHandler(async (req, res) => {
    // The client's model page reads the original API's field names.
    const info = modelInfo();
    res.json({
      model_version: info.version,
      algorithm: info.algorithm,
      trained_at: info.trainedAt,
      training_rows: info.trainingRows,
      condition_count: info.conditionCount,
      bundled_test_accuracy: info.testAccuracy,
      test_rows: info.testRows,
      dataset: info.dataset,
      symptoms: info.symptoms,
      conditions: info.conditions,
      limitations: info.limitations,
      disclaimer: info.disclaimer,
      model: info,
    });
  })
);

/** GET /api/ml/symptoms - the vocabulary, used by the symptom picker. */
router.get(
  '/symptoms',
  asyncHandler(async (req, res) => {
    const model = getModel();
    res.json({ symptoms: model.vocabulary, count: model.vocabulary.length });
  })
);

module.exports = router;
