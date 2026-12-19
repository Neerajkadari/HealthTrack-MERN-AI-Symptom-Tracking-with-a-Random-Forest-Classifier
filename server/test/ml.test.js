/**
 * test/ml.test.js
 * -----------------------------------------------------------------------------
 * Purpose: prove the model layer behaves: the forest is accurate on the bundled
 * test file, the API returns a prediction with a disclaimer, unknown symptoms are
 * refused, and the safety rules are separate from the model.
 */

const { test, before, after, beforeEach, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const { startTestApp, stopTestApp, clearDatabase, registerPatient, auth } = require('./helpers');
const { parseCsv, evaluate } = require('../src/ml/forest');
const { getModel } = require('../src/ml/model');
const { checkRedFlags, matchVocabulary } = require('../src/ml/safety');

let app;

before(async () => {
  app = await startTestApp();
});
after(async () => {
  await stopTestApp();
});
beforeEach(async () => {
  await clearDatabase();
});

describe('the forest itself', () => {
  test('scores at least 90% on the held-aside test rows', () => {
    // Rebuild a forest-shaped object from the saved model and score it.
    const payload = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'ml', 'model.json'), 'utf8'));
    const testing = parseCsv(fs.readFileSync(path.join(__dirname, '..', 'src', 'ml', 'data', 'Testing.csv'), 'utf8'));
    const result = evaluate({ labels: payload.labels, trees: payload.trees }, testing.rows);

    assert.ok(result.accuracy >= 0.9, `accuracy was ${result.accuracy}`);
    assert.equal(result.total, 42);
  });

  test('the loaded model has the full vocabulary and labels', () => {
    const model = getModel();
    assert.equal(model.features.length, 132);
    assert.equal(model.labels.length, 41);
    assert.ok(model.vocabulary.includes('High Fever'));
  });

  test('predicting from symptom names returns one answer and three alternatives', () => {
    const model = getModel();
    const prediction = model.predict(['Itching', 'Skin Rash', 'Nodal Skin Eruptions']);
    assert.ok(prediction.condition);
    assert.ok(prediction.score > 0 && prediction.score <= 1);
    assert.equal(prediction.alternatives.length, 3);
  });
});

describe('safety rules', () => {
  test('fires on an explicit emergency phrase', () => {
    const hits = checkRedFlags('I have chest pain and feel dizzy');
    assert.equal(hits.length, 1);
    assert.equal(hits[0].code, 'chest_pain');
  });

  test('skips a negated phrase', () => {
    assert.equal(checkRedFlags('no chest pain, just a cough').length, 0);
  });

  test('matches everyday words to the model vocabulary', () => {
    const model = getModel();
    const names = matchVocabulary('I am throwing up and have a temperature', model.vocabulary);
    assert.ok(names.includes('Vomiting'));
    assert.ok(names.includes('High Fever'));
  });
});

describe('the assessment API', () => {
  test('returns a stored assessment with a disclaimer', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app)
      .post('/api/patients/me/assessments')
      .set(auth(token))
      .send({ symptoms: ['Itching', 'Skin Rash', 'Nodal Skin Eruptions'] });

    assert.equal(response.status, 201);
    assert.ok(response.body.predicted_condition);
    assert.ok(response.body.model_score > 0);
    assert.match(response.body.disclaimer, /not a diagnosis/i);
  });

  test('an automatic assessment runs when a saved entry matches the vocabulary', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app)
      .post('/api/patients/me/symptoms')
      .set(auth(token))
      .send({ description: 'Itching and skin rash', severity: 4 });

    assert.equal(response.status, 201);

    // The entry itself comes back; the automatic assessment it triggered is on
    // the assessments list, which is where the pages read it from.
    const list = await request(app).get('/api/patients/me/assessments').set(auth(token));
    assert.equal(list.status, 200);
    assert.ok(list.body.length >= 1, 'an assessment should have been produced');
    assert.ok(list.body[0].input_symptoms.includes('Itching'));
  });

  test('refuses a symptom name the model does not know', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app)
      .post('/api/patients/me/assessments')
      .set(auth(token))
      .send({ symptoms: ['Wibble'] });
    assert.equal(response.status, 422);
    assert.equal(response.body.error.code, 'unknown_symptoms');
  });

  test('says plainly when nothing in the history is recognised', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app).post('/api/patients/me/assessments').set(auth(token)).send({});
    assert.equal(response.status, 422);
    assert.equal(response.body.error.code, 'no_recognised_symptoms');
  });

  test('the model info route reports its own limits', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app).get('/api/ml/info').set(auth(token));
    assert.equal(response.status, 200);
    assert.equal(response.body.symptoms.length, 132);
    assert.ok(response.body.limitations.length >= 4);
    assert.match(response.body.algorithm, /Random Forest/);
    assert.equal(response.body.condition_count, 41);
    assert.equal(response.body.bundled_test_accuracy > 0.9, true);
  });
});
