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
const { startTestApp, stopTestApp, clearDatabase, registerPatient, createDoctor, auth } = require('./helpers');
const User = require('../src/models/User');

let app;

/** Create an admin account and sign in as them. */
async function createAdmin(email = 'admin@example.com', password = 'Admin1234') {
  await User.create({
    role: 'admin',
    fullName: 'Test Admin',
    email,
    passwordHash: await bcrypt.hash(password, 10),
  });
  const response = await request(app).post('/api/auth/login').send({ email, password });
  if (response.status !== 200) throw new Error(`admin login failed: ${JSON.stringify(response.body)}`);
  return { token: response.body.token, user: response.body.user };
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
    assert.equal(response.body.totals.patients, 1);
    assert.equal(response.body.totals.doctors, 1);
    assert.equal(response.body.totals.admins, 1);
    assert.equal(response.body.patients[0].email, 'test.patient@example.com');
    assert.equal(response.body.patients[0].totalEntries, 0);
    assert.equal(response.body.doctors[0].email, 'doctor@example.com');
    // The admin list must never leak a password hash.
    assert.equal(response.body.admins[0].passwordHash, undefined);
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
      .post('/api/admin/doctors')
      .set(auth(admin.token))
      .send({ fullName: 'Dr. Ravi Menon', email: 'ravi@example.com', password: 'Doctor1234' });

    assert.equal(created.status, 201);
    assert.equal(created.body.user.role, 'doctor');

    const login = await request(app).post('/api/auth/login').send({ email: 'ravi@example.com', password: 'Doctor1234' });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, 'doctor');
  });

  test('refuses a duplicate email and a weak password', async () => {
    const admin = await createAdmin();
    await createDoctor(app, { email: 'taken@example.com' });

    const duplicate = await request(app)
      .post('/api/admin/doctors')
      .set(auth(admin.token))
      .send({ fullName: 'Dr Duplicate', email: 'taken@example.com', password: 'Doctor1234' });
    assert.equal(duplicate.status, 409);

    const weak = await request(app)
      .post('/api/admin/doctors')
      .set(auth(admin.token))
      .send({ fullName: 'Dr Weak', email: 'weak.doctor@example.com', password: 'short' });
    assert.equal(weak.status, 400);
    assert.ok(weak.body.error.fields.password);
  });
});

describe('switching an account on and off', () => {
  test('a switched-off patient can no longer sign in, and can again after being switched back on', async () => {
    const patient = await registerPatient(app);
    const admin = await createAdmin();

    const off = await request(app)
      .patch(`/api/admin/users/${patient.user.id}/status`)
      .set(auth(admin.token))
      .send({ isActive: false });
    assert.equal(off.status, 200);

    const blocked = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test.patient@example.com', password: 'Password123' });
    assert.equal(blocked.status, 401);

    // An existing token stops working too, because the account is re-read on every request.
    const withOldToken = await request(app).get('/api/auth/me').set(auth(patient.token));
    assert.equal(withOldToken.status, 401);

    const on = await request(app)
      .patch(`/api/admin/users/${patient.user.id}/status`)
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
      .patch(`/api/admin/users/${admin.user.id}/status`)
      .set(auth(admin.token))
      .send({ isActive: false });
    assert.equal(response.status, 400);
  });

  test('rejects a missing or non-boolean status', async () => {
    const admin = await createAdmin();
    const patient = await registerPatient(app);
    const response = await request(app)
      .patch(`/api/admin/users/${patient.user.id}/status`)
      .set(auth(admin.token))
      .send({ isActive: 'yes' });
    assert.equal(response.status, 400);
  });
});
