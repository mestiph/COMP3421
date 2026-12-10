// Central configuration. All secrets and environment-specific values come from
// environment variables (.env in development — see .env.example).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const ROOT = path.join(__dirname, '..');
const env = process.env.NODE_ENV || 'development';

const resolveFromRoot = (p, fallback) => {
  const value = p || fallback;
  return value === ':memory:' || path.isAbsolute(value) ? value : path.join(ROOT, value);
};
const dbPath = resolveFromRoot(process.env.DB_PATH, 'data/dishmark.db');

// ---- Session signing secret ----
// Anyone who knows this string can sign a session cookie for any account,
// including admin. So it must be long, random and private: the placeholder
// text from .env.example (public in the repository) and other obvious values
// are refused.
function isUsableSecret(s) {
  return typeof s === 'string' && s.length >= 32 && new Set(s).size >= 10
    && !/replace|change.?me|example|placeholder|your.?secret|secret.?key/i.test(s);
}

function loadSessionSecret() {
  const fromEnv = process.env.JWT_SECRET;
  if (isUsableSecret(fromEnv)) return fromEnv;
  if (env === 'production') {
    throw new Error('JWT_SECRET must be a private random string of at least 32 characters in production '
      + '(the .env.example placeholder is refused). Generate one with: '
      + 'node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
  }
  if (env === 'test' || dbPath === ':memory:') return crypto.randomBytes(48).toString('hex');

  // Development: generate a secret once and keep it beside the database
  // (git-ignored), so logins survive restarts without editing .env.
  if (fromEnv) console.warn('[config] Ignoring JWT_SECRET in .env: it is the example placeholder or too weak.');
  const file = path.join(path.dirname(dbPath), '.session-secret');
  try {
    const saved = fs.readFileSync(file, 'utf8').trim();
    if (isUsableSecret(saved)) return saved;
  } catch { /* not created yet */ }
  const secret = crypto.randomBytes(48).toString('hex');
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${secret}\n`, { mode: 0o600 });
    console.log(`[config] Generated a private session secret in ${file}`);
  } catch {
    console.warn('[config] Could not save the session secret; logins will reset when the server restarts.');
  }
  return secret;
}

module.exports = {
  env,
  isProd: env === 'production',
  isTest: env === 'test',
  port: Number(process.env.PORT) || 3000,
  // Development only answers this computer; set HOST=0.0.0.0 to open it to other devices.
  host: process.env.HOST || (env === 'production' ? '0.0.0.0' : '127.0.0.1'),
  jwtSecret: loadSessionSecret(),
  isUsableSecret,
  // Optional: replaces the sample admin password at startup (required in production).
  adminPassword: process.env.ADMIN_PASSWORD || '',
  sessionDays: Number(process.env.SESSION_DAYS) || 7,
  dbPath,
  uploadDir: resolveFromRoot(process.env.UPLOAD_DIR, 'uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 8,
  seedOnInit: process.env.SEED_ON_INIT !== 'false',
  trustProxy: process.env.TRUST_PROXY === 'true',
  root: ROOT,
  clientDir: path.join(ROOT, 'client'),
  databaseDir: path.join(ROOT, 'database'),
};
