/**
 * test/shape.test.js
 * -----------------------------------------------------------------------------
 * Purpose: pin the response contract the ported client reads.
 *
 * The client is the original HealthTrack React app, which expects the FastAPI
 * backend's field names (access_token, patient_id, items, ...). These tests fail
 * loudly if a route drifts back to the camelCase shapes this API used before the
 * port, because that would break a page with no server error to show for it.
 */

const { test, before, after, beforeEach, describe } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { startTestApp, stopTestApp, clearDatabase, registerPatient, createDoctor, createAdmin, auth } = require('./helpers');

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

describe('the shapes the client reads', () => {
  test('register returns patient_id, and sign-in returns access_token plus a user', async () => {
    const registration = await request(app).post('/api/auth/register').send({
      full_name: 'Shape Patient',
      email: 'shape@example.com',
      password: 'Password123',
      confirm_password: 'Password123',
      date_of_birth: '1994-03-02',
      gender: 'male',
    });
    assert.equal(registration.status, 201);
    assert.match(registration.body.patient_id, /^HT-P-/);
    assert.equal(registration.body.full_name, 'Shape Patient');

    const login = await request(app).post('/api/auth/login').send({ email: 'shape@example.com', password: 'Password123' });
    assert.equal(login.status, 200);
    assert.ok(login.body.access_token);
    assert.equal(login.body.token_type, 'bearer');
    assert.deepEqual(Object.keys(login.body.user).sort(), ['email', 'full_name', 'id', 'patient_id', 'role']);

    const me = await request(app).get('/api/auth/me').set(auth(login.body.access_token));
    assert.equal(me.status, 200);
    assert.equal(me.body.patient_id, registration.body.patient_id);
  });

  test('a symptom is returned as the entry itself, with safety_flags', async () => {
    const patient = await registerPatient(app);
    const created = await request(app)
      .post('/api/patients/me/symptoms')
      .set(auth(patient.token))
      .send({ description: 'Chest pain', severity: 7 });

    assert.equal(created.status, 201);
    for (const key of ['id', 'patient_id', 'description', 'severity', 'created_at', 'safety_flags']) {
      assert.ok(key in created.body, `${key} missing from the symptom response`);
    }
    assert.equal(created.body.safety_flags[0].code, 'chest_pain');
    assert.ok(created.body.safety_flags[0].matched_phrase);

    const list = await request(app).get('/api/patients/me/symptoms').set(auth(patient.token));
    assert.deepEqual(Object.keys(list.body).sort(), ['items', 'limit', 'offset', 'total']);
  });

  test('the analytics sections use the original names', async () => {
    const patient = await registerPatient(app);
    await request(app).post('/api/patients/me/symptoms').set(auth(patient.token)).send({ description: 'Headache', severity: 6 });

    const summary = await request(app).get('/api/patients/me/analytics/summary').set(auth(patient.token));
    assert.ok('total_entries' in summary.body);
    assert.ok('average_severity_last_7_days' in summary.body);

    const trend = await request(app).get('/api/patients/me/analytics/severity-trend').set(auth(patient.token));
    assert.ok(Array.isArray(trend.body.points));

    const patterns = await request(app).get('/api/patients/me/analytics/patterns').set(auth(patient.token));
    assert.ok(Array.isArray(patterns.body.patterns));
    assert.ok(Array.isArray(patterns.body.insights));

    const frequency = await request(app).get('/api/patients/me/analytics/frequency').set(auth(patient.token));
    assert.ok(Array.isArray(frequency.body.items));

    // The same sections answer by patient code, which is the path the pages use.
    const byCode = await request(app).get(`/api/patients/${patient.patientId}/analytics/frequency`).set(auth(patient.token));
    assert.equal(byCode.status, 200);
    assert.ok(Array.isArray(byCode.body.items));
  });

  test('an assessment carries the snake_case fields and the disclaimer', async () => {
    const patient = await registerPatient(app);
    const created = await request(app)
      .post(`/api/patients/${patient.patientId}/assessments`)
      .set(auth(patient.token))
      .send({ symptoms: ['Itching', 'Skin Rash'] });

    assert.equal(created.status, 201);
    assert.ok(created.body.predicted_condition);
    assert.ok(created.body.model_score > 0);
    assert.ok(Array.isArray(created.body.alternatives));
    assert.match(created.body.disclaimer, /not a diagnosis/i);
  });

  test('the doctor dashboard and directory use the original names', async () => {
    const patient = await registerPatient(app);
    await request(app).post('/api/patients/me/symptoms').set(auth(patient.token)).send({ description: 'Cough', severity: 8 });
    const doctor = await createDoctor(app);

    const dash = await request(app).get('/api/doctor/dashboard').set(auth(doctor.token));
    assert.equal(dash.status, 200);
    assert.ok('total_patients' in dash.body.metrics);
    assert.ok('symptom_frequency' in dash.body);
    assert.ok('daily_trend' in dash.body);
    assert.ok('review_queue' in dash.body);
    assert.equal(dash.body.recent_activity[0].patient_name, 'Test Patient');

    const directory = await request(app).get('/api/doctor/patients?page_size=5').set(auth(doctor.token));
    assert.deepEqual(Object.keys(directory.body).sort(), ['items', 'page', 'page_size', 'pages', 'total']);
    assert.ok('latest_severity' in directory.body.items[0]);

    const detail = await request(app).get(`/api/doctor/patients/${patient.patientId}`).set(auth(doctor.token));
    assert.ok('profile' in detail.body);
    assert.ok('safety_flags' in detail.body);
    assert.ok('severity_trend' in detail.body);
    assert.equal(detail.body.profile.patient_id, patient.patientId);
  });

  test('the admin overview and lists use the original names', async () => {
    await registerPatient(app);
    const admin = await createAdmin(app);

    const overview = await request(app).get('/api/admin/overview').set(auth(admin.token));
    assert.equal(overview.body.patients.total, 1);
    assert.ok('symptom_entries' in overview.body);
    assert.ok(Array.isArray(overview.body.recent_activity));

    const accounts = await request(app).get('/api/admin/accounts?role=patient&page_size=5').set(auth(admin.token));
    assert.deepEqual(Object.keys(accounts.body).sort(), ['items', 'page', 'page_size', 'pages', 'total']);
    assert.ok('full_name' in accounts.body.items[0]);

    const audit = await request(app).get('/api/admin/audit?actor_role=patient').set(auth(admin.token));
    assert.equal(audit.status, 200);
    assert.ok(Array.isArray(audit.body.items));
  });

  test('a failure carries detail and errors as well as the error object', async () => {
    const response = await request(app).post('/api/auth/register').send({
      full_name: 'X',
      email: 'not-an-email',
      password: 'short',
      confirm_password: 'short',
      date_of_birth: '1990-01-01',
    });
    assert.equal(response.status, 400);
    assert.equal(response.body.detail, response.body.error.message);
    assert.ok(Array.isArray(response.body.errors));
    assert.ok(response.body.errors.every((entry) => 'field' in entry && 'message' in entry));
  });

  test('the model info page has what it renders', async () => {
    const patient = await registerPatient(app);
    const response = await request(app).get('/api/ml/info').set(auth(patient.token));
    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.body.symptoms));
    assert.ok(response.body.symptoms.length > 100);
    assert.ok(Array.isArray(response.body.limitations));
    assert.ok(response.body.bundled_test_accuracy > 0);
    assert.ok(response.body.disclaimer);
  });
});
