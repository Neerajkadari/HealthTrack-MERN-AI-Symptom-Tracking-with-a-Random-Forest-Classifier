/**
 * ml/model.js
 * -----------------------------------------------------------------------------
 * Purpose: the API's view of the model.
 *
 * forest.js is pure maths; this file adds everything an application needs on top:
 *   - loads the trained model.json once and keeps it in memory
 *   - exposes the symptom vocabulary in the form the UI shows ("High Fever")
 *   - turns a list of symptom names into the 0/1 vector the forest expects
 *   - turns the forest's vote shares into one answer plus three alternatives
 *   - retrains on boot if model.json is missing, so a fresh clone still works
 *
 * It knows nothing about HTTP or the database, so it can be tested on its own.
 */

const fs = require('fs');
const path = require('path');
const { parseCsv, trainForest, predictVotes } = require('./forest');

const MODEL_PATH = path.join(__dirname, 'model.json');
const DATA_DIR = path.join(__dirname, 'data');

// The disclaimer shown next to every model result, in the API response and in
// the UI. Written once here so the wording can never drift between the two.
const DISCLAIMER =
  'Educational decision-support output from a Random Forest trained on a small public demo dataset. '
  + 'It is not a diagnosis and has not been clinically validated. The score is the share of trees voting '
  + 'for a pattern, not a calibrated probability.';

/** Turn a dataset column name into the label the UI shows: "high_fever" -> "High Fever". */
function displayName(raw) {
  return String(raw).replace(/_/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Build the model object from a trained payload (the contents of model.json).
 * Kept separate from loading so tests can build a model from an in-memory forest.
 */
function createModel(payload) {
  const features = payload.features;
  const labels = payload.labels;
  const trees = payload.trees;

  // Column index for every raw feature name, used to place a symptom in the vector.
  const featureIndex = new Map(features.map((name, index) => [name, index]));

  // The names the UI shows, in the same order as the columns.
  const vocabulary = features.map(displayName);
  const displayToRaw = new Map(vocabulary.map((name, index) => [name, features[index]]));

  /**
   * Predict from a list of display names, e.g. ["Headache", "Nausea"].
   * Unknown names are ignored here; the caller validates them first so it can
   * return a helpful message instead.
   *
   * @param {string[]} symptomNames
   * @returns {{condition: string, score: number, alternatives: {condition: string, score: number}[], inputSymptoms: string[]}}
   */
  function predict(symptomNames) {
    // Build the 0/1 vector in exactly the training column order.
    const vector = new Uint8Array(features.length);
    const used = [];
    for (const name of symptomNames) {
      const raw = displayToRaw.get(name) || (featureIndex.has(name) ? name : null);
      if (!raw) continue;
      vector[featureIndex.get(raw)] = 1;
      used.push(displayName(raw));
    }

    // Every tree votes; the vote share per condition comes back.
    const shares = predictVotes({ labels, trees }, vector);

    // Rank the conditions by share, highest first.
    const ranked = shares
      .map((score, index) => ({ condition: labels[index], score }))
      .sort((a, b) => b.score - a.score);

    return {
      condition: ranked[0].condition,
      score: ranked[0].score,
      alternatives: ranked.slice(1, 4),
      inputSymptoms: used,
    };
  }

  return {
    version: payload.version,
    meta: { ...payload.meta, trainedAt: payload.createdAt || payload.meta?.trainedAt || null },
    features,
    labels,
    trees,
    vocabulary,
    displayToRaw,
    predict,
    disclaimer: DISCLAIMER,
  };
}

/** Read model.json and build the model from it. */
function loadModelFromDisk() {
  const payload = JSON.parse(fs.readFileSync(MODEL_PATH, 'utf8'));
  return createModel(payload);
}

/**
 * Train from the bundled CSVs when model.json is missing (fresh clone, or the
 * file was deleted). Slower than loading, still only about a second.
 */
function trainFromBundledData() {
  const training = parseCsv(fs.readFileSync(path.join(DATA_DIR, 'Training.csv'), 'utf8'));
  const forest = trainForest(training.rows, { numTrees: 280, maxDepth: 12, minLeaf: 1, seed: 42, balanced: true });
  console.warn('[ml] model.json not found, trained a fresh forest from data/Training.csv');
  return createModel({
    version: 'healthtrack-js-rf-280-v1',
    features: training.features,
    labels: forest.labels,
    trees: forest.trees,
    meta: { ...forest.options, trainingRows: training.rows.length, note: 'trained on boot; run `npm run train` to write model.json' },
  });
}

// The model is built once and reused: parsing a 90 KB file on every request
// would be wasteful, and the forest never changes while the process is running.
let cachedModel = null;

/** The shared model instance. */
function getModel() {
  if (!cachedModel) {
    cachedModel = fs.existsSync(MODEL_PATH) ? loadModelFromDisk() : trainFromBundledData();
  }
  return cachedModel;
}

/** Facts about the model for the "How this works" panel and the /api/ml/info route. */
function modelInfo() {
  const model = getModel();
  return {
    version: model.version,
    algorithm: 'Random Forest (280 decision trees, written in JavaScript)',
    trainedAt: model.meta.trainedAt || null,
    symptoms: model.vocabulary,
    conditions: model.labels.slice().sort(),
    symptomCount: model.features.length,
    conditionCount: model.labels.length,
    trainingRows: model.meta.trainingRows,
    testRows: model.meta.testRows ?? null,
    testAccuracy: model.meta.testAccuracy ?? null,
    dataset: model.meta.dataset || 'Bundled Kaggle symptom dataset (see server/src/ml/data/DATASET.md)',
    limitations: [
      'The score is the share of trees voting for a condition, not a calibrated probability.',
      'This forest is a JavaScript port of the original Python one. When the vote is close, the two can name different conditions for the same symptoms.',
      'The training data is small and very regular, so the test accuracy flatters real-world use. It is a score on held-aside rows from that dataset, and it does not validate a prediction for any one patient.',
      'Real entries are usually one or two words, far fewer than a training row, so scores are often low.',
      'The model has no age, sex, history or timing inputs.',
      'It is not clinically validated and its output is not a diagnosis.',
    ],
    disclaimer: model.disclaimer,
  };
}

module.exports = { getModel, modelInfo, createModel, displayName, DISCLAIMER, MODEL_PATH };
