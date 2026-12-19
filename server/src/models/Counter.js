/**
 * models/Counter.js
 * -----------------------------------------------------------------------------
 * Purpose: an atomic counter used to hand out sequential patient IDs such as
 * HT-P-2026-00007.
 *
 * Why a collection instead of "count the users and add one": two patients
 * registering at the same moment would both read the same count and get the same
 * ID. MongoDB's findOneAndUpdate with $inc is atomic on a single document, so
 * concurrent registrations always get different numbers.
 */

const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  // The counter's name, e.g. "patient-2026". Using the year in the key means the
  // numbering restarts each year without any cleanup job.
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

module.exports = mongoose.model('Counter', counterSchema);
