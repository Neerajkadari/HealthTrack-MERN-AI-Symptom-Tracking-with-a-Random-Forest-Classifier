/**
 * ml/forest.js
 * -----------------------------------------------------------------------------
 * Purpose: a Random Forest, written from scratch in plain JavaScript.
 *
 * The original HealthTrack trained a scikit-learn RandomForestClassifier in
 * Python. A MERN app has no Python in it, so this file re-implements the same
 * algorithm on the same data. No ML library is used: it is about 150 lines of
 * array work, and every line can be explained out loud.
 *
 * The pieces, in order:
 *   1. parseCsv    - read the dataset into rows of 1s and 0s plus a label
 *   2. buildTree   - grow one decision tree by choosing the best yes/no split
 *   3. trainForest - grow many trees, each on a random sample of the rows
 *   4. predictVotes- send one symptom vector through every tree and count votes
 *
 * Nothing here knows about Express, MongoDB or HTTP. It takes arrays in and
 * returns arrays out, which is why it can be unit tested on its own.
 */

/**
 * A small seeded random number generator (mulberry32).
 * Why not Math.random: training must be reproducible. With a fixed seed, the
 * same data always produces the same forest, so the accuracy in the docs stays
 * true and a bug can be reproduced exactly.
 */
function seededRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Parse one of the dataset CSVs.
 * The files have 132 symptom columns of 0/1 and a final `prognosis` column.
 * Some copies of this dataset end with a trailing comma, which produces one
 * empty extra column; that is trimmed here so the column count is exact.
 *
 * @param {string} text raw CSV text
 * @returns {{features: string[], rows: {x: Uint8Array, label: string}[]}}
 */
function parseCsv(text) {
  // Normalise Windows line endings, then drop blank lines.
  const lines = text.replace(/\r/g, '').split('\n').filter((line) => line.trim().length > 0);

  // Header row: drop a trailing empty column if the file has one, then take the
  // last remaining column as the answer column (`prognosis`).
  const rawHeader = lines[0].split(',');
  const header = rawHeader[rawHeader.length - 1] === '' ? rawHeader.slice(0, -1) : rawHeader;
  const features = header.slice(0, -1);

  // Every data row becomes a Uint8Array of features plus its label.
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = lines[i].split(',');
    const x = new Uint8Array(features.length);
    for (let j = 0; j < features.length; j += 1) {
      x[j] = Number(cells[j]) ? 1 : 0;
    }
    // The label sits after the last feature column.
    const label = String(cells[features.length] || '').trim();
    if (label) rows.push({ x, label });
  }

  // A file that parsed to nothing is a real failure, not an empty dataset.
  if (rows.length === 0) throw new Error('parseCsv: no data rows found, check the file format');

  return { features, rows };
}

/**
 * Grow one decision tree.
 *
 * At every node the tree looks at a random handful of features (that is the
 * "random" in Random Forest), scores each one as a yes/no split, and keeps the
 * split that mixes the labels the least. It stops when the node is pure, when it
 * hits the depth limit, or when there are too few rows left to split.
 *
 * @param {number[]} rowIndexes which rows reached this node
 * @param {number} depth current depth (0 at the root)
 * @param {object} options training options
 * @param {Uint8Array[]} options.X feature vectors, one per row
 * @param {number[]} options.y label index per row
 * @param {number} options.numClasses how many conditions exist
 * @param {number} options.maxDepth deepest allowed level
 * @param {number} options.minLeaf smallest allowed child
 * @param {number} options.mtry features considered at each split
 * @param {() => number} rand the seeded random function
 * @returns {object} a node: either {leaf: true, cls} or {leaf: false, f, left, right}
 */
