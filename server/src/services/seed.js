/**
 * services/seed.js
 * -----------------------------------------------------------------------------
 * Purpose: fill an empty database with the demo accounts (patient, doctor and
 * admin) and the sample records, so every dashboard has something to show on a
 * fresh deployment.
 *
 * The six patients, their names, emails, dates of birth and symptom histories are
 * the same records the original FastAPI HealthTrack seeded, so both projects hold
 * the same demo data. Only the timestamps are regenerated: the original used
 * Python's random.Random(42), and this file uses its own seeded generator, so the
 * spacing follows the same rule but the exact minute of each entry differs.
 *
 * Run it with `npm run seed` inside server/, or set SEED_DEMO=true on the first
 * boot. It is safe to run twice: accounts are reused, and entries are only added
 * when a patient has none.
 *
 * All of this data is synthetic. It is not a real patient record.
 */

const bcrypt = require('bcryptjs');
const User = require('../models/User');
const SymptomLog = require('../models/SymptomLog');
const { checkRedFlags } = require('../ml/safety');
const { runAssessment } = require('./assessmentService');
const { nextPatientCode } = require('./patientCode');
const audit = require('./audit');
const { connectDatabase, disconnectDatabase } = require('../db');
const config = require('../config');

// The demo logins, also listed on the sign-in page. The original project used
// longer passwords (Patient-Demo-2026); these are the ones already shared with
// Neeraj, so the accounts keep working with what he has.
const DEMO_PASSWORD = 'Patient1234';
const DOCTOR_PASSWORD = 'Doctor1234';
const ADMIN_PASSWORD = 'Admin1234';

/**
 * A small seeded random number generator (mulberry32).
 * Seeded so the demo data is the same on every machine, which makes screenshots
 * and the test report reproducible.
 */
function seededRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The six demo patients, copied from the original project's seed.
 * Each entry group is [description, severities, duration, notes]; one symptom
 * entry is created per severity value, oldest first.
 */
const DEMO_PATIENTS = [
  {
    fullName: 'Asha Demo',
    email: 'patient@healthtrack.demo',
    dateOfBirth: '1991-03-14',
    gender: 'female',
    groups: [
      ['Headache', [6, 5, 7, 4, 6, 3], '2 days', 'Worse in the evening'],
      ['Fatigue', [4, 5, 6, 5], '1 week', null],
      ['Cough', [3, 4, 2], '3 days', null],
    ],
  },
  {
    fullName: 'Ben Sample',
    email: 'ben.sample@healthtrack.demo',
    dateOfBirth: '1978-11-02',
    gender: 'male',
    groups: [
      ['Chest tightness', [8, 6], '1 hour', 'Eased after resting'],
      ['Joint pain', [5, 6, 7, 8], '2 weeks', 'Knees'],
      ['High fever', [7, 5], '2 days', null],
    ],
  },
  {
    fullName: 'Chloe Example',
    email: 'chloe.example@healthtrack.demo',
    dateOfBirth: '2001-06-21',
    gender: 'female',
    groups: [
      ['Nausea', [4, 3, 3, 2], '4 days', null],
      ['Stomach pain', [5, 4], '3 days', null],
      ['Headache', [3, 2], null, null],
    ],
  },
  {
    fullName: 'Dev Placeholder',
    email: 'dev.placeholder@healthtrack.demo',
    dateOfBirth: '1965-01-30',
    gender: 'male',
    groups: [
      ['Back pain', [4, 4, 5, 5, 6, 6, 7], '3 weeks', 'Lower back'],
      ['Breathlessness', [6, 7, 8], '1 week', 'Climbing stairs'],
    ],
  },
  {
    fullName: 'Esha Test',
    email: 'esha.test@healthtrack.demo',
    dateOfBirth: '2010-09-09',
    gender: 'female',
    groups: [
      ['Skin rash', [3, 3], '5 days', null],
      ['Itching', [4], null, null],
    ],
  },
  {
    // A patient with no entries on purpose: the dashboards and the doctor's
    // directory should show their empty states instead of pretending otherwise.
    fullName: 'Farid Fictional',
    email: 'farid.fictional@healthtrack.demo',
    dateOfBirth: '1985-05-05',
    gender: 'male',
    groups: [],
  },
];

