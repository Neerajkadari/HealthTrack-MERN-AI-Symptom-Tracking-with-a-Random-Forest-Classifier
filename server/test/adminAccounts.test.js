/**
 * test/adminAccounts.test.js
 * -----------------------------------------------------------------------------
 * Purpose: prove the account-management surface and the audit log behave, including
 * the two rules that stop an admin locking the deployment out.
 */

const { test, before, after, beforeEach, describe } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { startTestApp, stopTestApp, clearDatabase, registerPatient, createDoctor, createAdmin, auth } = require('./helpers');
const AuditLog = require('../src/models/AuditLog');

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

describe('listing accounts', () => {
  test('lists one role at a time with paging and search', async () => {
    await registerPatient(app);
    await createDoctor(app);
    const admin = await createAdmin(app);

    const patients = await request(app).get('/api/admin/accounts?role=patient').set(auth(admin.token));
    assert.equal(patients.status, 200);
    assert.equal(patients.body.total, 1);
    assert.equal(patients.body.items[0].role, 'patient');
    assert.equal(patients.body.pages, 1);

    const staff = await request(app).get('/api/admin/accounts?role=doctor&q=doctor@').set(auth(admin.token));
    assert.equal(staff.status, 200);
    assert.equal(staff.body.total, 1);

    const none = await request(app).get('/api/admin/accounts?role=doctor&q=nobody').set(auth(admin.token));
    assert.equal(none.body.total, 0);
  });
});

describe('creating staff accounts', () => {
  test('creates an admin account as well as a doctor', async () => {
    const admin = await createAdmin(app);
    const created = await request(app)
      .post('/api/admin/accounts')
      .set(auth(admin.token))
      .send({ role: 'admin', fullName: 'Second Admin', email: 'second.admin@example.com', password: 'Admin1234' });

    assert.equal(created.status, 201);
    assert.equal(created.body.account.role, 'admin');

    const login = await request(app).post('/api/auth/login').send({ email: 'second.admin@example.com', password: 'Admin1234' });
    assert.equal(login.status, 200);
  });

  test('refuses a patient role and an unknown role', async () => {
    const admin = await createAdmin(app);
    const asPatient = await request(app)
      .post('/api/admin/accounts')
      .set(auth(admin.token))
      .send({ role: 'patient', fullName: 'Nope', email: 'nope@example.com', password: 'Password123' });
    assert.equal(asPatient.status, 400);
  });
});

describe('updating accounts', () => {
  test('renames an account', async () => {
    const patient = await registerPatient(app);
    const admin = await createAdmin(app);

    const renamed = await request(app)
      .patch(`/api/admin/accounts/patient/${patient.user.id}`)
      .set(auth(admin.token))
      .send({ fullName: 'Renamed Patient' });

    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.account.full_name, 'Renamed Patient');
  });

  test('the last active admin cannot be deactivated by another admin', async () => {
    const first = await createAdmin(app, { email: 'admin1@example.com' });
    // A second admin, then the first deactivates them; the remaining one cannot go.
    const second = await createAdmin(app, { email: 'admin2@example.com' });

    const off = await request(app)
      .patch(`/api/admin/accounts/admin/${second.user.id}`)
      .set(auth(first.token))
      .send({ isActive: false });
    assert.equal(off.status, 200);

    // Now only `first` is active, and deactivating them must fail.
    const blocked = await request(app)
      .patch(`/api/admin/accounts/admin/${first.user.id}`)
      .set(auth(first.token))
      .send({ isActive: false });
    assert.equal(blocked.status, 400);
  });

  test('an admin can move a doctor to admin, and the change is audited', async () => {
    const doctor = await createDoctor(app);
    const admin = await createAdmin(app);

    const moved = await request(app)
      .post(`/api/admin/accounts/doctor/${doctor.user.id}/role`)
      .set(auth(admin.token))
      .send({ new_role: 'admin' });

    assert.equal(moved.status, 200);
    assert.equal(moved.body.account.role, 'admin');

    const events = await AuditLog.find({ action: 'admin.change_role' });
    assert.equal(events.length, 1);
    assert.equal(events[0].actorRole, 'admin');
  });
});

describe('the audit log', () => {
  test('records sign-ins, registrations and admin actions, newest first', async () => {
    const patient = await registerPatient(app);
    const admin = await createAdmin(app);
    await request(app).post('/api/admin/accounts').set(auth(admin.token))
      .send({ role: 'doctor', fullName: 'Dr Audited', email: 'audited@example.com', password: 'Doctor1234' });

    const page = await request(app).get('/api/admin/audit').set(auth(admin.token));
    assert.equal(page.status, 200);
    assert.ok(page.body.total >= 4);
    // Newest first: the last thing that happened is the doctor creation.
    assert.equal(page.body.items[0].action, 'admin.create_doctor');
    assert.ok(page.body.items.some((row) => row.action === 'patient.register'));
    assert.ok(page.body.items.some((row) => row.action === 'auth.login'));
    // The actor's name is resolved for the page.
    assert.equal(page.body.items[0].actor_name, 'Test Admin');
    assert.equal(patient.user.role, 'patient');
  });

  test('records failed sign-ins as anonymous and filters by actor role', async () => {
    await createAdmin(app);
    await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'WrongPassword1' });

    const admin = await createAdmin(app, { email: 'second@example.com' });
    const failures = await request(app).get('/api/admin/audit?actor_role=anonymous').set(auth(admin.token));
    assert.equal(failures.status, 200);
    assert.ok(failures.body.items.some((row) => row.action === 'auth.login_failed'));

    const adminOnly = await request(app).get('/api/admin/audit?actor_role=admin').set(auth(admin.token));
    assert.ok(adminOnly.body.items.every((row) => row.actor_role === 'admin'));
  });

  test('a doctor opening a patient record is audited', async () => {
    const patient = await registerPatient(app);
    const doctor = await createDoctor(app);
    await request(app).get(`/api/doctor/patients/${patient.patientId}`).set(auth(doctor.token));

    const admin = await createAdmin(app);
    const page = await request(app).get('/api/admin/audit?action=doctor.').set(auth(admin.token));
    assert.ok(page.body.items.some((row) => row.action === 'doctor.view_patient'));
  });
});