function buildTree(rowIndexes, depth, options, rand) {
  const { X, y, numClasses, maxDepth, minLeaf, mtry } = options;

  // Count how many rows of each label reached this node.
  const counts = new Array(numClasses).fill(0);
  for (const row of rowIndexes) counts[y[row]] += 1;

  // The node's own guess is the most common label here.
  let majorityClass = 0;
  for (let c = 1; c < numClasses; c += 1) {
    if (counts[c] > counts[majorityClass]) majorityClass = c;
  }

  // Gini impurity: 0 when the node is pure, higher when labels are mixed.
  // 1 - sum((count / total)^2)
  let purity = 0;
  for (let c = 0; c < numClasses; c += 1) purity += (counts[c] / rowIndexes.length) ** 2;
  const impurity = 1 - purity;

  // Stop conditions: pure node, depth limit, or too few rows to split.
  if (depth >= maxDepth || rowIndexes.length < 2 * minLeaf || impurity === 0) {
    return { leaf: true, cls: majorityClass, n: rowIndexes.length };
  }

  // Pick `mtry` distinct features at random to consider at this split.
  const candidates = [];
  const seen = new Set();
  while (candidates.length < Math.min(mtry, X[0].length)) {
    const feature = Math.floor(rand() * X[0].length);
    if (!seen.has(feature)) {
      seen.add(feature);
      candidates.push(feature);
    }
  }

  // Score every candidate split: "symptom present" versus "symptom absent".
  let bestFeature = -1;
  let bestGain = 0;
  for (const feature of candidates) {
    let presentCount = 0;
    const presentLabels = new Array(numClasses).fill(0);
    for (const row of rowIndexes) {
      if (X[row][feature] === 1) {
        presentCount += 1;
        presentLabels[y[row]] += 1;
      }
    }
    const absentCount = rowIndexes.length - presentCount;

    // A split that leaves one side too small is not allowed.
    if (presentCount < minLeaf || absentCount < minLeaf) continue;

    // Impurity of the "symptom present" side.
    let presentSquares = 0;
    for (let c = 0; c < numClasses; c += 1) presentSquares += (presentLabels[c] / presentCount) ** 2;
    const presentImpurity = 1 - presentSquares;

    // Impurity of the "symptom absent" side (the rest of this node's rows).
    let absentSquares = 0;
    for (let c = 0; c < numClasses; c += 1) {
      const rest = counts[c] - presentLabels[c];
      absentSquares += (rest / absentCount) ** 2;
    }
    const absentImpurity = 1 - absentSquares;

    // Weighted impurity after the split; the gain is how much it improves on
    // the node's current impurity.
    const weighted = (presentCount / rowIndexes.length) * presentImpurity
      + (absentCount / rowIndexes.length) * absentImpurity;
    const gain = impurity - weighted;

    if (gain > bestGain + 1e-12) {
      bestGain = gain;
      bestFeature = feature;
    }
  }

  // No split improved anything: this node becomes a leaf.
  if (bestFeature === -1) {
    return { leaf: true, cls: majorityClass, n: rowIndexes.length };
  }

  // Split the rows into the two children and recurse.
  const presentRows = [];
  const absentRows = [];
  for (const row of rowIndexes) {
    if (X[row][bestFeature] === 1) presentRows.push(row);
    else absentRows.push(row);
  }

  return {
    leaf: false,
    f: bestFeature,
    left: buildTree(presentRows, depth + 1, options, rand),
    right: buildTree(absentRows, depth + 1, options, rand),
  };
}

/**
 * Flatten one tree into four parallel arrays so the trained forest can be saved
 * as compact JSON: f = feature index (-1 on a leaf), l = left child index,
 * r = right child index, v = class index on a leaf (-1 elsewhere).
 * Arrays of numbers are far smaller than nested objects, and walking them is a
 * simple loop instead of a recursive walk.
 */
function flattenTree(node, out) {
  const index = out.f.length;
  if (node.leaf) {
    out.f.push(-1);
    out.l.push(-1);
    out.r.push(-1);
    out.v.push(node.cls);
    return index;
  }
  out.f.push(node.f);
  out.l.push(-1);
  out.r.push(-1);
  out.v.push(-1);
  const leftIndex = flattenTree(node.left, out);
  const rightIndex = flattenTree(node.right, out);
  out.l[index] = leftIndex;
  out.r[index] = rightIndex;
  return index;
}

/**
 * Train the whole forest.
 *
 * Each tree is grown on a bootstrap sample: `rows.length` rows drawn with
 * replacement, so some rows appear twice and some not at all. That difference is
 * the point of a forest - many different, individually imperfect trees whose
 * mistakes cancel out when they vote.
 *
 * @param {{x: Uint8Array, label: string}[]} rows training rows
 * @param {{numTrees?: number, maxDepth?: number, minLeaf?: number, seed?: number}} [options]
 * @returns {{labels: string[], trees: object[], options: object}}
 */
