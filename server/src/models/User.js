/**
 * models/User.js
 * -----------------------------------------------------------------------------
 * Purpose: one Mongoose model for every account in the system.
 *
 * The original HealthTrack kept patients, doctors and admins in three separate
 * SQL tables. MongoDB is a document store, and all three roles share the same
 * fields, so here they are one collection with a `role` field. That is the
 * design decision worth explaining in an interview: in a relational database
 * separate tables make the shared columns explicit; in a document database one
 * collection with a discriminator field keeps the queries simple, at the cost of
 * allowing a field that only applies to one role (patientCode) to sit empty on
 * the others.
 */

const mongoose = require('mongoose');

// Every role the app supports. Three accounts types share one collection:
// patients own their records, doctors read every patient's, and admins manage
// accounts only and never see clinical data. See docs/ARCHITECTURE.md.
const ROLES = ['patient', 'doctor', 'admin'];

// The values the registration form may send for gender.
const GENDERS = ['female', 'male', 'non-binary', 'prefer_not_to_say'];

const userSchema = new mongoose.Schema(
  {
    // Which portal this account belongs to. Indexed because the doctor directory
    // and the "list patients" queries filter on it.
    role: { type: String, enum: ROLES, required: true, index: true },

    // Display name, e.g. "Demo Patient".
    fullName: { type: String, required: true, trim: true, maxlength: 120 },

    // Login identity. Unique so two accounts can never share an email, and
    // lower-cased by the validator before it reaches here.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },

    // bcrypt hash of the password. The plain password is never stored.
    passwordHash: { type: String, required: true },

    // Human-friendly patient ID shown in the UI, e.g. "HT-P-2026-00007".
    // `sparse` means the unique index ignores documents that do not have the
    // field, which is what lets doctor accounts skip it.
    patientCode: { type: String, unique: true, sparse: true, index: true },

    // Patient profile details. Optional so a doctor account can leave them out.
    dateOfBirth: { type: Date },
    gender: { type: String, enum: GENDERS },
    phone: { type: String, trim: true, maxlength: 30 },

    // Deactivating an account keeps its history but blocks sign-in. The auth
    // middleware re-reads the user on every request, so this takes effect
    // immediately instead of waiting for a token to expire.
    isActive: { type: Boolean, default: true },

    // Marks the seeded demo accounts so the UI can label them.
    isDemo: { type: Boolean, default: false },
  },
  {
    // Adds createdAt and updatedAt automatically and keeps them as Date objects.
    timestamps: true,
  }
);

/**
 * The public shape of a user: everything the browser is allowed to see.
 * Never include passwordHash here. This is the single place that decides what
 * "a user" means to the client.
 */
userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    role: this.role,
    fullName: this.fullName,
    email: this.email,
    patientCode: this.patientCode || null,
    dateOfBirth: this.dateOfBirth ? this.dateOfBirth.toISOString().slice(0, 10) : null,
    gender: this.gender || null,
    phone: this.phone || null,
    isActive: this.isActive,
    isDemo: this.isDemo,
    createdAt: this.createdAt.toISOString(),
  };
};

// Age in whole years, computed at read time rather than stored, so it can never
// drift out of date the way a saved number would.
userSchema.methods.age = function age() {
  if (!this.dateOfBirth) return null;
  const now = new Date();
  let years = now.getUTCFullYear() - this.dateOfBirth.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - this.dateOfBirth.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < this.dateOfBirth.getUTCDate())) {
    years -= 1;
  }
  return years;
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
module.exports.GENDERS = GENDERS;
