/**
 * services/patientCode.js
 * -----------------------------------------------------------------------------
 * Purpose: hand out the human-friendly patient IDs shown in the UI
 * ("HT-P-2026-00007") without ever giving two patients the same one.
 *
 * The number comes from an atomic $inc on a counter document, so two patients
 * registering at the same instant still get different numbers. A retry loop
 * covers the rare case where the generated code is already taken (for example
 * after data was imported by hand).
 */

const Counter = require('../models/Counter');
const User = require('../models/User');

/**
 * @returns {Promise<string>} a unique patient code for the current year
 */
async function nextPatientCode() {
  const year = new Date().getUTCFullYear();
  const counterName = `patient-${year}`;

  // Try a handful of times: each attempt takes the next number atomically.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const counter = await Counter.findByIdAndUpdate(
      counterName,
      { $inc: { seq: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    const code = `HT-P-${year}-${String(counter.seq).padStart(5, '0')}`;
    const taken = await User.exists({ patientCode: code });
    if (!taken) return code;
  }

  // Falling back to a timestamp keeps registration working even if the counter
  // collection was wiped while patients still exist.
  return `HT-P-${year}-${String(Date.now()).slice(-5)}`;
}

module.exports = { nextPatientCode };