function trainForest(rows, options = {}) {
  const numTrees = options.numTrees || 280;
  const maxDepth = options.maxDepth || 12;
  const minLeaf = options.minLeaf || 1;
  const seed = options.seed || 42;
  // When true, each tree's bootstrap sample is drawn class by class instead of
  // row by row, so a condition with 80 training rows counts as much as one with
  // 200. That is this forest's version of scikit-learn's
  // class_weight="balanced_subsample", and it matters here because the dataset
  // is uneven: a rare condition would otherwise almost never reach a leaf.
  const balanced = options.balanced !== false;

  // Turn label text into numbers once, and keep the mapping to turn it back.
  const labels = [...new Set(rows.map((row) => row.label))].sort();
  const labelIndex = new Map(labels.map((label, index) => [label, index]));

  const X = rows.map((row) => row.x);
  const y = rows.map((row) => labelIndex.get(row.label));

  // sqrt(features) is the standard Random Forest default: with 132 symptoms
  // that is 11 candidates per split.
  const mtry = Math.max(1, Math.round(Math.sqrt(X[0].length)));
  const rand = seededRandom(seed);
  const trainingOptions = { X, y, numClasses: labels.length, maxDepth, minLeaf, mtry };

  // Rows grouped by class, used for the balanced draw below.
  const rowsByClass = labels.map(() => []);
  for (let i = 0; i < y.length; i += 1) rowsByClass[y[i]].push(i);

  // Grow each tree on its own bootstrap sample and store it flat.
  const trees = [];
  for (let t = 0; t < numTrees; t += 1) {
    const sample = new Array(X.length);
    for (let i = 0; i < X.length; i += 1) {
      if (balanced) {
        // Pick a class uniformly, then a random row inside it.
        const classRows = rowsByClass[Math.floor(rand() * rowsByClass.length)];
        sample[i] = classRows[Math.floor(rand() * classRows.length)];
      } else {
        sample[i] = Math.floor(rand() * X.length);
      }
    }
    const root = buildTree(sample, 0, trainingOptions, rand);
    const flat = { f: [], l: [], r: [], v: [] };
    flattenTree(root, flat);
    trees.push(flat);
  }

  return { labels, trees, options: { numTrees, maxDepth, minLeaf, seed, mtry, balanced } };
}

/**
 * Send one symptom vector through one tree and return the class at its leaf.
 * @param {object} tree flattened tree
 * @param {Uint8Array} x symptom vector
 */
function predictTree(tree, x) {
  let node = 0;
  while (tree.f[node] !== -1) {
    node = x[tree.f[node]] === 1 ? tree.l[node] : tree.r[node];
  }
  return tree.v[node];
}

/**
 * Vote share for one symptom vector: for each class, the fraction of trees whose
 * leaf said that class. The highest share is the model's answer.
 *
 * This is a vote share, not a calibrated probability, and the app says so
 * everywhere it is displayed.
 *
 * @param {{labels: string[], trees: object[]}} model trained forest
 * @param {Uint8Array} x symptom vector
 * @returns {number[]} share per label, in the model's label order
 */
function predictVotes(model, x) {
  const votes = new Array(model.labels.length).fill(0);
  for (const tree of model.trees) votes[predictTree(tree, x)] += 1;
  return votes.map((count) => count / model.trees.length);
}

/**
 * Measure accuracy on a set of labelled rows (used by train.js on Testing.csv).
 * @returns {{correct: number, total: number, accuracy: number, errors: {expected: string, predicted: string}[]}}
 */
function evaluate(model, rows) {
  let correct = 0;
  const errors = [];
  for (const row of rows) {
    const votes = predictVotes(model, row.x);
    let top = 0;
    for (let i = 1; i < votes.length; i += 1) if (votes[i] > votes[top]) top = i;
    const predicted = model.labels[top];
    if (predicted === row.label) correct += 1;
    else errors.push({ expected: row.label, predicted });
  }
  return {
    correct,
    total: rows.length,
    accuracy: rows.length ? correct / rows.length : 0,
    errors,
  };
}

module.exports = { parseCsv, trainForest, predictVotes, evaluate, predictTree, seededRandom };
