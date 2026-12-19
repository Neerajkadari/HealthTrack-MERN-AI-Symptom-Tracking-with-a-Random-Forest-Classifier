/**
 * app.js
 * -----------------------------------------------------------------------------
 * Purpose: build the Express application (middleware + routes + static files)
 * without starting a server.
 *
 * Splitting "build the app" from "listen on a port" is what makes the API
 * testable: the tests call createApp() and send requests straight at it, with no
 * port and no real network involved.
 *
 * Request order matters and is deliberate:
 *   1. JSON body parsing
 *   2. CORS (only needed when the React dev server is on another port)
 *   3. API routes under /api
 *   4. JSON 404 for unknown /api paths (so a typo returns JSON, not HTML)
 *   5. In production, the built React files and the single-page-app fallback
 *   6. The error handler, always last
 */

const path = require('path');
const express = require('express');
const cors = require('cors');

const config = require('./config');
const authRoutes = require('./routes/auth');
const patientRoutes = require('./routes/patients');
const doctorRoutes = require('./routes/doctor');
const adminRoutes = require('./routes/admin');
const assessmentRoutes = require('./routes/assessments');
const openSymptomRoutes = require('./routes/openSymptoms');
const docsRoutes = require('./routes/docs');
const mlRoutes = require('./routes/ml');
const healthRoutes = require('./routes/health');
const { notFoundHandler, errorHandler } = require('./middleware/errors');

/** Where the built React files live (client/dist after `npm run build`). */
const CLIENT_DIST = path.join(__dirname, '..', '..', 'client', 'dist');

/**
 * Create the Express app.
 * @returns {import('express').Express}
 */
function createApp() {
  const app = express();

  // Behind Railway's proxy, req.ip must come from X-Forwarded-For for the login
  // rate limiter to see the real client address.
  app.set('trust proxy', 1);

  // Readable JSON in development, compact JSON in production.
  app.set('json spaces', config.isProduction ? 0 : 2);

  // 1. Parse JSON bodies. The 100 KB cap is generous for this API and stops a
  //    huge body from being buffered.
  app.use(express.json({ limit: '100kb' }));

  // 2. CORS. In development the React dev server runs on :5173 and calls this
  //    API on :8080. In production both are the same origin, so no CORS needed.
  app.use(
    cors({
      origin: config.isProduction ? true : config.clientOrigin,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // 3. A one-line request log in development. Railway shows its own logs in
  //    production, so this stays out of the way there.
  if (!config.isProduction) {
    app.use((req, res, next) => {
      const startedAt = Date.now();
      res.on('finish', () => {
        console.log(`[api] ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms`);
      });
      next();
    });
  }

  // 3b. API documentation, before the static files and the SPA fallback so that
  //     /docs is not swallowed by the React app in production.
  app.use('/', docsRoutes);

  // 4. Routes. Each file owns one area of the API.
  app.use('/api/health', healthRoutes);   // public: used by Railway
  app.use('/api/auth', authRoutes);       // register, login, me, logout
  app.use('/api/patients', patientRoutes); // a patient's own data
  app.use('/api/patients', openSymptomRoutes); // optional reviewer mode, see the file
  app.use('/api/doctor', doctorRoutes);   // a doctor's view of all patients
  app.use('/api/admin', adminRoutes);     // account management (admin only)
  app.use('/api/assessments', assessmentRoutes); // one saved model result by id
  app.use('/api/ml', mlRoutes);           // what the model is

  // 5. Anything else under /api is a JSON 404, never the HTML app.
  app.use('/api', notFoundHandler);

  // 6. In production, Express also serves the React build, so the whole app is
  //    one service and one URL.
  if (config.isProduction) {
    app.use(express.static(CLIENT_DIST, { maxAge: '1h', index: false }));

    // Any non-API GET returns index.html, and React Router decides the page.
    // Without this, refreshing on /clinic/patients would 404.
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  }

  // 7. Errors last, so every thrown error reaches one place.
  app.use(errorHandler);

  return app;
}

module.exports = { createApp, CLIENT_DIST };
