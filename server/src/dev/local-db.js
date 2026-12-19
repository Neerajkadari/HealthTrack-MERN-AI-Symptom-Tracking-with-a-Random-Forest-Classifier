/**
 * dev/local-db.js
 * -----------------------------------------------------------------------------
 * Purpose: run a MongoDB for local use without installing MongoDB.
 *
 * This is what start.bat launches when no MONGODB_URI is configured. It uses
 * mongodb-memory-server, which downloads one MongoDB binary the first time and
 * then runs it like any other program. The important difference from a throwaway
 * in-memory database: the data lives in a real folder (server/.data/mongo), so
 * entries survive a restart of the app or the laptop.
 *
 * The deployed app does not use this file at all. On Railway, MONGODB_URI points
 * at the MongoDB service (or Atlas) and start.bat's local mode never runs.
 *
 * Output: prints the connection string, and writes it to server/.data/mongo-uri.txt
 * so start.bat can pass it to the API.
 */

const fs = require('fs');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');

// Where the data and the ready-file live: server/.data/ (git-ignored).
const DATA_DIR = path.join(__dirname, '..', '..', '.data');
const DB_DIR = path.join(DATA_DIR, 'mongo');
const URI_FILE = path.join(DATA_DIR, 'mongo-uri.txt');

// A port of its own, so this never collides with a MongoDB someone already runs
// on the default 27017.
const PORT = Number(process.env.LOCAL_DB_PORT || 27018);

/** Remove the ready-file: start.bat waits for it, so a stale one would mislead. */
function clearUriFile() {
  try {
    fs.unlinkSync(URI_FILE);
  } catch {
    // Already gone is fine.
  }
}

async function main() {
  // 1. Prepare the folders.
  fs.mkdirSync(DB_DIR, { recursive: true });
  clearUriFile();

  // 2. Start MongoDB on our port, storing data in DB_DIR.
  //    storageEngine wiredTiger is the normal on-disk engine, which is what makes
  //    the data persistent; a memory-only engine would lose everything on exit.
  console.log('[local-db] starting a local MongoDB (first run downloads it once)…');
  let server;
  try {
    server = await MongoMemoryServer.create({
      instance: {
        port: PORT,
        dbPath: DB_DIR,
        storageEngine: 'wiredTiger',
        dbName: 'healthtrack',
      },
    });
  } catch (error) {
    if (String(error.message).includes('EADDRINUSE') || String(error.message).includes('already in use')) {
      console.error(`[local-db] port ${PORT} is already in use. Another HealthTrack database may still be running.`);
      console.error('[local-db] Close the "HealthTrack database" window and try again.');
      process.exit(2);
    }
    throw error;
  }

  // 3. Publish the connection string for start.bat and for anyone reading the window.
  const uri = server.getUri();
  fs.writeFileSync(URI_FILE, uri, 'utf8');
  console.log('--------------------------------------------------------------');
  console.log(' HealthTrack local database is running');
  console.log(` Connection: ${uri}`);
  console.log(` Data folder: ${DB_DIR}`);
  console.log(' Mode: embedded MongoDB (no MongoDB install needed)');
  console.log(' Data in this folder survives restarts. Delete the folder to start empty.');
  console.log(' Keep this window open while you use the app. Ctrl+C stops the database.');
  console.log('--------------------------------------------------------------');

  // 4. Stop cleanly, and KEEP the data. doCleanup:false is the difference between
  //    a database that remembers and one that forgets on every restart.
  const shutdown = async () => {
    console.log('[local-db] stopping…');
    clearUriFile();
    try {
      await server.stop({ doCleanup: false });
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  // Windows sends this when the console window is closed with the X button.
  process.on('SIGHUP', shutdown);
}

main().catch((error) => {
  console.error('[local-db] failed to start:', error.message);
  clearUriFile();
  process.exit(1);
});
