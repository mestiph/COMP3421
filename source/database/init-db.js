// CLI: create (or with --reset, wipe and recreate) the SQLite database from
// schema.sql + seed.sql.
//   npm run db:init    -> creates the database only if it doesn't exist yet
//   npm run db:reset   -> drops all tables and reseeds (also clears uploads/)
const fs = require('fs');
const path = require('path');
const config = require('../server/config');
const { open, initialise, isInitialised } = require('../server/db');

const reset = process.argv.includes('--reset');
const db = open();

if (isInitialised(db) && !reset) {
  console.log(`Database already exists at ${config.dbPath}. Use "npm run db:reset" to recreate it.`);
} else {
  initialise(db, { seed: config.seedOnInit });
  if (reset && fs.existsSync(config.uploadDir)) {
    for (const f of fs.readdirSync(config.uploadDir)) {
      if (f !== '.gitkeep') fs.rmSync(path.join(config.uploadDir, f), { force: true });
    }
  }
  const counts = ['users', 'recipes', 'tags', 'favorites', 'collections']
    .map((t) => `${t}: ${db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n}`)
    .join(', ');
  console.log(`Database ${reset ? 'reset' : 'created'} at ${config.dbPath}\n  ${counts}`);
}
db.close();
