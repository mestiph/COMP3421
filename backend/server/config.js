// Central configuration. All secrets and environment-specific values come from
// environment variables (.env in development — see .env.example).
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const ROOT = path.join(__dirname, '..');
const env = process.env.NODE_ENV || 'development';

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  if (env === 'production') {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production.');
  }
  // Development/test fallback: random per process (sessions reset on restart).
  jwtSecret = crypto.randomBytes(48).toString('hex');
  if (env !== 'test') {
    console.warn('[config] JWT_SECRET not set — using a temporary random secret. Copy .env.example to .env.');
  }
}

const resolveFromRoot = (p, fallback) => {
  const value = p || fallback;
  return value === ':memory:' || path.isAbsolute(value) ? value : path.join(ROOT, value);
};

module.exports = {
  env,
  isProd: env === 'production',
  isTest: env === 'test',
  port: Number(process.env.PORT) || 3000,
  jwtSecret,
  sessionDays: Number(process.env.SESSION_DAYS) || 7,
  dbPath: resolveFromRoot(process.env.DB_PATH, 'data/dishmark.db'),
  uploadDir: resolveFromRoot(process.env.UPLOAD_DIR, 'uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 8,
  seedOnInit: process.env.SEED_ON_INIT !== 'false',
  trustProxy: process.env.TRUST_PROXY === 'true',
  root: ROOT,
  // The browser files live in the repository root (index.html, js/, fonts/, img/),
  // one level above backend/.
  clientDir: path.join(ROOT, '..'),
  databaseDir: path.join(ROOT, 'database'),
};
