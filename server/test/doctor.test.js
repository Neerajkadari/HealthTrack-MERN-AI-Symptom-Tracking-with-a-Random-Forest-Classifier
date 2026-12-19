/**
 * test/doctor.test.js
 * -----------------------------------------------------------------------------
 * Purpose: prove the doctor view works and that the role boundary holds in both
 * directions: a patient cannot use doctor routes, a doctor cannot write a
 * patient's entries.
 */

const { test, before, after, beforeEach, describe } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { startTestApp, stopTestApp, clearDatabase, registerPatient, createDoctor, auth } = require('./helpers');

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

describe('role boundaries', () => {
  test('a patient cannot reach doctor routes', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app).get('/api/doctor/overview').set(auth(token));
    assert.equal(response.status, 403);
  });

  test('a doctor cannot log a symptom for a patient', async () => {
    const doctor = await createDoctor(app);
    const response = await request(app)
      .post('/api/patients/me/symptoms')
      .set(auth(doctor.token))
      .send({ description: 'Headache', severity: 5 });
    assert.equal(response.status, 403);
  });
});

describe('the doctor view', () => {
  test('the overview counts patients and entries', async () => {
    const patient = await registerPatient(app);
    await request(app).post('/api/patients/me/symptoms').set(auth(patient.token)).send({ description: 'Headache', severity: 8 });

    const doctor = await createDoctor(app);
    const response = await request(app).get('/api/doctor/overview').set(auth(doctor.token));

    assert.equal(response.status, 200);
    // The overview now mirrors the original dashboard: metrics, a daily trend,
    // a review queue and rule alerts.
    assert.equal(response.body.metrics.totalPatients, 1);
    assert.equal(response.body.metrics.totalEntries, 1);
    assert.equal(response.body.metrics.patientsWithHighSeverity, 1);
    assert.equal(response.body.metrics.highSeverityEntries, 1);
    assert.equal(response.body.dailyTrend.length, response.body.metrics.windowDays);
    assert.equal(response.body.recentActivity[0].patientName, 'Test Patient');
    assert.equal(response.body.reviewQueue[0].patientName, 'Test Patient');
    assert.ok(response.body.notes.reviewQueue.includes('severity'));
  });

  test('the directory lists patients with their latest entry', async () => {
    const patient = await registerPatient(app);
    await request(app).post('/api/patients/me/symptoms').set(auth(patient.token)).send({ description: 'Cough', severity: 4 });

    const doctor = await createDoctor(app);
    const response = await request(app).get('/api/doctor/patients?sort=recent').set(auth(doctor.token));

    assert.equal(response.status, 200);
    assert.equal(response.body.total, 1);
    assert.equal(response.body.patients[0].totalEntries, 1);
    assert.equal(response.body.patients[0].latestDescription, 'Cough');
  });

  test('the directory search and flag filter work', async () => {
    const first = await registerPatient(app);
    await request(app).post('/api/patients/me/symptoms').set(auth(first.token)).send({ description: 'Headache', severity: 9 });
    const second = await registerPatient(app, { email: 'calm@example.com', fullName: 'Calm Patient' });
    await request(app).post('/api/patients/me/symptoms').set(auth(second.token)).send({ description: 'Mild ache', severity: 2 });

    const doctor = await createDoctor(app);
    const flagged = await request(app).get('/api/doctor/patients?flag=flagged').set(auth(doctor.token));
    assert.equal(flagged.body.total, 1);
    assert.equal(flagged.body.patients[0].fullName, 'Test Patient');

    const searched = await request(app).get('/api/doctor/patients?q=Calm').set(auth(doctor.token));
    assert.equal(searched.body.total, 1);
    assert.equal(searched.body.patients[0].fullName, 'Calm Patient');
  });

  test('a patient detail page loads by patient code, and a bad code is a 404', async () => {
    const patient = await registerPatient(app);
    await request(app).post('/api/patients/me/symptoms').set(auth(patient.token)).send({ description: 'Cough', severity: 4 });

    const doctor = await createDoctor(app);
    const good = await request(app).get(`/api/doctor/patients/${patient.user.patientCode}`).set(auth(doctor.token));
    assert.equal(good.status, 200);
    assert.equal(good.body.patient.patientCode, patient.user.patientCode);
    assert.equal(good.body.summary.totalEntries, 1);

    const bad = await request(app).get('/api/doctor/patients/HT-P-2026-99999').set(auth(doctor.token));
    assert.equal(bad.status, 404);
  });

  test('a doctor can run the model for a patient', async () => {
    const patient = await registerPatient(app);
    await request(app).post('/api/patients/me/symptoms').set(auth(patient.token)).send({ description: 'Itching and skin rash', severity: 4 });

    const doctor = await createDoctor(app);
    const response = await request(app)
      .post(`/api/doctor/patients/${patient.user.patientCode}/assessments`)
      .set(auth(doctor.token))
      .send({});

    assert.equal(response.status, 201);
    assert.ok(response.body.assessment.predictedCondition);
    assert.equal(response.body.assessment.source, 'manual');
  });
});
