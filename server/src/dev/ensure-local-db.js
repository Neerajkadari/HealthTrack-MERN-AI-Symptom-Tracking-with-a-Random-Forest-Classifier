/**
 * dev/ensure-local-db.js
 * -----------------------------------------------------------------------------
 * Purpose: make sure the MongoDB binary that local-db.js needs is already on this
 * machine, downloading it once if it is not.
 *
 * setup.bat runs this so the ~80 MB download happens during setup, with the
 * person's permission, instead of surprising them the first time they double-click
 * start.bat. If the binary is already cached this exits in a second without
 * downloading anything.
 */

const fs = require('fs');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');

// A scratch folder, removed as soon as the check finishes.
const CHECK_DIR = path.join(__dirname, '..', '..', '.data', 'binary-check');

async function main() {
  fs.mkdirSync(CHECK_DIR, { recursive: true });
  console.log('[setup] checking the local MongoDB binary (downloads once, about 80 MB)…');

  // Starting and immediately stopping a server is the supported way to trigger
  // the download, and it proves the binary actually runs on this machine.
  const server = await MongoMemoryServer.create({
    instance: { port: Number(process.env.LOCAL_DB_PORT || 27019), dbPath: CHECK_DIR },
  });
  await server.stop({ doCleanup: true });

  // Leave nothing behind.
  fs.rmSync(CHECK_DIR, { recursive: true, force: true });
  console.log('[setup] local MongoDB is ready.');
}

main().catch((error) => {
  console.error('[setup] could not prepare the local MongoDB:', error.message);
  process.exit(1);
});
