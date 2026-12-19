/**
 * index.js
 * -----------------------------------------------------------------------------
 * Purpose: the process entry point. Three jobs, in this order:
 *
 *   1. load the model into memory (training it once if model.json is missing)
 *   2. connect to MongoDB
 *   3. start listening, and shut down cleanly when Railway stops the container
 *
 * Keeping this file tiny means app.js can be tested without a database or a port.
 */

const config = require('./config');
const { connectDatabase, disconnectDatabase } = require('./db');
const { createApp } = require('./app');
const { getModel } = require('./ml/model');
const { seedDemoData } = require('./services/seed');

async function main() {
  // 1. Warm the model before taking traffic, so the first request is not the one
  //    that pays for loading (or training) it.
  const model = getModel();
  console.log(`[ml] model ${model.version} ready: ${model.trees.length} trees, ${model.features.length} symptoms`);

  // 2. Connect. If this fails after every retry, the process exits and Railway
  //    restarts it, which is better than serving errors.
  //    The log line says which database is in use: the configured connection
  //    string, or the built-in local database that start.bat launched.
  console.log(
    `[db] connecting to ${config.mongoConfigured ? 'the configured MONGODB_URI' : 'the local database'} (database "${config.mongoDb}")`
  );
  await connectDatabase({ uri: config.mongoUri, dbName: config.mongoDb });

  // 3. Optional one-time demo data (SEED_DEMO=true on a fresh deploy).
  if (config.seedDemo) {
    await seedDemoData();
  }

  // 4. Start the HTTP server.
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[api] listening on port ${config.port} (${config.nodeEnv})`);
    if (config.isProduction) console.log('[api] serving the React build from client/dist');
  });

  // 5. Graceful shutdown: stop accepting connections, finish in-flight requests,
  //    then close the database. Railway sends SIGTERM on every redeploy.
  const shutdown = async (signal) => {
    console.log(`[api] ${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    // Do not hang forever if a connection refuses to close.
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

// A failure during startup is fatal: log it and exit non-zero so the platform
// shows a failed deploy instead of a half-working one.
main().catch((error) => {
  console.error('[startup] failed:', error);
  process.exit(1);
});
