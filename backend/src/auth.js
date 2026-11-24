const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

const router = express.Router();

const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('JWT_SECRET is missing — did you create backend/.env?');

function signToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });
}

// ---------- POST /api/auth/register ----------
router.post('/register', (req, res) => {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || username.trim().length < 3) {
    return res.status(400).json({ error: 'Username must be at least 3 characters' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const name = username.trim();
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(name);
  if (existing) return res.status(409).json({ error: 'Username already taken' });

  const passwordHash = bcrypt.hashSync(password, 10);
  const id = Number(
    db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, passwordHash)
      .lastInsertRowid
  );

  const user = { id, username: name };
  res.status(201).json({ token: signToken(user), user });
});

// ---------- POST /api/auth/login ----------
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || '').trim());

  if (!row || !bcrypt.compareSync(String(password || ''), row.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  const user = { id: row.id, username: row.username };
  res.json({ token: signToken(user), user });
});

// ---------- GET /api/auth/me ----------
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});


function readToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7);
}

// 必须登录，否则 401
function requireAuth(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: 'Login required' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// 登录可选：有 token 就认出用户
function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (token) {
    try {
      req.user = jwt.verify(token, SECRET);
    } catch {
      // 无效 token 就当游客
    }
  }
  next();
}

module.exports = { router, requireAuth, optionalAuth };
