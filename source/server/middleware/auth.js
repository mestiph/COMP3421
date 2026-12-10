// Session handling: a signed JWT stored in an httpOnly, SameSite=Lax cookie.
// The token only carries the user id; every request re-reads the user row, so
// deleted accounts and role changes take effect immediately.
const jwt = require('jsonwebtoken');
const config = require('../config');
const { getDb } = require('../db');
const { unauthorized, forbidden } = require('../lib/errors');

const COOKIE = 'dishmark_session';

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProd,
  path: '/',
  maxAge: config.sessionDays * 24 * 60 * 60 * 1000,
});

function issueSession(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, config.jwtSecret, {
    expiresIn: `${config.sessionDays}d`,
    algorithm: 'HS256',
  });
  res.cookie(COOKIE, token, cookieOptions());
}

function clearSession(res) {
  const { maxAge, ...opts } = cookieOptions();
  res.clearCookie(COOKIE, opts);
}

// Attaches req.user (or null). Never rejects — use requireAuth for that.
function loadUser(req, res, next) {
  req.user = null;
  const token = req.cookies && req.cookies[COOKIE];
  if (!token) return next();
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const user = getDb()
      .prepare('SELECT user_id, username, display_name, role, created_at FROM users WHERE user_id = ?')
      .get(Number(payload.sub));
    if (user) req.user = user;
    else clearSession(res);
  } catch {
    clearSession(res); // expired or tampered token
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return next(unauthorized());
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return next(unauthorized());
  if (req.user.role !== 'admin') return next(forbidden('Only admins can do that.'));
  next();
}

const publicUser = (u) => ({
  id: u.user_id,
  username: u.username,
  displayName: u.display_name,
  role: u.role,
  createdAt: u.created_at,
});

module.exports = { issueSession, clearSession, loadUser, requireAuth, requireAdmin, publicUser, COOKIE };
