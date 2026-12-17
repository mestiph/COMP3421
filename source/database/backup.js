// `npm run db:backup` — copies the live database into data/backups/<timestamp>.db
// using SQLite's online backup API, so it is safe to run while the server is up
// (a plain file copy during a write can catch the file half-updated).
const fs = require('fs');
const path = require('path');
const config = require('../server/config');
const { open } = require('../server/db');

if (config.dbPath === ':memory:') {
  console.error('[backup] DB_PATH is :memory: — there is no file to back up.');
  process.exit(1);
}

const dir = path.join(path.dirname(config.dbPath), 'backups');
fs.mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const target = path.join(dir, `dishmark-${stamp}.db`);

const db = open(config.dbPath);
db.backup(target)
  .then((result) => {
    db.close();
    const pages = typeof result === 'object' && result ? result.totalPages : result;
    console.log(`[backup] ${pages} pages written to ${path.relative(process.cwd(), target)}`);
  })
  .catch((err) => {
    db.close();
    console.error(`[backup] failed: ${err.message}`);
    process.exit(1);
  });
