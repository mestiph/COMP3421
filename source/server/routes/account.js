// /api/account — the logged-in user's own profile (all routes require login)
const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db');
const { validate, str, password } = require('../lib/validate');
const { badRequest, conflict } = require('../lib/errors');
const { issueSession, clearSession, publicUser } = require('../middleware/auth');
const { removeFiles } = require('../lib/images');
const { BCRYPT_ROUNDS } = require('./auth');
const limits = require('../middleware/limits');

const router = express.Router();

function stats(uid) {
  const db = getDb();
  return {
    recipes: db.prepare('SELECT COUNT(*) AS n FROM recipes WHERE author_id = ?').get(uid).n,
    favorites: db.prepare('SELECT COUNT(*) AS n FROM favorites WHERE user_id = ?').get(uid).n,
    collections: db.prepare('SELECT COUNT(*) AS n FROM collections WHERE user_id = ?').get(uid).n,
    favoritesReceived: db.prepare(`SELECT COUNT(*) AS n FROM favorites f JOIN recipes r ON r.recipe_id = f.recipe_id
                                   WHERE r.author_id = ? AND f.user_id <> ?`).get(uid, uid).n,
  };
}

async function checkPassword(uid, plain, field) {
  const { password_hash: hash } = getDb().prepare('SELECT password_hash FROM users WHERE user_id = ?').get(uid);
  if (!(await bcrypt.compare(plain, hash))) {
    throw badRequest('Current password is incorrect.', { [field]: 'Current password is incorrect.' });
  }
}

// GET /api/account
router.get('/', (req, res) => {
  res.json({ user: publicUser(req.user), stats: stats(req.user.user_id) });
});

// PATCH /api/account { displayName } — the only field a user can change here (never their role)
router.patch('/', (req, res) => {
  const { displayName } = validate(req.body, { displayName: [str({ min: 1, max: 50 }), 'Display name'] });
  getDb().prepare('UPDATE users SET display_name = ? WHERE user_id = ?').run(displayName, req.user.user_id);
  const user = getDb().prepare('SELECT * FROM users WHERE user_id = ?').get(req.user.user_id);
  res.json({ user: publicUser(user) });
});

// PUT /api/account/password { currentPassword, newPassword }
router.put('/password', limits.passwordCheck, async (req, res) => {
  const data = validate(req.body, {
    currentPassword: [str({ min: 1, max: 72 }), 'Current password'],
    newPassword: [password(), 'New password'],
  });
  await checkPassword(req.user.user_id, data.currentPassword, 'currentPassword');
  if (data.currentPassword === data.newPassword) {
    throw badRequest('New password must be different.', { newPassword: 'New password must be different from the current one.' });
  }
  const hash = await bcrypt.hash(data.newPassword, BCRYPT_ROUNDS);
  const db = getDb();
  // Bumping the version invalidates every token issued with the old password;
  // this device gets a fresh one below, so the person doing it stays signed in.
  db.prepare('UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE user_id = ?')
    .run(hash, req.user.user_id);
  issueSession(res, db.prepare('SELECT * FROM users WHERE user_id = ?').get(req.user.user_id));
  res.json({ ok: true });
});

// DELETE /api/account { password } — deletes the user and everything they own
router.delete('/', limits.passwordCheck, async (req, res) => {
  const { password: plain } = validate(req.body, { password: [str({ min: 1, max: 72 }), 'Password'] });
  await checkPassword(req.user.user_id, plain, 'password');
  const db = getDb();
  if (req.user.role === 'admin' && db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n <= 1) {
    throw conflict('You are the only admin. Make another user an admin before deleting this account.');
  }
  const images = db.prepare('SELECT image_url, thumb_url FROM recipes WHERE author_id = ?').all(req.user.user_id);
  db.prepare('DELETE FROM users WHERE user_id = ?').run(req.user.user_id); // cascades
  images.forEach((i) => removeFiles(i.image_url, i.thumb_url));
  clearSession(res);
  res.status(204).end();
});

module.exports = router;
