/**
 * test/analytics.test.js
 * -----------------------------------------------------------------------------
 * Purpose: prove the dashboard numbers are computed correctly from the entries.
 * These are plain arithmetic, so the tests can check exact values.
 */

const { test, before, after, beforeEach, describe } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { startTestApp, stopTestApp, clearDatabase, registerPatient, auth } = require('./helpers');
const analytics = require('../src/services/analytics');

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

/** Build a fake log document for the pure functions (no database needed). */
function fakeLog(id, description, severity, daysAgo) {
  return {
    _id: { toString: () => id },
    description,
    severity,
    safetyFlags: [],
    createdAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
  };
}

describe('pure calculations', () => {
  test('summary counts entries, averages and high severity correctly', () => {
    const logs = [fakeLog('1', 'Headache', 8, 1), fakeLog('2', 'Headache', 4, 3), fakeLog('3', 'Cough', 2, 30)];
    const result = analytics.summary(logs);

    assert.equal(result.totalEntries, 3);
    assert.equal(result.latestSeverity, 8);
    assert.equal(result.entriesLast7Days, 2);
    assert.equal(result.averageSeverityAll, 4.7);
    assert.equal(result.highSeverityEntries, 1);
  });

  test('frequency groups the same symptom typed differently', () => {
    const logs = [
      fakeLog('1', 'Head ache', 5, 10),
      fakeLog('2', 'head ache!', 7, 5),
      fakeLog('3', 'Cough', 3, 2),
    ];
    const rows = analytics.frequency(logs);
    assert.equal(rows[0].symptom, 'Head ache');
    assert.equal(rows[0].count, 2);
    assert.equal(rows[0].averageSeverity, 6);
  });

  test('patterns only include symptoms logged more than once', () => {
    const logs = [fakeLog('1', 'Headache', 3, 10), fakeLog('2', 'Headache', 7, 2), fakeLog('3', 'Cough', 4, 1)];
    const rows = analytics.patterns(logs);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].symptom, 'Headache');
    assert.equal(rows[0].firstSeverity, 3);
    assert.equal(rows[0].latestSeverity, 7);
    assert.equal(rows[0].severityChange, 'increasing');
  });

  test('severity distribution puts every entry in a band', () => {
    const logs = [fakeLog('1', 'A', 2, 1), fakeLog('2', 'B', 5, 2), fakeLog('3', 'C', 9, 3)];
    const result = analytics.severityDistribution(logs);
    assert.equal(result.total, 3);
    assert.deepEqual(result.bands.map((band) => band.count), [1, 1, 1]);
  });
});

describe('analytics routes', () => {
  test('the summary route answers for the signed-in patient', async () => {
    const { token } = await registerPatient(app);
    await request(app).post('/api/patients/me/symptoms').set(auth(token)).send({ description: 'Headache', severity: 6 });

    const response = await request(app).get('/api/patients/me/analytics/summary').set(auth(token));
    assert.equal(response.status, 200);
    assert.equal(response.body.total_entries, 1);
    assert.equal(response.body.latest_severity, 6);
  });

  test('the trend route returns points oldest first', async () => {
    const { token } = await registerPatient(app);
    await request(app).post('/api/patients/me/symptoms').set(auth(token)).send({ description: 'One', severity: 3 });
    await request(app).post('/api/patients/me/symptoms').set(auth(token)).send({ description: 'Two', severity: 8 });

    const response = await request(app).get('/api/patients/me/analytics/severity-trend').set(auth(token));
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.points.map((point) => point.severity), [3, 8]);
  });

  test('an unknown section is a 404 with a helpful message', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app).get('/api/patients/me/analytics/nonsense').set(auth(token));
    assert.equal(response.status, 404);
    assert.match(response.body.error.message, /summary/);
  });
});
