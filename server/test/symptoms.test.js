/**
 * test/symptoms.test.js
 * -----------------------------------------------------------------------------
 * Purpose: prove symptom logging works, that bad input is refused, that a double
 * submission saves once, and that one patient cannot read another's entries.
 */

const { test, before, after, beforeEach, describe } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { startTestApp, stopTestApp, clearDatabase, registerPatient, auth } = require('./helpers');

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

describe('logging a symptom', () => {
  test('saves an entry and returns it', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app)
      .post('/api/patients/me/symptoms')
      .set(auth(token))
      .send({ description: 'Headache', severity: 6, duration: '2 days', notes: 'Worse in the evening' });

    assert.equal(response.status, 201);
    // The response body is the entry itself, in the original API's shape.
    assert.equal(response.body.description, 'Headache');
    assert.equal(response.body.severity, 6);
    assert.ok(response.body.created_at);
  });

  test('refuses severity outside 1-10', async () => {
    const { token } = await registerPatient(app);
    for (const severity of [0, 11, 5.5, 'high']) {
      const response = await request(app)
        .post('/api/patients/me/symptoms')
        .set(auth(token))
        .send({ description: 'Headache', severity });
      assert.equal(response.status, 400, `severity ${severity} should be rejected`);
      assert.ok(response.body.error.fields.severity);
    }
  });

  test('refuses an empty description', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app)
      .post('/api/patients/me/symptoms')
      .set(auth(token))
      .send({ description: '   ', severity: 5 });
    assert.equal(response.status, 400);
  });

  test('the same clientRequestId saves one entry, not two', async () => {
    const { token } = await registerPatient(app);
    const body = { description: 'Cough', severity: 4, clientRequestId: 'form-1' };

    const first = await request(app).post('/api/patients/me/symptoms').set(auth(token)).send(body);
    const second = await request(app).post('/api/patients/me/symptoms').set(auth(token)).send(body);

    assert.equal(first.status, 201);
    assert.equal(second.status, 200);
    // The second submission returns the first entry instead of saving another.
    assert.equal(first.body.id, second.body.id);

    const list = await request(app).get('/api/patients/me/symptoms').set(auth(token));
    assert.equal(list.body.total, 1);
    assert.equal(list.body.items.length, 1);
  });

  test('records a red-flag rule hit from the patient words', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app)
      .post('/api/patients/me/symptoms')
      .set(auth(token))
      .send({ description: 'Chest tightness after climbing stairs', severity: 8 });

    assert.equal(response.status, 201);
    assert.equal(response.body.safety_flags.length, 1);
    assert.equal(response.body.safety_flags[0].code, 'chest_pain');
  });

  test('does not flag a negated phrase', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app)
      .post('/api/patients/me/symptoms')
      .set(auth(token))
      .send({ description: 'Headache, no chest pain', severity: 4 });
    assert.equal(response.body.safety_flags.length, 0);
  });
});

describe('reading history', () => {
  test('returns entries newest first', async () => {
    const { token } = await registerPatient(app);
    for (const description of ['First', 'Second', 'Third']) {
      await request(app).post('/api/patients/me/symptoms').set(auth(token)).send({ description, severity: 5 });
    }
    const list = await request(app).get('/api/patients/me/symptoms').set(auth(token));
    assert.equal(list.status, 200);
    assert.equal(list.body.total, 3);
    assert.equal(list.body.items[0].description, 'Third');
  });

  test('one patient cannot read another patient entry', async () => {
    const first = await registerPatient(app);
    const created = await request(app)
      .post('/api/patients/me/symptoms')
      .set(auth(first.token))
      .send({ description: 'Headache', severity: 5 });

    const second = await registerPatient(app, { email: 'second@example.com' });
    const response = await request(app)
      .get(`/api/patients/me/symptoms/${created.body.id}`)
      .set(auth(second.token));

    // 404, not 403: the API does not confirm that someone else's record exists.
    assert.equal(response.status, 404);
  });

  test('a doctor cannot use the patient routes', async () => {
    const { token } = await registerPatient(app);
    const doctorToken = await require('./helpers').createDoctor(app);
    const response = await request(app).get('/api/patients/me/symptoms').set(auth(doctorToken.token));
    assert.equal(response.status, 403);
    assert.ok(token);
  });
});
