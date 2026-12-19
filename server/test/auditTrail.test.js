/**
 * test/auditTrail.test.js
 * -----------------------------------------------------------------------------
 * Purpose: prove that a patient's own actions are recorded, and that the log is
 * part of the action rather than a note written afterwards.
 *
 * The original HealthTrack wrote its audit row in the same transaction as the
 * change. MongoDB here gets the same guarantee by failing the request when the
 * row cannot be written, which is what the last test checks.
 */

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { startTestApp, stopTestApp, clearDatabase, registerPatient, createAdmin, auth } = require('./helpers');
const AuditLog = require('../src/models/AuditLog');

let app;
let admin;

before(async () => {
  app = await startTestApp();
});

after(async () => {
  await stopTestApp();
});

beforeEach(async () => {
  await clearDatabase();
  // The admin is recreated per test because the database is wiped.
  admin = await createAdmin(app);
});

/** The audit rows for one action, newest first. */
async function rowsFor(action) {
  const response = await request(app).get(`/api/admin/audit?action=${encodeURIComponent(action)}`).set(auth(admin.token));
  assert.equal(response.status, 200);
  return response.body.items;
}

describe('a patient action and its audit row', () => {
  test('a profile update is recorded with the fields that changed', async () => {
    const patient = await registerPatient(app);

    const response = await request(app)
      .patch('/api/patients/me')
      .set(auth(patient.token))
      .send({ full_name: 'Renamed Patient', phone: '+91 90000 00000' });
    assert.equal(response.status, 200);

    const rows = await rowsFor('patient.profile_update');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].actor_role, 'patient');
    assert.equal(rows[0].target_id, patient.patientId);
    // The field names, never the values.
    assert.match(rows[0].detail, /fullName/);
    assert.match(rows[0].detail, /phone/);
    assert.doesNotMatch(rows[0].detail, /90000/);
  });

  test('logging a symptom is recorded, and a repeated submission is not', async () => {
    const patient = await registerPatient(app);
    const body = { description: 'Headache', severity: 6, client_request_id: 'audit-1' };

    const first = await request(app).post('/api/patients/me/symptoms').set(auth(patient.token)).send(body);
    assert.equal(first.status, 201);
    // The same submission again returns the saved entry and adds no second row.
    const second = await request(app).post('/api/patients/me/symptoms').set(auth(patient.token)).send(body);
    assert.equal(second.status, 200);

    const rows = await rowsFor('patient.symptom_create');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].target_type, 'symptom');
    assert.equal(rows[0].target_id, first.body.id);
    // Severity, not the patient's words.
    assert.match(rows[0].detail, /severity 6/);
    assert.doesNotMatch(rows[0].detail, /Headache/);
  });

  test('a manual model run is recorded', async () => {
    const patient = await registerPatient(app);
    await request(app)
      .post('/api/patients/me/symptoms')
      .set(auth(patient.token))
      .send({ description: 'Headache and nausea', severity: 5 });

    const response = await request(app).post('/api/patients/me/assessments').set(auth(patient.token)).send({});
    assert.equal(response.status, 201);

    const rows = await rowsFor('patient.assessment_manual');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].actor_role, 'patient');
    assert.equal(rows[0].target_id, patient.patientId);
  });
});

describe('the audit filters', () => {
  test('one group of prefixes matches every action in it', async () => {
    const patient = await registerPatient(app);
    await request(app).patch('/api/patients/me').set(auth(patient.token)).send({ full_name: 'Grouped Filter' });
    await request(app).post('/api/patients/me/symptoms').set(auth(patient.token)).send({ description: 'Cough', severity: 3 });

    // "Patient account" is two different action names, which is why the filter
    // accepts a list: the page offers one dropdown for both.
    const grouped = await request(app)
      .get('/api/admin/audit?action=' + encodeURIComponent('patient.register,patient.profile_update'))
      .set(auth(admin.token));
    assert.equal(grouped.status, 200);
    const actions = grouped.body.items.map((row) => row.action);
    assert.ok(actions.includes('patient.profile_update'));
    assert.ok(actions.includes('patient.register'));
    assert.ok(!actions.includes('patient.symptom_create'));
  });
});

describe('the log is part of the action', () => {
  test('a symptom is not reported as saved when its audit row cannot be written', async () => {
    const patient = await registerPatient(app);

    // Break the log, the way a database problem would.
    const original = AuditLog.create;
    AuditLog.create = async () => {
      throw new Error('audit store unavailable');
    };
    let response;
    try {
      response = await request(app)
        .post('/api/patients/me/symptoms')
        .set(auth(patient.token))
        .send({ description: 'Sore throat', severity: 4 });
    } finally {
      AuditLog.create = original;
    }

    // The request fails and says why, instead of returning a saved entry that the
    // log knows nothing about.
    assert.equal(response.status, 500);
    assert.equal(response.body.error.code, 'audit_unavailable');

    const rows = await rowsFor('patient.symptom_create');
    assert.equal(rows.length, 0);
  });

  test('a failed sign-in still reports the real reason when the log is down', async () => {
    await registerPatient(app);

    const original = AuditLog.create;
    AuditLog.create = async () => {
      throw new Error('audit store unavailable');
    };
    let response;
    try {
      response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test.patient@example.com', password: 'WrongPassword1' });
    } finally {
      AuditLog.create = original;
    }

    // soft: true on the failure path, so the person is told their password was
    // wrong rather than that something inside the server broke.
    assert.equal(response.status, 401);
    assert.match(response.body.error.message, /Incorrect email or password/);
  });
});
