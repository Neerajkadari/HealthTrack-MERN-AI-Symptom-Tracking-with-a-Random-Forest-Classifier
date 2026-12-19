/**
 * routes/health.js
 * -----------------------------------------------------------------------------
 * Purpose: one unauthenticated endpoint that answers "is this deployment alive?".
 *
 * Railway calls it after every deploy (healthcheckPath in railway.json), and it
 * is the first thing to check when the live site misbehaves: it reports the
 * database connection state and which model version is loaded.
 */

const express = require('express');
const mongoose = require('mongoose');
const { getModel } = require('../ml/model');

const router = express.Router();

// Mongoose connection states, as numbers, mapped to readable words.
const DB_STATES = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

router.get('/', (req, res) => {
  const dbState = DB_STATES[mongoose.connection.readyState] || 'unknown';
  const model = getModel();

  // 200 only when the database is actually connected: a health check that passes
  // while the database is down would hide the real problem.
  const healthy = dbState === 'connected';
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    database: dbState,
    model: { version: model.version, trees: model.trees.length },
    uptimeSeconds: Math.round(process.uptime()),
    time: new Date().toISOString(),
  });
});

module.exports = router;
