/**
 * config.js
 * -----------------------------------------------------------------------------
 * Purpose: read every setting the server needs from environment variables in one
 * place, so no other file has to touch `process.env` or hard-code a value.
 *
 * Why this file exists: on a laptop the settings come from `server/.env`; on
 * Railway they come from the service's Variables tab. Reading them here means
 * the same code runs in both places unchanged.
 */

// Load `server/.env` into process.env during local development.
// In production (Railway) the variables are already set, so this is a no-op.
require('dotenv').config();

// Small helper: turn "true"/"1"/"yes" into a real boolean.
function asBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

// Small helper: turn a string into a port number, falling back when it is unset.
function asPort(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

// JWT_SECRET signs every login token. In production a missing secret would be a
// security hole, so we warn loudly and use a random one for this process only:
// the app still boots, but everyone is signed out on the next deploy.
let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  jwtSecret = require('crypto').randomBytes(48).toString('hex');
  console.warn(
    '[config] JWT_SECRET is not set. Using a random secret for this process only. ' +
      'Set JWT_SECRET in Railway before sharing the link (see docs/DEPLOY-RAILWAY.md).'
  );
}

module.exports = {
  // Which environment we are in, and the derived "serve the React build?" flag.
  nodeEnv,
  isProduction,

  // Network settings.
  port: asPort(process.env.PORT, 8080),

  // Database settings. `mongoDb` is passed to Mongoose as dbName, so a Railway
  // connection string without a database name still lands in "healthtrack".
  //
  // An empty MONGODB_URI means "not configured". start.bat fills it in when it
  // starts the built-in local database (server/src/dev/local-db.js); a plain
  // `npm start` with nothing set falls back to a MongoDB on the default port.
  mongoUri: (process.env.MONGODB_URI || '').trim() || 'mongodb://127.0.0.1:27017',
  mongoConfigured: Boolean((process.env.MONGODB_URI || '').trim()),
  mongoDb: process.env.MONGODB_DB || 'healthtrack',

  // Authentication settings.
  jwtSecret,
  // How long a sign-in lasts. Short on purpose: a token is a claim, and the
  // shorter it lives the less a leaked one is worth. 60 minutes by default, the
  // same window the original HealthTrack used.
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '60m',

  // Failed sign-in lockout: N failures for one email inside the window and that
  // email is refused until the window passes. Successful sign-in clears it.
  maxFailedLogins: asPort(process.env.MAX_FAILED_LOGINS, 5),
  lockoutMinutes: asPort(process.env.LOCKOUT_MINUTES, 10),

  // Off by default. When on, the two symptom endpoints accept requests with no
  // token so a reviewer can try them with plain curl. Every other endpoint still
  // requires a sign-in. Never turn this on for a real deployment.
  openSymptomApi: asBoolean(process.env.OPEN_SYMPTOM_API, false),

  // CORS: in development the React dev server calls the API from another port.
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',

  // Any entry at or above this severity is counted as "high severity" in the
  // analytics and in the doctor's review queue.
  highSeverityThreshold: 7,

  // Seed the two demo accounts on boot when asked (used once on a fresh deploy).
  seedDemo: asBoolean(process.env.SEED_DEMO, false),
};
