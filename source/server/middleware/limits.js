// Request limits, so nothing can be done "a hundred times" in a row: guessing
// passwords, mass sign-ups, spamming recipes or collections, or hammering the API.
//
// Counters live in this server process's memory and are keyed by account when
// logged in, or by IP address for guests. Over a limit, the API answers
// 429 Too Many Requests with a plain message the page shows to the user.
const { rateLimit, ipKeyGenerator, MemoryStore } = require('express-rate-limit');
const config = require('../config');

const MINUTE = 60 * 1000;
const WAIT = 'Wait a few minutes and try again.';

// Off in the automated tests, except in the file that checks the limits.
const enabled = () => !config.isTest || process.env.TEST_RATE_LIMITS === '1';
const byIp = (req) => `ip:${ipKeyGenerator(req.ip || '')}`;
const byAccount = (req) => (req.user ? `user:${req.user.user_id}` : byIp(req));

const stores = [];

function limit({ windowMs, max, key = byAccount, message, methods, failedOnly = false }) {
  const store = new MemoryStore();
  stores.push(store);
  return rateLimit({
    windowMs,
    limit: max,
    store,
    keyGenerator: key,
    skipSuccessfulRequests: failedOnly, // count only failed attempts
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => !enabled() || (methods ? !methods.includes(req.method) : false),
    handler: (req, res) => res.status(429).json({ error: { code: 'TOO_MANY_REQUESTS', message } }),
  });
}

module.exports = {
  // Any API call from one address: far above what browsing the site needs.
  api: limit({ windowMs: MINUTE, max: 300, key: byIp, message: `Too many requests. ${WAIT}` }),
  // Any change (save, favorite, add to a collection, delete...), per account.
  writes: limit({ windowMs: 5 * MINUTE, max: 60, methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
    message: `You're making changes very quickly. ${WAIT}` }),
  // Creating new things: recipes, collections, tags.
  creates: limit({ windowMs: 15 * MINUTE, max: 30, message: `That's a lot of new items in a short time. ${WAIT}` }),
  // Log in: every attempt per address, plus failed attempts per username, so a
  // password can't be guessed from many addresses either.
  login: limit({ windowMs: 15 * MINUTE, max: 30, key: byIp, message: `Too many log-in attempts. ${WAIT}` }),
  loginAccount: limit({
    windowMs: 15 * MINUTE, max: 10, failedOnly: true,
    key: (req) => `login:${String(req.body?.username ?? '').toLowerCase().slice(0, 40)}`,
    message: `Too many wrong passwords for this account. ${WAIT}`,
  }),
  signup: limit({ windowMs: 60 * MINUTE, max: 10, key: byIp, message: 'Too many new accounts from this network. Try again later.' }),
  // Routes that check your current password (change password, delete account).
  passwordCheck: limit({ windowMs: 15 * MINUTE, max: 10, message: `Too many password attempts. ${WAIT}` }),
  // Tests only: forget every counter.
  resetLimits: () => stores.forEach((s) => s.resetAll()),
};
