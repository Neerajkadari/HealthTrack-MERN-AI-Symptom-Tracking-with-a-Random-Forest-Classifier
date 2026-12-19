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
  fullName: 'Test Patient',
  email: 'test.patient@example.com',
  password: 'Password123',
  confirmPassword: 'Password123',
  dateOfBirth: '1998-05-04',
  gender: 'female',
};

/** Register a patient and return { token, user, agent }. */
async function registerPatient(app, overrides = {}) {
  const body = { ...validPatient, ...overrides };
  const response = await request(app).post('/api/auth/register').send(body);
  if (response.status !== 201) {
    throw new Error(`registerPatient failed: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return { token: response.body.token, user: response.body.user, agent: request(app) };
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
  return { token: response.body.token, user: response.body.user };
}

/** An Authorization header value for a token. */
function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

module.exports = { startTestApp, stopTestApp, clearDatabase, registerPatient, createDoctor, auth, validPatient };