/** Days between "now" and an entry, using the original's spacing rule. */
function daysAgoFor(severityCount, index, rng) {
  const jitter = 1.2 + rng() * 1.4; // 1.2 to 2.6 days per step
  return Math.max(0.1, (severityCount - index) * jitter + rng());
}

/**
 * Create one patient (or reuse an existing one) and add their entries.
 * @param {object} spec one entry of DEMO_PATIENTS
 * @param {number} index position in the list, used for the registration date
 * @param {() => number} rng the seeded random function
 * @returns {Promise<{user: object, created: boolean, entries: number}>}
 */
async function seedPatient(spec, index = 0, rng = seededRandom(42)) {
  // Reuse the account when the seed has already run once.
  let user = await User.findOne({ email: spec.email });
  let created = false;

  if (!user) {
    user = await User.create({
      role: 'patient',
      fullName: spec.fullName,
      email: spec.email,
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
      patientCode: await nextPatientCode(),
      dateOfBirth: new Date(spec.dateOfBirth),
      gender: spec.gender,
      // The original spaced registrations four days apart, newest first.
      createdAt: new Date(Date.now() - (28 - index * 4) * 24 * 60 * 60 * 1000),
      isDemo: true,
    });
    created = true;
  }

  // Add the history only when the patient has none, so re-running never
  // duplicates entries.
  const existing = await SymptomLog.countDocuments({ patient: user._id });
  let added = 0;
  if (existing === 0) {
    const rows = [];
    for (const [description, severities, duration, notes] of spec.groups) {
      severities.forEach((severity, i) => {
        rows.push({
          patient: user._id,
          description,
          severity,
          duration,
          notes,
          // The red-flag rules run on the seeded text exactly as they do on real
          // input, so the demo shows the same badges a patient would see.
          safetyFlags: checkRedFlags(`${description} ${notes || ''}`),
          createdAt: new Date(Date.now() - daysAgoFor(severities.length, i, rng) * 24 * 60 * 60 * 1000),
        });
      });
    }
    if (rows.length > 0) {
      await SymptomLog.insertMany(rows);
      added = rows.length;
      // One model result per patient, so the insight panel is not empty. A patient
      // seeded with no entries has nothing to assess.
      try {
        await runAssessment(user, { source: 'auto', logs: await SymptomLog.find({ patient: user._id }) });
      } catch (error) {
        console.warn(`[seed] assessment skipped for ${spec.email}: ${error.message}`);
      }
    }
  }

  // The original recorded a registration event for each seeded patient, so the
  // audit log is not empty on a fresh deployment.
  if (created) {
    await audit.record({
      actor: user,
      actorRole: 'patient',
      action: 'patient.register',
      targetType: 'patient',
      targetId: user.patientCode,
      detail: 'demo seed',
    });
  }

  return { user, created, entries: existing === 0 ? added : existing };
}

/**
 * Create the demo accounts and the sample records.
 * @returns {Promise<object>} a short report of what happened
 */
async function seedDemoData() {
  // One seeded generator for the whole run, so the data is identical each time.
  const rng = seededRandom(42);

  // 0. The admin account. Admins manage accounts only: no clinical data.
  let admin = await User.findOne({ email: 'admin@healthtrack.demo' });
  let adminCreated = false;
  if (!admin) {
    admin = await User.create({
      role: 'admin',
      fullName: 'Demo Admin',
      email: 'admin@healthtrack.demo',
      passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12),
      isDemo: true,
    });
    adminCreated = true;
  }

  // 1. The doctor account, with the same name the original project used.
  let doctor = await User.findOne({ email: 'doctor@healthtrack.demo' });
  let doctorCreated = false;
  if (!doctor) {
    doctor = await User.create({
      role: 'doctor',
      fullName: 'Dr. Priya Demo',
      email: 'doctor@healthtrack.demo',
      passwordHash: await bcrypt.hash(DOCTOR_PASSWORD, 12),
      isDemo: true,
    });
    doctorCreated = true;
  }

  // 2. The patients and their histories.
  const patients = [];
  for (const [index, spec] of DEMO_PATIENTS.entries()) {
    patients.push(await seedPatient(spec, index, rng));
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
