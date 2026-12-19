/**
 * test/auth.test.js
 * -----------------------------------------------------------------------------
 * Purpose: prove registration, sign-in and session handling behave, including
 * the cases that must be refused.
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

describe('registration', () => {
  test('creates a patient, returns a token and a patient ID', async () => {
    const response = await request(app).post('/api/auth/register').send({
      fullName: 'Asha Verma',
      email: 'asha@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
      dateOfBirth: '1997-01-20',
      gender: 'female',
    });

    assert.equal(response.status, 201);
    assert.ok(response.body.token);
    assert.equal(response.body.user.role, 'patient');
    assert.match(response.body.user.patientCode, /^HT-P-\d{4}-\d{5}$/);
    // The password hash must never leave the server.
    assert.equal(response.body.user.passwordHash, undefined);
  });

  test('refuses a duplicate email', async () => {
    await registerPatient(app);
    const response = await request(app).post('/api/auth/register').send({
      fullName: 'Someone Else',
      email: 'test.patient@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
      dateOfBirth: '1990-01-01',
    });
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'conflict');
  });

  test('refuses a weak password with a field-level message', async () => {
    const response = await request(app).post('/api/auth/register').send({
      fullName: 'Weak Password',
      email: 'weak@example.com',
      password: 'short',
      confirmPassword: 'short',
      dateOfBirth: '1990-01-01',
    });
    assert.equal(response.status, 400);
    assert.ok(response.body.error.fields.password);
  });

  test('refuses a future date of birth', async () => {
    const response = await request(app).post('/api/auth/register').send({
      fullName: 'Future Person',
      email: 'future@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
      dateOfBirth: '2999-01-01',
    });
    assert.equal(response.status, 400);
    assert.ok(response.body.error.fields.dateOfBirth);
  });
});

describe('sign-in and sessions', () => {
  test('signs in with the right password and rejects the wrong one', async () => {
    await registerPatient(app);

    const good = await request(app).post('/api/auth/login').send({ email: 'test.patient@example.com', password: 'Password123' });
    assert.equal(good.status, 200);
    assert.ok(good.body.token);

    const bad = await request(app).post('/api/auth/login').send({ email: 'test.patient@example.com', password: 'WrongPassword1' });
    assert.equal(bad.status, 401);
  });

  test('returns the current user for a valid token', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app).get('/api/auth/me').set(auth(token));
    assert.equal(response.status, 200);
    assert.equal(response.body.user.email, 'test.patient@example.com');
  });

  test('rejects a missing or malformed token', async () => {
    const missing = await request(app).get('/api/auth/me');
    assert.equal(missing.status, 401);

    const malformed = await request(app).get('/api/auth/me').set({ Authorization: 'Bearer not-a-real-token' });
    assert.equal(malformed.status, 401);
  });

  test('a deactivated account cannot use its old token', async () => {
    const { token, user } = await registerPatient(app);
    const User = require('../src/models/User');
    await User.findByIdAndUpdate(user.id, { isActive: false });

    const response = await request(app).get('/api/auth/me').set(auth(token));
    assert.equal(response.status, 401);
  });
});
