# The model

## In one paragraph

A **Random Forest of 280 decision trees**, written from scratch in JavaScript, trained on the same public Kaggle symptom dataset the earlier Python version used. Each tree asks yes/no questions about 132 possible symptoms and ends at a condition. At prediction time all 280 trees vote, and the condition with the most votes is the answer. The score shown in the UI is the **share of trees that voted for it**, not a probability.

## Why a Random Forest, and why in JavaScript

- The data is a grid of yes/no features, which decision trees handle naturally.
- A forest averages many different trees, so one odd tree cannot decide the answer.
- The earlier version used scikit-learn. A MERN app has no Python, so the algorithm was re-implemented in about 150 lines (`server/src/ml/forest.js`). Nothing is hidden behind a library: every step can be read and explained.
- Training takes about **900 ms**, so `npm run train` is instant and the artifact is committed.

## The data

`server/src/ml/data/Training.csv` and `Testing.csv`, from the public Kaggle dataset "Disease Prediction Using Machine Learning" (kaushil268). Source and licence: `server/src/ml/data/DATASET.md`.

- 4,920 training rows, 42 held-aside test rows
- 132 binary symptom columns plus one `prognosis` label
- 41 conditions

## How training works, step by step

1. **Parse the CSV** into rows of 0/1 (`Uint8Array`) plus a label. The files end with a trailing comma, so the parser drops the empty last column first.
2. **Turn labels into numbers** (0-40) so the maths works on indexes, and keep the mapping to turn them back.
3. **Grow 280 trees.** Each tree draws a class-balanced bootstrap sample, then:
   - draw a **bootstrap sample**: 4,920 rows picked with replacement, so some rows repeat and some are left out. That is what makes the trees different from each other.
   - at each node, pick **11 random features** (`round(sqrt(132))`) as split candidates.
   - score each candidate as "symptom present" versus "symptom absent" using **Gini impurity**; keep the split with the biggest gain.
   - stop when the node is pure, at depth 12, or when a child would have fewer than 1 row.
4. **Flatten each tree** into four parallel arrays (`f` feature, `l` left child, `r` right child, `v` class) so the model is compact JSON (90 KB) and prediction is a loop, not a recursive walk.
5. **Evaluate** on the 42 held-aside rows: **41/42 correct = 97.6%**, the same figure the Python model reported. The one miss is a fungal infection predicted as impetigo.
6. **Write `model.json`** with the trees, the feature order, the labels and the training facts. `model.js` loads it at boot; if the file is missing it retrains from the CSV.

## How prediction works

1. The patient's text is matched against the model's own 132 symptom names, plus a small synonym list (`ml/safety.js`): "temperature" → High Fever, "throwing up" → Vomiting, "belly pain" → Abdominal Pain.
2. The matched names become a 0/1 vector **in the training column order**. Order matters: a vector built in a different order would be meaningless.
3. Every tree walks its questions to a leaf and votes.
4. Conditions are ranked by vote share. The top one is the answer, the next three are shown as alternatives.

## What it cannot do (stated in the UI, not just here)

- The score is a **vote share**, not a calibrated probability. 0.70 means "70% of trees said this", not "70% chance".
- The training data is small and extremely regular. 97.6% on 42 rows from the same dataset says little about real patients.
- Real entries are one or two words, far fewer than a training row (about ten symptoms), so scores are usually low. The UI says so when fewer than half the trees agree.
- No age, sex, history or timing inputs.
- Not clinically validated. Not a diagnosis.

## Safety rules are deliberately separate

`ml/safety.js` holds eight fixed phrase rules (chest pain, difficulty breathing, one-sided weakness, slurred speech, confusion, coughing blood, internal bleeding, fast heart rate), written from widely published warning-sign lists. A rule fires only on the patient's own words, and simple negation is skipped ("no chest pain" does not fire). Severity alone never raises a flag.

They are kept out of the model on purpose: **a model mistake must never be able to hide an emergency.**

## Questions this invites, and the answers

- **Why not a neural network?** 132 binary features and 4,920 rows. A forest is the right size for that, trains in a second, and can be explained line by line. A network would add parameters without adding signal.
- **What is overfitting and are you overfit?** Memorising the training rows instead of the pattern. The honest answer: the dataset is small and regular, so 97.6% partly reflects that. A real evaluation needs messier data and a held-out set from a different source.
- **Why 280 trees and depth 12?** The original scikit-learn model used 280, and at this dataset size more trees barely change accuracy while the file grows. Depth 12 was enough to separate the conditions without growing leaves for single rows.
- **Why bootstrap sampling?** It decorrelates the trees. Without it every tree would see the same data and make the same mistakes, and averaging would not help.
- **How would you improve it?** More and messier data, spelling tolerance, confidence calibration (for example isotonic regression on held-out data), and age/sex/history as extra inputs.

## Retraining

```bash
cd server
npm run train
```

It prints trees, rows, training time, test accuracy and any misclassifications, then rewrites `server/src/ml/model.json`. Commit the new file; the API reports the new `modelVersion` on every assessment, so old results stay identifiable.


## How the forest is grown (the parts that matter)

- **280 trees.** More trees make the vote share steadier; the cost is training time, which is still under a second on this dataset.
- **A class-balanced bootstrap.** Each tree draws its sample class by class instead of row by row, so a condition with 80 training rows counts as much as one with 200. This is the JavaScript version of scikit-learn's `class_weight="balanced_subsample"`, and it is why a rare condition can still reach a leaf.
- **sqrt(features) candidates per split**, the standard Random Forest default: 11 of the 132 symptoms at each node.
- **Vote share, not probability.** `score` is the fraction of trees whose leaf said that condition. It is not calibrated, and every screen that shows it says so.

## Checking the model

`npm run evaluate` (inside `server/`) retrains fresh forests in memory and prints:

1. train versus test accuracy, so overfitting is visible as a gap;
2. five-fold stratified cross-validation, so one 42-row test file is not the only evidence;
3. a confidence-threshold table, showing what happens when the model only answers above a given vote share.

It never touches `model.json`, so it is safe to run against a deployed model.
