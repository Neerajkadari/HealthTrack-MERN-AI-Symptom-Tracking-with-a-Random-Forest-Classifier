/**
 * test/openSymptoms.test.js
 * -----------------------------------------------------------------------------
 * Purpose: the optional reviewer-mode API creates a patient for an unknown code,
 * and that patient keeps the code that was asked for.
 *
 * The first version generated a fresh patient code, so the second request to the
 * same URL created a second patient and the first one was unreachable. This test
 * pins the behaviour the original project had: the code in the URL is the code the
 * patient gets.
 *
 * OPEN_SYMPTOM_API has to be set before config.js is first loaded, which is why it
 * is set at the top of this file: each test file runs in its own process.
 */

process.env.OPEN_SYMPTOM_API = 'true';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { startTestApp, stopTestApp, clearDatabase } = require('./helpers');
const User = require('../src/models/User');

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

describe('the open symptom API', () => {
  test('a new code is created once, and the same URL keeps working', async () => {
    const first = await request(app).post('/api/patients/HT-P-REVIEWER-1/symptoms').send({ description: 'Headache', severity: 6 });
    assert.equal(first.status, 201);

    const second = await request(app).post('/api/patients/HT-P-REVIEWER-1/symptoms').send({ description: 'Cough', severity: 3 });
    assert.equal(second.status, 201);

    const patients = await User.find({ role: 'patient' });
    assert.equal(patients.length, 1);
    assert.equal(patients[0].patientCode, 'HT-P-REVIEWER-1');

    const history = await request(app).get('/api/patients/HT-P-REVIEWER-1/symptoms');
    assert.equal(history.status, 200);
    assert.equal(history.body.total, 2);
  });

  test('an existing patient code is used as it is, not re-created', async () => {
    await request(app).post('/api/patients/HT-P-REVIEWER-2/symptoms').send({ description: 'Fever', severity: 5 });
    const again = await request(app).get('/api/patients/HT-P-REVIEWER-2/symptoms');
    assert.equal(again.status, 200);
    assert.equal(again.body.total, 1);
    assert.equal(again.body.entries[0].description, 'Fever');
  });
});
