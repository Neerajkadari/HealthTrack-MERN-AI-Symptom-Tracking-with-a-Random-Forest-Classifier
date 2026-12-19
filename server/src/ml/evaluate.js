/**
 * ml/evaluate.js
 * -----------------------------------------------------------------------------
 * Purpose: check the model honestly and print the numbers in plain language.
 * Run it with `npm run evaluate` inside `server/`.
 *
 * Three questions, in the order they matter:
 *   1. Train versus test accuracy - is the forest memorising or generalising?
 *   2. Cross-validation - one 42-row test file is a thin estimate; five folds
 *      give a range instead of a single number.
 *   3. Confidence thresholds - what happens if the model only answers when at
 *      least X% of its trees agree? That is the honest way to show why a
 *      two-word symptom entry produces a low score.
 *
 * This script trains fresh forests in memory. It never touches model.json, so it
 * is safe to run against a deployed model.
 */

const fs = require('fs');
const path = require('path');
const { parseCsv, trainForest, evaluate, predictVotes } = require('./forest');

const DATA_DIR = path.join(__dirname, 'data');
const CONFIG = { numTrees: 280, maxDepth: 12, minLeaf: 1, seed: 42, balanced: true };
const THRESHOLDS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
const FOLDS = 5;

/** Read both CSVs. */
function load() {
  const training = parseCsv(fs.readFileSync(path.join(DATA_DIR, 'Training.csv'), 'utf8'));
  const testing = parseCsv(fs.readFileSync(path.join(DATA_DIR, 'Testing.csv'), 'utf8'));
  return { training, testing };
}

/**
 * Split rows into k folds, keeping the class mix of each fold close to the whole
 * set (that is what "stratified" means). Without it a rare condition could land
 * entirely in one fold and the score would be noise.
 */
function stratifiedFolds(rows, k, seed = 7) {
  const byClass = new Map();
  rows.forEach((row) => {
    if (!byClass.has(row.label)) byClass.set(row.label, []);
    byClass.get(row.label).push(row);
  });

  const folds = Array.from({ length: k }, () => []);
  let offset = 0;
  for (const classRows of byClass.values()) {
    // Rotate the starting fold per class so no fold gets all the rare rows.
    classRows.forEach((row, index) => {
      folds[(index + offset) % k].push(row);
    });
    offset += classRows.length % k;
  }
  return folds;
}

function main() {
  const { training, testing } = load();
  console.log('='.repeat(72));
  console.log('HealthTrack model evaluation');
  console.log(`Data: ${training.rows.length} training rows, ${testing.rows.length} test rows, `
    + `${training.features.length} symptom features, ${new Set(training.rows.map((r) => r.label)).size} conditions.`);
  console.log('='.repeat(72));

  // 1. Train versus test.
  const startedAt = Date.now();
  const model = trainForest(training.rows, CONFIG);
  const trainMs = Date.now() - startedAt;
  const trainScore = evaluate(model, training.rows);
  const testScore = evaluate(model, testing.rows);

  console.log('\n1) TRAIN vs TEST ACCURACY (the overfit / underfit check)\n');
  console.log(`   Accuracy on the rows it learned from : ${(trainScore.accuracy * 100).toFixed(1)}%`);
  console.log(`   Accuracy on the held-aside test rows: ${(testScore.accuracy * 100).toFixed(1)}% (${testScore.correct}/${testScore.total})`);
  console.log(`   Training time: ${trainMs} ms for ${model.trees.length} trees`);
  console.log(`   Gap: ${((trainScore.accuracy - testScore.accuracy) * 100).toFixed(1)} points. A large gap means memorising.`);

  // 2. Stratified cross-validation.
  console.log(`\n2) ${FOLDS}-FOLD CROSS-VALIDATION (a range, not one number)\n`);
  const folds = stratifiedFolds(training.rows, FOLDS);
  const scores = [];
  for (let i = 0; i < FOLDS; i += 1) {
    const held = folds[i];
    const rest = folds.filter((_, index) => index !== i).flat();
    const foldModel = trainForest(rest, { ...CONFIG, seed: CONFIG.seed + i + 1 });
    const score = evaluate(foldModel, held);
    scores.push(score.accuracy);
    console.log(`   Fold ${i + 1}: ${(score.accuracy * 100).toFixed(1)}% on ${held.length} rows`);
  }
  const mean = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  const spread = Math.max(...scores) - Math.min(...scores);
  console.log(`   Mean ${(mean * 100).toFixed(1)}%, spread ${(spread * 100).toFixed(1)} points.`);

  // 3. Confidence thresholds on the held-aside test rows.
  console.log('\n3) CONFIDENCE THRESHOLD (answer only when enough trees agree)\n');
  console.log('   Threshold   Answered   Accuracy on answered   Share of test rows answered');
  for (const threshold of THRESHOLDS) {
    let answered = 0;
    let correct = 0;
    for (const row of testing.rows) {
      const votes = predictVotes(model, row.x);
      let top = 0;
      for (let i = 1; i < votes.length; i += 1) if (votes[i] > votes[top]) top = i;
      if (votes[top] < threshold) continue;
      answered += 1;
      if (model.labels[top] === row.label) correct += 1;
    }
    const accuracy = answered ? (correct / answered) * 100 : 0;
    console.log(`   ${(threshold * 100).toFixed(0).padStart(6)}%   ${String(answered).padStart(6)}   ${accuracy.toFixed(1).padStart(18)}%   ${((answered / testing.rows.length) * 100).toFixed(0).padStart(24)}%`);
  }
  console.log('\n   Read it this way: at a high threshold the model answers rarely but is more often right,');
  console.log('   which is why a real entry with two symptoms gets a low score and a visible caveat.\n');
}

main();
