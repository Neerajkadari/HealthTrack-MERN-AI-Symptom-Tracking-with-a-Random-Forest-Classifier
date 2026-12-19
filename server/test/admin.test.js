/**
 * test/admin.test.js
 * -----------------------------------------------------------------------------
 * Purpose: prove the third role behaves: an admin sees every account, can create
 * a doctor, can switch an account off (and that this actually blocks sign-in),
 * and nobody without the admin role can reach these routes.
 */

const { test, before, after, beforeEach, describe } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const helpers = require('./helpers');
const { startTestApp, stopTestApp, clearDatabase, registerPatient, createDoctor, auth } = helpers;
const User = require('../src/models/User');

let app;

/** Create an admin account and sign in as them (shared helper). */
async function createAdmin(email = 'admin@example.com', password = 'Admin1234') {
  return helpers.createAdmin(app, { email, password });
}

before(async () => {
  app = await startTestApp();
});
after(async () => {
  await stopTestApp();
});
beforeEach(async () => {
  await clearDatabase();
});

describe('admin overview', () => {
  test('lists every patient and doctor with counts', async () => {
    await registerPatient(app);
    await createDoctor(app);
    const admin = await createAdmin();

    const response = await request(app).get('/api/admin/overview').set(auth(admin.token));

    assert.equal(response.status, 200);
    // Counts only, as the original admin dashboard had them.
    assert.equal(response.body.patients.total, 1);
    assert.equal(response.body.patients.active, 1);
    assert.equal(response.body.doctors.total, 1);
    assert.equal(response.body.admins.total, 1);
    assert.ok(Array.isArray(response.body.recent_activity));

    // The account lists live on the accounts route, and never leak a hash.
    const accounts = await request(app).get('/api/admin/accounts?role=patient').set(auth(admin.token));
    assert.equal(accounts.body.items[0].email, 'test.patient@example.com');
    assert.equal(accounts.body.items[0].passwordHash, undefined);
    const doctors = await request(app).get('/api/admin/accounts?role=doctor').set(auth(admin.token));
    assert.equal(doctors.body.items[0].email, 'doctor@example.com');
  });

  test('is closed to patients and doctors', async () => {
    const patient = await registerPatient(app);
    const doctor = await createDoctor(app);

    const asPatient = await request(app).get('/api/admin/overview').set(auth(patient.token));
    const asDoctor = await request(app).get('/api/admin/overview').set(auth(doctor.token));

    assert.equal(asPatient.status, 403);
    assert.equal(asDoctor.status, 403);
  });
});

describe('creating a doctor', () => {
  test('creates an account that can sign in', async () => {
    const admin = await createAdmin();

    const created = await request(app)
      .post('/api/admin/accounts')
      .set(auth(admin.token))
      .send({ role: 'doctor', fullName: 'Dr. Ravi Menon', email: 'ravi@example.com', password: 'Doctor1234' });

    assert.equal(created.status, 201);
    assert.equal(created.body.account.role, 'doctor');

    const login = await request(app).post('/api/auth/login').send({ email: 'ravi@example.com', password: 'Doctor1234' });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, 'doctor');
  });

  test('refuses a duplicate email and a weak password', async () => {
    const admin = await createAdmin();
    await createDoctor(app, { email: 'taken@example.com' });

    const duplicate = await request(app)
      .post('/api/admin/accounts')
      .set(auth(admin.token))
      .send({ role: 'doctor', fullName: 'Dr Duplicate', email: 'taken@example.com', password: 'Doctor1234' });
    assert.equal(duplicate.status, 409);

    const weak = await request(app)
      .post('/api/admin/accounts')
      .set(auth(admin.token))
      .send({ role: 'doctor', fullName: 'Dr Weak', email: 'weak.doctor@example.com', password: 'short' });
    assert.equal(weak.status, 400);
    assert.ok(weak.body.error.fields.password);
  });
});

describe('switching an account on and off', () => {
  test('a switched-off patient can no longer sign in, and can again after being switched back on', async () => {
    const patient = await registerPatient(app);
    const admin = await createAdmin();

    const off = await request(app)
      .patch(`/api/admin/accounts/patient/${patient.user.id}`)
      .set(auth(admin.token))
      .send({ isActive: false });
    assert.equal(off.status, 200);

    const blocked = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test.patient@example.com', password: 'Password123' });
    assert.equal(blocked.status, 403);

    // An existing token stops working too, because the account is re-read on every request.
    const withOldToken = await request(app).get('/api/auth/me').set(auth(patient.token));
    assert.equal(withOldToken.status, 403);

    const on = await request(app)
      .patch(`/api/admin/accounts/patient/${patient.user.id}`)
      .set(auth(admin.token))
      .send({ isActive: true });
    assert.equal(on.status, 200);

    const allowed = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test.patient@example.com', password: 'Password123' });
    assert.equal(allowed.status, 200);
  });

  test('an admin cannot switch their own account off', async () => {
    const admin = await createAdmin();
    const response = await request(app)
      .patch(`/api/admin/accounts/admin/${admin.user.id}`)
      .set(auth(admin.token))
      .send({ isActive: false });
    assert.equal(response.status, 400);
  });

  test('rejects a missing or non-boolean status', async () => {
    const admin = await createAdmin();
    const patient = await registerPatient(app);
    const response = await request(app)
      .patch(`/api/admin/accounts/patient/${patient.user.id}`)
      .set(auth(admin.token))
      .send({ isActive: 'yes' });
    assert.equal(response.status, 400);
  });
});
