/**
 * models/RevokedToken.js
 * -----------------------------------------------------------------------------
 * Purpose: remember the tokens that were signed out, so signing out actually ends
 * the session.
 *
 * A JWT is valid until it expires; the server cannot un-sign it. The honest way to
 * end a session early is to keep the token's id (its `jti` claim) in a small
 * collection and refuse any request that presents a revoked one. The row carries
 * the token's own expiry so it can be dropped afterwards.
 */

const mongoose = require('mongoose');

const revokedTokenSchema = new mongoose.Schema(
  {
    // The jti claim of the token that was signed out.
    jti: { type: String, required: true, unique: true },

    // When that token would have expired anyway; after this the row is pointless.
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// MongoDB removes the row by itself once the token would have expired.
revokedTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('RevokedToken', revokedTokenSchema);
