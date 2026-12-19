/**
 * middleware/rateLimit.js
 * -----------------------------------------------------------------------------
 * Purpose: slow down password guessing.
 *
 * A fixed-window counter kept in memory: N attempts per key per window. For one
 * server process that is enough to stop a script trying thousands of passwords.
 * (With several server instances you would move the counter to Redis; the README
 * and docs/ARCHITECTURE.md say so rather than pretending this scales.)
 */

const { AppError } = require('../lib/errors');

/**
 * @param {{windowMs: number, max: number, keyPrefix?: string}} options
 * @returns Express middleware
 */
function rateLimit({ windowMs, max, keyPrefix = 'rl' }) {
  // key -> { count, resetAt }
  const hits = new Map();

  return function limiter(req, res, next) {
    // Key on IP plus the submitted email, so one attacker cannot lock out
    // every account, and one account cannot be brute-forced from many tabs.
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const identity = typeof req.body?.email === 'string' ? req.body.email.toLowerCase() : '';
    const key = `${keyPrefix}:${ip}:${identity}`;
    const now = Date.now();

    const record = hits.get(key);
    if (!record || record.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    record.count += 1;
    if (record.count > max) {
      const seconds = Math.ceil((record.resetAt - now) / 1000);
      res.set('Retry-After', String(seconds));
      return next(new AppError(429, `Too many attempts. Try again in ${seconds} seconds.`, 'rate_limited'));
    }
    return next();
  };
}

module.exports = { rateLimit };
