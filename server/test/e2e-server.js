/**
 * test/e2e-server.js
 * -----------------------------------------------------------------------------
 * Purpose: run the whole app, with demo data, for the browser tests.
 *
 * The browser tests need a real server: a real login, a real database, the built
 * React files. This script provides one without touching anything permanent:
 *
 *   - MongoDB is an in-memory instance (mongodb-memory-server), so the browser
 *     tests can create accounts and log symptoms without changing the demo data
 *     on the live site or on a laptop's local database.
 *   - NODE_ENV is production, which is the only mode where Express also serves
 *     client/dist, so the tests drive exactly the same build the deployment does.
 *   - The demo accounts are seeded, so the sign-in page has the three logins the
 *     README documents.
 *
 * Playwright starts this file itself (see playwright.config.js), so there is
 * nothing to start by hand. `npm run test:e2e` at the repo root is the command.
 */

const { MongoMemoryServer } = require('mongodb-memory-server');

// The port the browser tests talk to. Chosen away from 8080 so it cannot collide
// with a development server someone already has running.
const PORT = Number(process.env.E2E_PORT || 4100);

async function main() {
  // Every setting has to be in place before config.js is first required: it reads
  // process.env once, when it loads.
  process.env.NODE_ENV = 'production'; // serve client/dist, like the deployment
  process.env.PORT = String(PORT);
  process.env.MONGODB_DB = 'healthtrack_e2e';
  process.env.SEED_DEMO = 'true';
  // A throwaway secret. It signs tokens for this process only, and the process
  // ends when the tests finish.
  process.env.JWT_SECRET = 'e2e-only-secret-2f7c9a1d5b8e4c6f0a3d7b9e1c5f8a2d';

  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri('healthtrack_e2e');

  // Required after the environment is set, never before.
  const config = require('../src/config');
  const { connectDatabase, disconnectDatabase } = require('../src/db');
  const { createApp } = require('../src/app');
  const { getModel } = require('../src/ml/model');
  const { seedDemoData } = require('../src/services/seed');

  // Warm the model, then the database, then the demo data: the same order the
  // real entry point uses.
  const model = getModel();
  console.log(`[e2e] model ${model.version} ready`);
  await connectDatabase({ uri: config.mongoUri, dbName: config.mongoDb });
  await seedDemoData();

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log(`[e2e] ready on http://127.0.0.1:${PORT}`);
  });

  // Playwright stops this process with SIGTERM when the run ends.
  const shutdown = async () => {
    server.close(async () => {
      await disconnectDatabase();
      await mongo.stop();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 15000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((error) => {
  console.error('[e2e] failed to start:', error);
  process.exit(1);
});
