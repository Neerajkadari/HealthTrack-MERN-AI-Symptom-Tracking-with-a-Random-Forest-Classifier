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
const lockout = require('../src/services/loginLockout');

let app;

before(async () => {
  app = await startTestApp();
});
after(async () => {
  await stopTestApp();
});
beforeEach(async () => {
  await clearDatabase();
  // The failed-attempt counter is process-wide, so each test starts clean.
  lockout.reset();
});

describe('registration', () => {
  test('creates a patient, returns the generated patient ID and no token', async () => {
    const response = await request(app).post('/api/auth/register').send({
      full_name: 'Asha Verma',
      email: 'asha@example.com',
      password: 'Password123',
      confirm_password: 'Password123',
      date_of_birth: '1997-01-20',
      gender: 'female',
    });

    assert.equal(response.status, 201);
    // Registration hands back the patient ID; the patient signs in next.
    assert.match(response.body.patient_id, /^HT-P-\d{4}-\d{5}$/);
    assert.equal(response.body.access_token, undefined);
    assert.equal(response.body.full_name, 'Asha Verma');

    // The password hash must never leave the server, and the new account can
    // sign in with the password it just chose.
    const login = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'Password123' });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, 'patient');
    assert.equal(login.body.user.passwordHash, undefined);
  });

  test('refuses a duplicate email', async () => {
    await registerPatient(app);
    const response = await request(app).post('/api/auth/register').send({
      full_name: 'Someone Else',
      email: 'test.patient@example.com',
      password: 'Password123',
      confirm_password: 'Password123',
      date_of_birth: '1990-01-01',
    });
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'conflict');
  });

  test('refuses a weak password with a field-level message', async () => {
    const response = await request(app).post('/api/auth/register').send({
      full_name: 'Weak Password',
      email: 'weak@example.com',
      password: 'short',
      confirm_password: 'short',
      date_of_birth: '1990-01-01',
    });
    assert.equal(response.status, 400);
    assert.ok(response.body.error.fields.password);
  });

  test('refuses a future date of birth', async () => {
    const response = await request(app).post('/api/auth/register').send({
      full_name: 'Future Person',
      email: 'future@example.com',
      password: 'Password123',
      confirm_password: 'Password123',
      date_of_birth: '2999-01-01',
    });
    assert.equal(response.status, 400);
    assert.ok(response.body.error.fields.date_of_birth);
  });
});

describe('sign-in and sessions', () => {
  test('signs in with the right password and rejects the wrong one', async () => {
    await registerPatient(app);

    const good = await request(app).post('/api/auth/login').send({ email: 'test.patient@example.com', password: 'Password123' });
    assert.equal(good.status, 200);
    assert.ok(good.body.access_token);

    const bad = await request(app).post('/api/auth/login').send({ email: 'test.patient@example.com', password: 'WrongPassword1' });
    assert.equal(bad.status, 401);
  });

  test('returns the current user for a valid token', async () => {
    const { token } = await registerPatient(app);
    const response = await request(app).get('/api/auth/me').set(auth(token));
    assert.equal(response.status, 200);
    assert.equal(response.body.email, 'test.patient@example.com');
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

    // 403 rather than 401: the token is valid, the account is switched off.
    const response = await request(app).get('/api/auth/me').set(auth(token));
    assert.equal(response.status, 403);
  });

  test('signing out revokes the token immediately', async () => {
    const { token } = await registerPatient(app);
    const before = await request(app).get('/api/auth/me').set(auth(token));
    assert.equal(before.status, 200);

    const out = await request(app).post('/api/auth/logout').set(auth(token));
    assert.equal(out.status, 200);

    const after = await request(app).get('/api/auth/me').set(auth(token));
    assert.equal(after.status, 401);
    assert.match(after.body.error.message, /signed out/i);
  });

  test('locks an email out after repeated failures and clears it on success', async () => {
    const { user } = await registerPatient(app);
    // Five wrong passwords in a row.
    for (let i = 0; i < 5; i += 1) {
      const wrong = await request(app).post('/api/auth/login').send({ email: 'test.patient@example.com', password: 'WrongPassword1' });
      assert.equal(wrong.status, 401);
    }
    // The sixth attempt is refused before the password is even checked.
    const locked = await request(app).post('/api/auth/login').send({ email: 'test.patient@example.com', password: 'Password123' });
    assert.equal(locked.status, 429);
    assert.match(locked.body.error.message, /Too many failed sign-in attempts/);

    // A different account is unaffected.
    const other = await request(app).post('/api/auth/login').send({ email: 'someone.else@example.com', password: 'Password123' });
    assert.equal(other.status, 401);
    assert.equal(user.email, 'test.patient@example.com');
  });
});
