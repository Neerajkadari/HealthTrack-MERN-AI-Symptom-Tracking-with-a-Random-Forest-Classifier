/**
 * services/seed.js
 * -----------------------------------------------------------------------------
 * Purpose: fill an empty database with the demo accounts (patient, doctor and
 * admin) and some sample entries, so the dashboards have something to show on a
 * fresh deploy.
 *
 * Run it with `npm run seed` inside server/, or set SEED_DEMO=true on Railway for
 * the first boot. It is safe to run twice: existing accounts are reused, and
 * entries are only added when the patient has none.
 *
 * All of this data is synthetic. It is not a real patient record.
 */

const bcrypt = require('bcryptjs');
const User = require('../models/User');
const SymptomLog = require('../models/SymptomLog');
const { checkRedFlags } = require('../ml/safety');
const { runAssessment } = require('./assessmentService');
const { nextPatientCode } = require('./patientCode');
const { connectDatabase, disconnectDatabase } = require('../db');
const config = require('../config');

// The two demo logins, also listed on the sign-in page.
const DEMO_PASSWORD = 'Patient1234';
const DOCTOR_PASSWORD = 'Doctor1234';
const ADMIN_PASSWORD = 'Admin1234';

/** A day count back from now, at a fixed hour so seeded data looks natural. */
function daysAgo(days, hour = 9, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, minute, 0, 0);
  return date;
}

// The three synthetic patients and their histories.
// Each entry is [days ago, description, severity, duration, notes].
const DEMO_PATIENTS = [
  {
    fullName: 'Demo Patient',
    email: 'patient@healthtrack.demo',
    dateOfBirth: '1999-06-15',
    gender: 'prefer_not_to_say',
    phone: '+91 90000 00001',
    entries: [
      [21, 'Headache', 6, '2 days', 'Worse in the evening'],
      [19, 'Headache', 5, null, 'Behind the eyes'],
      [17, 'Fatigue', 4, '1 week', 'Sleeping badly'],
      [14, 'Headache', 4, null, null],
      [12, 'Cough', 3, '3 days', 'Dry cough'],
      [10, 'Sore throat', 4, '2 days', null],
      [8, 'Cough', 4, '1 week', 'Worse at night'],
      [6, 'Headache', 3, null, 'Improved after resting'],
      [4, 'Fatigue', 5, '4 days', 'Long work days'],
      [2, 'Cough', 2, '2 days', 'Almost gone'],
      [1, 'Headache', 3, null, null],
    ],
  },
  {
    fullName: 'Aarav Sharma',
    email: 'aarav@healthtrack.demo',
    dateOfBirth: '1990-02-03',
    gender: 'male',
    phone: '+91 90000 00002',
    entries: [
      [18, 'Back pain', 7, '1 week', 'Sitting all day'],
      [15, 'Acidity', 5, '3 days', 'After late dinners'],
      [11, 'Back pain', 6, '5 days', null],
      [7, 'Acidity', 4, null, null],
      [3, 'Back pain', 4, '2 days', 'Better with stretching'],
    ],
  },
  {
    fullName: 'Meera Iyer',
    email: 'meera@healthtrack.demo',
    dateOfBirth: '1995-11-21',
    gender: 'female',
    phone: '+91 90000 00003',
    entries: [
      [16, 'High fever', 6, '3 days', null],
      [15, 'Sore throat', 5, '2 days', 'Painful swallowing'],
      [13, 'High fever', 5, '2 days', null],
      [9, 'Fatigue', 4, '1 week', null],
      [5, 'Chest tightness', 8, '30 minutes', 'Came on while climbing stairs'],
      [4, 'Fatigue', 3, null, null],
      [1, 'Headache', 4, null, null],
    ],
  },
];

/**
 * Create one patient (or reuse an existing one) and add their entries.
 * @returns {Promise<{user: object, created: boolean, entries: number}>}
 */
async function seedPatient(spec) {
  // Reuse the account when the seed has already run once.
  let user = await User.findOne({ email: spec.email });
  let created = false;

  if (!user) {
    user = await User.create({
      role: 'patient',
      fullName: spec.fullName,
      email: spec.email,
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
      patientCode: await nextPatientCode(),
      dateOfBirth: new Date(spec.dateOfBirth),
      gender: spec.gender,
      phone: spec.phone,
      isDemo: true,
    });
    created = true;
  }

  // Add the history only when the patient has none, so re-running never
  // duplicates entries.
  const existing = await SymptomLog.countDocuments({ patient: user._id });
  if (existing === 0) {
    for (const [days, description, severity, duration, notes] of spec.entries) {
      await SymptomLog.create({
        patient: user._id,
        description,
        severity,
        duration,
        notes,
        // The red-flag rules run on the seeded text exactly as they do on real
        // input, so the demo shows the same badges a patient would see.
        safetyFlags: checkRedFlags(`${description} ${notes || ''}`),
        createdAt: daysAgo(days, 9 + (days % 6), (days * 7) % 60),
      });
    }
    // One model result per patient, so the insight panel is not empty.
    await runAssessment(user, { source: 'auto' });
  }

  return { user, created, entries: existing === 0 ? spec.entries.length : existing };
}

/**
 * Create the demo doctor and the three demo patients.
 * @returns {Promise<object>} a short report of what happened
 */
async function seedDemoData() {
  // 0. The admin account. Admins manage accounts only: no clinical data, no
  //    symptom history. Like the doctor, this account is never self-registered.
  let admin = await User.findOne({ email: 'admin@healthtrack.demo' });
  let adminCreated = false;
  if (!admin) {
    admin = await User.create({
      role: 'admin',
      fullName: 'Demo Admin',
      email: 'admin@healthtrack.demo',
      passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10),
      isDemo: true,
    });
    adminCreated = true;
  }

  // 1. The doctor account. Doctors are never created through the public form.
  let doctor = await User.findOne({ email: 'doctor@healthtrack.demo' });
  let doctorCreated = false;
  if (!doctor) {
    doctor = await User.create({
      role: 'doctor',
      fullName: 'Dr. Ananya Rao',
      email: 'doctor@healthtrack.demo',
      passwordHash: await bcrypt.hash(DOCTOR_PASSWORD, 10),
      isDemo: true,
    });
    doctorCreated = true;
  }

  // 2. The patients and their histories.
  const patients = [];
  for (const spec of DEMO_PATIENTS) {
    patients.push(await seedPatient(spec));
  }

  console.log(
    `[seed] admin ${adminCreated ? 'created' : 'already existed'}; `
      + `doctor ${doctorCreated ? 'created' : 'already existed'}; `
      + patients.map((p) => `${p.user.fullName} (${p.entries} entries)`).join(', ')
  );

  return {
    admin: { email: admin.email, created: adminCreated },
    doctor: { email: doctor.email, created: doctorCreated },
    patients: patients.map((p) => ({ email: p.user.email, patientCode: p.user.patientCode, entries: p.entries })),
  };
}

// Run only when called directly (`npm run seed`), not when imported by index.js.
if (require.main === module) {
  (async () => {
    await connectDatabase({ uri: config.mongoUri, dbName: config.mongoDb });
    await seedDemoData();
    await disconnectDatabase();
    console.log('[seed] done');
  })().catch(async (error) => {
    console.error('[seed] failed:', error);
    await disconnectDatabase();
    process.exit(1);
  });
}

module.exports = { seedDemoData, seedPatient, DEMO_PATIENTS, DEMO_PASSWORD, DOCTOR_PASSWORD, ADMIN_PASSWORD };
