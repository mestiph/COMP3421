// /api/auth — register, login, logout, current user
const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const { getDb } = require('../db');
const { validate, str, password } = require('../lib/validate');
const { unauthorized, conflict } = require('../lib/errors');
const { issueSession, clearSession, publicUser } = require('../middleware/auth');

const router = express.Router();

const BCRYPT_ROUNDS = 10;
// Compared against when the username doesn't exist, so login timing doesn't
// reveal which usernames are registered.
const DUMMY_HASH = bcrypt.hashSync('dishmark-timing-equaliser', BCRYPT_ROUNDS);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => config.isTest,
  handler: (req, res) => res.status(429).json({
    error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Wait a few minutes and try again.' },
  }),
});

const usernameRule = str({
  min: 3, max: 30, pattern: /^[A-Za-z0-9_]+$/,
  patternMessage: 'Username can only use letters, numbers and underscores.',
});

router.post('/register', authLimiter, async (req, res) => {
  const data = validate(req.body, {
    username: [usernameRule, 'Username'],
    displayName: [str({ min: 1, max: 50 }), 'Display name'],
    password: [password(), 'Password'],
  });
  const db = getDb();
  if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(data.username)) {
    throw conflict('That username is taken.', { username: 'That username is taken.' });
  }
  const hash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
  const { lastInsertRowid } = db
    .prepare('INSERT INTO users (username, display_name, password_hash) VALUES (?, ?, ?)')
    .run(data.username, data.displayName, hash);
  const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(lastInsertRowid);
  issueSession(res, user.user_id);
  res.status(201).json({ user: publicUser(user) });
});

router.post('/login', authLimiter, async (req, res) => {
  const data = validate(req.body, {
    username: [str({ min: 1, max: 30 }), 'Username'],
    password: [str({ min: 1, max: 72 }), 'Password'],
  });
  const user = getDb().prepare('SELECT * FROM users WHERE username = ?').get(data.username);
  const ok = await bcrypt.compare(data.password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) throw unauthorized('Username or password is incorrect.');
  issueSession(res, user.user_id);
  res.json({ user: publicUser(user) });
});

router.post('/logout', (req, res) => {
  clearSession(res);
  res.status(204).end();
});

// Returns 200 with user:null for guests, so the client can check the session
// on page load without producing an error.
router.get('/me', (req, res) => {
  res.json({ user: req.user ? publicUser(req.user) : null });
});

module.exports = { router, BCRYPT_ROUNDS };
