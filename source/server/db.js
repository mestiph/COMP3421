// SQLite connection (better-sqlite3 is synchronous, which keeps route code simple
// and is safe for a single-process Node server). All queries elsewhere use
// prepared statements with bound parameters — never string concatenation.
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const config = require('./config');

function readSql(name) {
  return fs.readFileSync(path.join(config.databaseDir, name), 'utf8');
}

function open(dbPath = config.dbPath) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  if (dbPath !== ':memory:') db.pragma('journal_mode = WAL');
  ensureColumns(db);
  return db;
}

// The project has no migration framework, so a database file created by an
// older build is upgraded in place on open: add any column the current code
// reads but the old table lacks. Re-running it is harmless.
function ensureColumns(db) {
  const columns = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!columns.length) return; // users table not created yet (fresh database)
  if (!columns.includes('session_version')) {
    db.exec('ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0');
  }
}

function isInitialised(db) {
  return !!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get();
}

// Runs schema.sql (drops + recreates every table) and optionally seed.sql.
function initialise(db, { seed = true } = {}) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec(readSql('schema.sql'));
  db.exec('PRAGMA foreign_keys = ON;');
  if (seed) db.exec(readSql('seed.sql'));
}

let instance = null;

// Lazily opens the configured database and creates the schema on first run,
// so `npm start` works straight after `npm install` on a clean machine.
function getDb() {
  if (!instance) {
    instance = open();
    if (!isInitialised(instance)) {
      initialise(instance, { seed: config.seedOnInit });
      if (!config.isTest) console.log(`[db] Created new database at ${config.dbPath}`);
    }
  }
  return instance;
}

// Used by tests to get a fresh, seeded in-memory database per suite.
function resetForTests() {
  if (instance) instance.close();
  instance = open(':memory:');
  initialise(instance, { seed: true });
  return instance;
}

module.exports = { getDb, open, initialise, isInitialised, resetForTests };
