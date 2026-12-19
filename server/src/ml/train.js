/**
 * ml/train.js
 * -----------------------------------------------------------------------------
 * Purpose: the training script. Run it with `npm run train` inside `server/`.
 *
 * What it does, in order:
 *   1. read data/Training.csv and data/Testing.csv
 *   2. train the Random Forest from ml/forest.js
 *   3. score it on the held-aside test rows
 *   4. write model.json, which the API loads at boot
 *
 * Training takes about a second, so the saved file is a convenience rather than
 * a necessity: model.js can retrain on boot if model.json is missing.
 */

const fs = require('fs');
const path = require('path');
const { parseCsv, trainForest, evaluate } = require('./forest');

// Where the data lives and where the trained model is written.
const DATA_DIR = path.join(__dirname, 'data');
const MODEL_PATH = path.join(__dirname, 'model.json');

// The version string stored with every assessment, so an old result can be
// recognised after the model is retrained.
const MODEL_VERSION = 'healthtrack-js-rf-280-v1';

/** Read a CSV file from the data folder as text. */
function readData(fileName) {
  return fs.readFileSync(path.join(DATA_DIR, fileName), 'utf8');
}

/** Train, evaluate and save. Exported so tests can reuse it. */
function trainAndSave() {
  // 1. Load both files. Training has 4,920 rows; testing has 42 kept aside.
  const training = parseCsv(readData('Training.csv'));
  const testing = parseCsv(readData('Testing.csv'));

  // 2. Train the forest. The options are fixed so the result is reproducible.
  const startedAt = Date.now();
  const model = trainForest(training.rows, { numTrees: 280, maxDepth: 12, minLeaf: 1, seed: 42, balanced: true });
  const trainingMs = Date.now() - startedAt;

  // 3. Score it on rows it has never seen.
  const testResult = evaluate(model, testing.rows);

  // 4. Write one file with the trees, the feature order, the labels and the facts
  //    about how it was trained. The feature order matters: a symptom vector is
  //    meaningless unless the columns line up with the training columns.
  const payload = {
    version: MODEL_VERSION,
    createdAt: new Date().toISOString(),
    features: training.features,
    labels: model.labels,
    trees: model.trees,
    meta: {
      numTrees: model.options.numTrees,
      maxDepth: model.options.maxDepth,
      minLeaf: model.options.minLeaf,
      mtry: model.options.mtry,
      seed: model.options.seed,
      trainingRows: training.rows.length,
      testRows: testing.rows.length,
      testCorrect: testResult.correct,
      testAccuracy: Number(testResult.accuracy.toFixed(4)),
      trainingMs,
      dataset: 'Kaggle "Disease Prediction Using Machine Learning" (kaushil268), see data/DATASET.md',
    },
  };
  fs.writeFileSync(MODEL_PATH, JSON.stringify(payload));

  // Print a short report so the terminal shows what happened.
  const sizeKb = Math.round(fs.statSync(MODEL_PATH).size / 1024);
  console.log(`[train] ${payload.meta.numTrees} trees, ${payload.features.length} symptoms, ${payload.labels.length} conditions`);
  console.log(`[train] trained on ${payload.meta.trainingRows} rows in ${trainingMs} ms`);
  console.log(`[train] test accuracy ${testResult.correct}/${testResult.total} (${(testResult.accuracy * 100).toFixed(1)}%)`);
  if (testResult.errors.length) console.log('[train] misclassified:', testResult.errors);
  console.log(`[train] wrote ${MODEL_PATH} (${sizeKb} KB)`);

  return { payload, testResult };
}

// Run only when called directly (`node src/ml/train.js`), not when imported.
if (require.main === module) {
  trainAndSave();
}

module.exports = { trainAndSave, MODEL_PATH, MODEL_VERSION, DATA_DIR };
