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
    res.json({ model: modelInfo() });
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
