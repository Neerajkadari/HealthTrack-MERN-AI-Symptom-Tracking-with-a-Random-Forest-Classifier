/**
 * test/helpers.js
 * -----------------------------------------------------------------------------
 * Purpose: shared setup for the API tests.
 *
 * The tests run against a real MongoDB, but an in-memory one that exists only for
 * the duration of the run (mongodb-memory-server). That gives real indexes, real
 * unique constraints and real aggregation pipelines, with nothing to install and
 * no data left behind.
 */

const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');
const { createApp } = require('../src/app');

let mongoServer;

/** Start an in-memory MongoDB, connect Mongoose, and return the Express app. */
async function startTestApp() {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri(), { dbName: 'healthtrack_test' });
  // Drop everything so each test file starts from a clean database.
  await mongoose.connection.db.dropDatabase();
  return createApp();
}

/** Disconnect and stop the in-memory database. */
async function stopTestApp() {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}

/** Wipe all collections between tests inside one file. */
async function clearDatabase() {
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) await collection.deleteMany({});
}

// A valid registration body, so each test only overrides what it cares about.
const validPatient = {
  full_name: 'Test Patient',
  email: 'test.patient@example.com',
  password: 'Password123',
  confirm_password: 'Password123',
  date_of_birth: '1998-05-04',
  gender: 'female',
};

/**
 * Register a patient and return { token, user, patientId, registration, agent }.
 *
 * Registration does not sign the patient in (the API returns the generated
 * patient ID instead), so this helper registers and then signs in.
 */
async function registerPatient(app, overrides = {}) {
  const body = { ...validPatient, ...overrides };
  const response = await request(app).post('/api/auth/register').send(body);
  if (response.status !== 201) {
    throw new Error(`registerPatient failed: ${response.status} ${JSON.stringify(response.body)}`);
  }
  const login = await request(app).post('/api/auth/login').send({ email: body.email, password: body.password });
  if (login.status !== 200) {
    throw new Error(`patient sign-in failed: ${login.status} ${JSON.stringify(login.body)}`);
  }
  return {
    token: login.body.access_token,
    user: login.body.user,
    patientId: response.body.patient_id,
    registration: response.body,
    agent: request(app),
  };
}

/** Create an admin directly in the database and sign in as them. */
async function createAdmin(app, overrides = {}) {
  const bcrypt = require('bcryptjs');
  const User = require('../src/models/User');
  const email = overrides.email || 'admin@example.com';
  const password = overrides.password || 'Admin1234';
  await User.create({
    role: 'admin',
    fullName: overrides.fullName || 'Test Admin',
    email,
    passwordHash: await bcrypt.hash(password, 10),
  });
  const response = await request(app).post('/api/auth/login').send({ email, password });
  if (response.status !== 200) throw new Error(`admin login failed: ${JSON.stringify(response.body)}`);
  return { token: response.body.access_token, user: response.body.user };
}

/** Create a doctor directly in the database and sign in as them. */
async function createDoctor(app, overrides = {}) {
  const bcrypt = require('bcryptjs');
  const User = require('../src/models/User');
  const email = overrides.email || 'doctor@example.com';
  await User.create({
    role: 'doctor',
    fullName: overrides.fullName || 'Dr Test',
    email,
    passwordHash: await bcrypt.hash(overrides.password || 'Doctor1234', 10),
  });
  const response = await request(app).post('/api/auth/login').send({ email, password: overrides.password || 'Doctor1234' });
  if (response.status !== 200) throw new Error(`doctor login failed: ${JSON.stringify(response.body)}`);
  return { token: response.body.access_token, user: response.body.user };
}

/** An Authorization header value for a token. */
function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

module.exports = { startTestApp, stopTestApp, clearDatabase, registerPatient, createDoctor, createAdmin, auth, validPatient };
