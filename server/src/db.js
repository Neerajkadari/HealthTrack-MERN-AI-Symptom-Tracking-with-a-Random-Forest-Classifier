/**
 * db.js
 * -----------------------------------------------------------------------------
 * Purpose: open (and keep) the single MongoDB connection the whole server shares.
 *
 * Mongoose keeps a pool of connections internally, so the app connects once at
 * boot and every model call reuses that pool. We retry a few times because on
 * Railway the MongoDB service can still be starting when the app container
 * comes up for the first time.
 */

const mongoose = require('mongoose');

// Stop Mongoose from buffering queries forever when the database is unreachable:
// after 10 seconds a query fails loudly instead of hanging the request.
mongoose.set('strictQuery', true);

/**
 * Connect to MongoDB, retrying a few times with a growing delay.
 * @param {{uri: string, dbName: string, retries?: number, delayMs?: number}} options
 * @returns {Promise<import('mongoose').Mongoose>} the connected mongoose instance
 */
async function connectDatabase({ uri, dbName, retries = 5, delayMs = 2000 }) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await mongoose.connect(uri, {
        dbName,
        serverSelectionTimeoutMS: 8000,
      });
      console.log(`[db] connected to MongoDB database "${dbName}"`);
      return mongoose;
    } catch (error) {
      const lastAttempt = attempt === retries;
      console.error(`[db] connection attempt ${attempt}/${retries} failed: ${error.message}`);
      if (lastAttempt) throw error;
      // Wait longer after each failure (2s, 4s, 6s ...) before trying again.
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
  return mongoose;
}

/** Close the connection. Used by tests and by the shutdown handler. */
async function disconnectDatabase() {
  await mongoose.disconnect();
}

module.exports = { connectDatabase, disconnectDatabase, mongoose };
