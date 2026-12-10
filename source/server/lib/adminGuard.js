// The seeded "admin" account's password is printed in the README and on the
// login page. That's fine on your own computer, but on a public server it would
// let anyone in as admin. So at startup:
//   - if ADMIN_PASSWORD is set, the admin account's password is changed to it
//     (on every start, so it always matches the environment variable);
//   - in production, the server refuses to start while the sample password works.
const bcrypt = require('bcryptjs');
const config = require('../config');
const { BCRYPT_ROUNDS } = require('../routes/auth');

const SAMPLE_ADMIN_PASSWORD = 'Admin@2026';

function secureAdminAccount(db) {
  const admin = db.prepare("SELECT user_id, password_hash FROM users WHERE username = 'admin'").get();
  if (!admin) return;
  const wanted = config.adminPassword;
  if (wanted) {
    if (wanted.length < 8 || wanted.length > 72 || !/[A-Za-z]/.test(wanted) || !/\d/.test(wanted)) {
      throw new Error('ADMIN_PASSWORD must be 8–72 characters with at least one letter and one number.');
    }
    if (!bcrypt.compareSync(wanted, admin.password_hash)) {
      db.prepare('UPDATE users SET password_hash = ? WHERE user_id = ?')
        .run(bcrypt.hashSync(wanted, BCRYPT_ROUNDS), admin.user_id);
      console.log('[security] Admin password set from ADMIN_PASSWORD.');
    }
    return;
  }
  if (config.isProd && bcrypt.compareSync(SAMPLE_ADMIN_PASSWORD, admin.password_hash)) {
    throw new Error('The "admin" account still has the sample password from the README. '
      + 'Set ADMIN_PASSWORD to a private password before running in production.');
  }
}

module.exports = { secureAdminAccount, SAMPLE_ADMIN_PASSWORD };
